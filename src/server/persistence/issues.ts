import { ownValue } from '../core/json.js'
import type { Configuration, Content, Issue, Snapshot } from '../core/models.js'
export function templateRefs(config: Configuration): string[] {
  return [
    ...new Set(
      Object.values(config.slots).flatMap((slots) =>
        Object.values(slots).flatMap((slot) => ('templateRef' in slot ? [slot.templateRef] : [])),
      ),
    ),
  ]
}
export function aggregateIssues(content: Content, snapshot: Snapshot): Issue[] {
  const result = [...content.issues]
  const config = content.configurationRef
    ? ownValue(snapshot.configurations, content.configurationRef)
    : undefined
  if (config) {
    result.push(...config.issues)
    for (const ref of new Set(config.placementRefs)) {
      const p = ownValue(snapshot.placements, ref)
      if (p) result.push(...p.issues)
    }
    for (const ref of templateRefs(config)) {
      const t = ownValue(snapshot.textTemplates, ref)
      if (t) result.push(...t.issues)
    }
  }
  return result
}
