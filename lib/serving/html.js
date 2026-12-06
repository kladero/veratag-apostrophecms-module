import { encodeForHtml } from '../core/json.js';
export function disclosureData(payload) {
    return Array.isArray(payload.contentRecords) && payload.contentRecords.length > 0
        ? encodeForHtml(payload)
        : '';
}
