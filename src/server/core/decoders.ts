import {
  boolean,
  choice,
  dictionary,
  integer,
  json,
  jsonObject,
  list,
  nonblank,
  nullable,
  record,
  string,
  safeKey,
} from './json.js'
import { invalid } from './errors.js'
import type {
  Channel,
  ChannelPaths,
  Configuration,
  Content,
  EmbeddedPushStatus,
  Issue,
  Language,
  LanguageMode,
  Page,
  Placement,
  PushStatus,
  Slot,
  Snapshot,
  TextTemplate,
} from './models.js'
const textOrNull = nullable(string)
function optionalReference(input: unknown, field: string): string | null {
  const value = input === undefined ? null : textOrNull(input, field)
  if (value === null || value.trim() === '') return null
  return safeKey(value.trim())
}
const languages: readonly Language[] = [
  'bg',
  'hr',
  'cs',
  'da',
  'nl',
  'en',
  'et',
  'fi',
  'fr',
  'de',
  'el',
  'hu',
  'ga',
  'it',
  'lv',
  'lt',
  'mt',
  'pl',
  'pt',
  'ro',
  'sk',
  'sl',
  'es',
  'sv',
]
const modes: readonly LanguageMode[] = ['visitor_preferred', 'server_preferred']
const outcomes: readonly ('SUCCESS' | 'FAILURE')[] = ['SUCCESS', 'FAILURE']
export const language = choice(languages)
export const languageMode = choice(modes)
export function issue(input: unknown, field: string): Issue {
  const r = record(input, field)
  const detectedAt =
    r.detectedAt === undefined ? null : textOrNull(r.detectedAt, `${field}.detectedAt`)
  if (detectedAt !== null && !Number.isFinite(Date.parse(detectedAt)))
    invalid(`${field}.detectedAt must be a valid date.`)
  return {
    id: r.id === undefined ? null : nullable(integer)(r.id, `${field}.id`),
    reason: nonblank(r.reason, `${field}.reason`),
    impact: choice(['action_required', 'action_recommended'])(r.impact, `${field}.impact`),
    message: nonblank(r.message, `${field}.message`),
    detectedAt,
  }
}
const issues = list(issue)
export function slot(input: unknown, field: string): Slot {
  const r = record(input, field)
  if (Object.keys(r).length !== 1) invalid(`${field} must specify exactly one slot value.`)
  if (Object.hasOwn(r, 'custom')) return { custom: string(r.custom, field) }
  return { templateRef: safeKey(nonblank(r.templateRef, field)) }
}
export function configuration(input: unknown, field: string): Configuration {
  const r = record(input, field)
  return {
    name: string(r.name, `${field}.name`),
    issues: r.issues === undefined ? [] : issues(r.issues, `${field}.issues`),
    placementRefs: list((value, name) => safeKey(nonblank(value, name)))(
      r.placementRefs,
      `${field}.placementRefs`,
    ),
    slots: dictionary(dictionary(slot))(r.slots, `${field}.slots`),
  }
}
export function safeRendererName(input: unknown, field: string): string {
  const name = nonblank(input, field)
  const forbidden = new Set([
    'asp',
    'aspx',
    'cgi',
    'phtml',
    'phar',
    'php',
    'php3',
    'php4',
    'php5',
    'php7',
    'php8',
    'pl',
    'py',
    'shtml',
  ])
  if (
    !/^[A-Za-z0-9][A-Za-z0-9._-]*\.js$/i.test(name) ||
    name.includes('..') ||
    name
      .toLowerCase()
      .split('.')
      .some((part) => forbidden.has(part))
  )
    invalid(`${field} is not a safe renderer name.`)
  return name
}
export function placement(input: unknown, field: string): Placement {
  const r = record(input, field),
    schema = record(r.schema, `${field}.schema`),
    renderer = record(r.renderScript, `${field}.renderScript`)
  const bindings = dictionary(nonblank)(r.slotBindings, `${field}.slotBindings`)
  for (const path of Object.keys(bindings)) for (const part of path.split('.')) safeKey(part)
  return {
    name: nonblank(r.name, `${field}.name`),
    issues: r.issues === undefined ? [] : issues(r.issues, `${field}.issues`),
    schema: {
      schemaName: nonblank(schema.schemaName, `${field}.schemaName`),
      schemaVersion: nonblank(schema.schemaVersion, `${field}.schemaVersion`),
    },
    renderScript: {
      fileName: safeRendererName(renderer.fileName, `${field}.fileName`),
      scriptReleaseVersion: nonblank(
        renderer.scriptReleaseVersion,
        `${field}.scriptReleaseVersion`,
      ),
    },
    rawParams: jsonObject(r.rawParams, `${field}.rawParams`),
    slotBindings: bindings,
  }
}
export function textTemplate(input: unknown, field: string): TextTemplate {
  const r = record(input, field)
  return {
    name: string(r.name, `${field}.name`),
    issues: r.issues === undefined ? [] : issues(r.issues, `${field}.issues`),
    texts: dictionary(string)(r.texts, `${field}.texts`),
  }
}
export function content(input: unknown, field: string): Content {
  const r = record(input, field)
  return {
    contentId: nonblank(r.contentId, `${field}.contentId`),
    contentType: nonblank(r.contentType, `${field}.contentType`),
    contentHtmlTag: nonblank(r.contentHtmlTag, `${field}.contentHtmlTag`),
    contentDisplay:
      r.contentDisplay === undefined ? null : json(r.contentDisplay, `${field}.contentDisplay`),
    disclosureType: optionalReference(r.disclosureType, `${field}.disclosureType`),
    configurationRef: optionalReference(r.configurationRef, `${field}.configurationRef`),
    shouldBeDisclosed:
      r.shouldBeDisclosed === undefined
        ? null
        : nullable(boolean)(r.shouldBeDisclosed, `${field}.shouldBeDisclosed`),
    issues: r.issues === undefined ? [] : issues(r.issues, `${field}.issues`),
  }
}
export function page(input: unknown, field: string): Page {
  const r = record(input, field)
  return {
    pageUrl: nonblank(r.pageUrl, `${field}.pageUrl`),
    content: list(content)(r.content, `${field}.content`),
  }
}
export function paths(input: unknown, field: string): ChannelPaths {
  const r = record(input, field)
  return {
    channelDashboardPath: string(r.channelDashboardPath, field),
    channelDisclosureConfigurationsPath: string(r.channelDisclosureConfigurationsPath, field),
    channelDisclosureTextTemplatesPath: string(r.channelDisclosureTextTemplatesPath, field),
    channelDisclosurePlacementsPath: string(r.channelDisclosurePlacementsPath, field),
    channelContentManagementPath: string(r.channelContentManagementPath, field),
    channelSettingsPath: string(r.channelSettingsPath, field),
  }
}
function commonPush(input: unknown, field: string) {
  const r = record(input, field)
  return {
    configured: boolean(r.configured, field),
    enabled: boolean(r.enabled, field),
    secretStub: textOrNull(r.secretStub, field),
    lastPushAttemptAt: textOrNull(r.lastPushAttemptAt, field),
    lastPushAttemptStatus: nullable(choice(outcomes))(r.lastPushAttemptStatus, field),
    lastPushAttemptStatusMessage: textOrNull(r.lastPushAttemptStatusMessage, field),
    lastSuccessfulPushAt: textOrNull(r.lastSuccessfulPushAt, field),
    lastSuccessfulPushMessage: textOrNull(r.lastSuccessfulPushMessage, field),
  }
}
export function embeddedPush(input: unknown, field: string): EmbeddedPushStatus {
  const r = record(input, field)
  return { ...commonPush(r, field), hasSecret: boolean(r.hasSecret, field) }
}
export function pushStatus(input: unknown, field: string): PushStatus {
  const r = record(input, field)
  return {
    ...commonPush(r, field),
    hasCredential: boolean(r.hasCredential, field),
    endpointUrl: textOrNull(r.endpointUrl, field),
  }
}
export function channel(input: unknown, field: string): Channel {
  const r = record(input, field)
  return {
    displayName: textOrNull(r.displayName, field),
    paths: paths(r.paths, field),
    visitorPreferredDisclosureLanguageMode: languageMode(
      r.visitorPreferredDisclosureLanguageMode,
      field,
    ),
    visitorFallbackDisclosureLanguageBcp47: language(
      r.visitorFallbackDisclosureLanguageBcp47,
      field,
    ),
    pushApiStatus: nullable(embeddedPush)(r.pushApiStatus, field),
  }
}
export function snapshot(input: unknown, field: string): Snapshot {
  const r = record(input, field)
  const pages = list(page)(r.pages, `${field}.pages`)
  const seen = new Set<string>()
  for (const p of pages) {
    if (seen.has(p.pageUrl)) invalid('Duplicate page URL in snapshot.')
    seen.add(p.pageUrl)
    const ids = new Set<string>()
    for (const c of p.content) {
      if (ids.has(c.contentId)) invalid('Duplicate content ID on page.')
      ids.add(c.contentId)
    }
  }
  return {
    channelDetails: channel(r.channelDetails, `${field}.channelDetails`),
    configurations: dictionary(configuration)(r.configurations, `${field}.configurations`),
    placements: dictionary(placement)(r.placements, `${field}.placements`),
    textTemplates: dictionary(textTemplate)(r.textTemplates, `${field}.textTemplates`),
    pages,
  }
}
