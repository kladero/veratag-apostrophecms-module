import { encodeForHtml, type JsonObject } from '../core/json.js'
export function disclosureData(payload: JsonObject): string {
  return Array.isArray(payload.contentRecords) && payload.contentRecords.length > 0
    ? encodeForHtml(payload)
    : ''
}
