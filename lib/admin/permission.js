import { DomainError } from '../core/errors.js';
export const pushReceivePath = '/veratag/v1/push-api/receive';
export function header(req, name) {
    const value = req.headers[name.toLowerCase()];
    return typeof value === 'string' ? value : undefined;
}
export function administrator(req) {
    const user = req.user;
    if (typeof user !== 'object' || user === null)
        throw new DomainError('veratag_unauthenticated', 401, 'Authentication is required.');
    if (!('role' in user) || user.role !== 'admin')
        throw new DomainError('veratag_forbidden', 403, 'Administrator permission is required.');
    if (!('title' in user) || typeof user.title !== 'string')
        throw new DomainError('veratag_user_data', 500, 'Administrator display name is unavailable.');
    return { name: user.title };
}
// ApostropheCMS has no per-session token: its own middleware rejects unsafe requests without the SameSite CSRF
// cookie before they reach this module. The fixed header value additionally rules out cross-origin form posts.
export const nativeCsrfHeaderValue = 'csrf';
export function authorize(req) {
    administrator(req);
    if (req.method === 'GET' || req.method === 'HEAD')
        return;
    if (header(req, 'x-xsrf-token') !== nativeCsrfHeaderValue)
        throw new DomainError('veratag_csrf', 403, 'Invalid CSRF token.');
}
// ApostropheCMS reads every Bearer header as one of its own login tokens and rejects unknown ones, so the push
// credential is moved out of the headers before the native middleware runs.
export function holdPushAuthorization(req) {
    if (req.originalUrl.split('?')[0] !== pushReceivePath)
        return;
    const value = header(req, 'authorization');
    if (value === undefined)
        return;
    req.pushAuthorization = value;
    delete req.headers.authorization;
}
