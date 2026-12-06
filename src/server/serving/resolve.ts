import type {
  Configuration,
  Content,
  LanguageMode,
  Placement,
  Renderer,
  Snapshot,
} from '../core/models.js'
import { jsonObject, ownValue, safeKey, type JsonObject, type JsonValue } from '../core/json.js'
import { normalizePage, type PageContext } from './pageContext.js'
import { preferredLanguages, selectLanguage } from './language.js'
function slotText(
  config: Configuration,
  snapshot: Snapshot,
  slot: string,
  language: string,
): string | null {
  const languages = ownValue(config.slots, slot)
  const value = languages === undefined ? undefined : ownValue(languages, language)
  if (value === undefined) return null
  const template =
    'templateRef' in value ? ownValue(snapshot.textTemplates, value.templateRef) : undefined
  const text =
    'custom' in value
      ? value.custom
      : template === undefined
        ? undefined
        : ownValue(template.texts, language)
  return text !== undefined && text.trim() !== '' ? text : null
}
function bind(params: JsonObject, path: string, value: string): boolean {
  const parts = path.split('.').map(safeKey)
  function write(target: JsonObject | JsonValue[], index: number): boolean {
    const key = parts[index]
    if (key === undefined) return false
    const last = index === parts.length - 1
    if (Array.isArray(target)) {
      if (!/^(0|[1-9]\d*)$/.test(key)) return false
      const offset = Number(key)
      if (!Number.isSafeInteger(offset) || offset > target.length) return false
      if (last) {
        target[offset] = value
        return true
      }
      const existing = target[offset]
      if (typeof existing === 'object' && existing !== null) return write(existing, index + 1)
      const child: JsonObject = {}
      target[offset] = child
      return write(child, index + 1)
    }
    if (last) {
      target[key] = value
      return true
    }
    const existing = ownValue(target, key)
    if (typeof existing === 'object' && existing !== null) return write(existing, index + 1)
    const child: JsonObject = {}
    target[key] = child
    return write(child, index + 1)
  }
  return write(params, 0)
}
const emptyObjectKeys = new Set([
  'content',
  'compositionAccessibility',
  'compositionAppearance',
  'compositionBehaviour',
  'compositionPlacement',
])
function restoreRendererObjects(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(restoreRendererObjects)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        Array.isArray(child) && child.length === 0 && emptyObjectKeys.has(key)
          ? {}
          : restoreRendererObjects(child),
      ]),
    )
  }
  return value
}
function placementData(
  placement: Placement,
  config: Configuration,
  snapshot: Snapshot,
  language: string,
): JsonObject | null {
  const params = jsonObject(placement.rawParams, 'renderer params')
  for (const [path, slot] of Object.entries(placement.slotBindings)) {
    const value = slotText(config, snapshot, slot, language)
    if (value === null || !bind(params, path, value)) return null
  }
  return {
    placementName: placement.name,
    placementConfigSchema: {
      schemaName: placement.schema.schemaName,
      schemaVersion: placement.schema.schemaVersion,
    },
    params: restoreRendererObjects(params),
  }
}
function resolveContent(
  content: Content,
  snapshot: Snapshot,
  preferred: readonly string[],
  fallback: string,
): { record: JsonObject; renderers: Renderer[] } | null {
  if (
    content.shouldBeDisclosed !== true ||
    !content.configurationRef ||
    !content.disclosureType ||
    !content.contentId ||
    !content.contentType ||
    !content.contentHtmlTag
  )
    return null
  const configuration = ownValue(snapshot.configurations, content.configurationRef)
  if (!configuration) return null
  const keys = ['disclosure_acronym', 'disclosure_label', 'disclosure_message']
  const available = [
    ...new Set(Object.values(configuration.slots).flatMap((values) => Object.keys(values))),
  ]
  const selected = selectLanguage(preferred, fallback, available, (language) =>
    keys.every((key) => slotText(configuration, snapshot, key, language) !== null),
  )
  if (selected === null) return null
  const acronym = slotText(configuration, snapshot, 'disclosure_acronym', selected),
    label = slotText(configuration, snapshot, 'disclosure_label', selected),
    message = slotText(configuration, snapshot, 'disclosure_message', selected)
  if (acronym === null || label === null || message === null) return null
  const placements: JsonObject[] = [],
    renderers: Renderer[] = []
  for (const ref of configuration.placementRefs) {
    const placement = ownValue(snapshot.placements, ref)
    if (!placement) continue
    const data = placementData(placement, configuration, snapshot, selected)
    if (data) {
      placements.push(data)
      renderers.push(placement.renderScript)
    }
  }
  if (!placements.length) return null
  return {
    record: {
      contentIdentification: {
        contentId: content.contentId,
        contentType: content.contentType,
        contentHtmlTag: content.contentHtmlTag,
      },
      disclosure: {
        type: content.disclosureType,
        disclosureInformation: {
          disclosureAcronym: acronym.trim(),
          disclosureLabel: label.trim(),
          disclosureGeneralMessage: message.trim(),
          disclosureLanguage: selected,
        },
        disclosurePlacements: placements,
      },
    },
    renderers,
  }
}
export function resolvePage(
  snapshot: Snapshot,
  context: PageContext,
  mode: LanguageMode,
  fallback: string,
  locale: string,
  acceptLanguage: string,
): { payload: JsonObject; renderers: Renderer[] } {
  const preferred = mode === 'visitor_preferred' ? preferredLanguages(acceptLanguage) : [locale]
  const records: JsonObject[] = [],
    renderers: Renderer[] = []
  for (const page of snapshot.pages) {
    if (!context.lookup.includes(normalizePage(page.pageUrl))) continue
    for (const content of page.content) {
      const item = resolveContent(content, snapshot, preferred, fallback)
      if (item) {
        records.push(item.record)
        renderers.push(...item.renderers)
      }
    }
  }
  return { payload: { site: context.site, page: context.page, contentRecords: records }, renderers }
}
