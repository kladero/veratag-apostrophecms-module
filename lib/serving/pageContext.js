import { DomainError } from '../core/errors.js';
// Keep the original path spelling and explicit port; URL's serializer can
// erase default ports and resolve dot segments, changing the stored key.
function absolute(value) {
    const parts = /^(https?):\/\/([^/?#]+)([^?#]*)(?:\?[^#]*)?(?:#.*)?$/i.exec(value);
    if (!parts?.[1] ||
        !parts[2] ||
        parts[2].includes('@') ||
        parts[2].includes('\\') ||
        /[\s\\]/.test(parts[3] ?? '')) {
        throw new DomainError('veratag_page_url', 400, 'Invalid disclosure page URL.');
    }
    let parsed;
    try {
        parsed = new URL(value);
    }
    catch {
        throw new DomainError('veratag_page_url', 400, 'Invalid disclosure page URL.');
    }
    if (parsed.username || parsed.password || !parsed.hostname)
        throw new DomainError('veratag_page_url', 400, 'Invalid disclosure page URL.');
    return { origin: `${parts[1].toLowerCase()}://${parts[2].toLowerCase()}`, path: parts[3] || '/' };
}
export function publicOrigin(value) {
    if (!value)
        throw new DomainError('veratag_public_url', 503, 'Set APOS_BASE_URL to the public HTTPS origin.');
    try {
        const result = absolute(value);
        if (!result.origin.startsWith('https://') || result.path !== '/' || /[?#]/.test(value))
            throw new DomainError('veratag_public_url', 503, 'APOS_BASE_URL must be a HTTPS origin.');
        return result.origin;
    }
    catch {
        throw new DomainError('veratag_public_url', 503, 'APOS_BASE_URL must be a HTTPS origin.');
    }
}
export function normalizePage(value) {
    const trimmed = value.trim();
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
        const path = trimmed.split(/[?#]/, 1)[0];
        if (path === undefined || /[\s\\]/.test(path))
            throw new DomainError('veratag_page_url', 400, 'Invalid disclosure page URL.');
        return path.replace(/\/+$/, '') || '/';
    }
    const result = absolute(trimmed);
    return result.origin + (result.path.replace(/\/+$/, '') || '/');
}
export function pageContext(site, requestTarget) {
    if (!requestTarget.startsWith('/') ||
        requestTarget.startsWith('//') ||
        /[\s\\#]/.test(requestTarget))
        throw new DomainError('veratag_page_url', 400, 'Invalid request path.');
    const page = `${site}${requestTarget}`;
    return { site, page, lookup: [normalizePage(page), normalizePage(requestTarget)] };
}
