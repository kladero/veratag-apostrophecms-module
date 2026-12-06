import { DomainError } from '../core/errors.js'
export const pushReceivePath = '/veratag/v1/push-api/receive'
export type HostRequest = {
  pushAuthorization?: string
  user?: unknown
  body?: unknown
  query?: unknown
  params?: unknown
  headers: Record<string, string | string[] | undefined>
  cookies?: unknown
  method: string
  originalUrl: string
  locale?: unknown
  res?: HostResponse
  data?: unknown
}
export interface HostResponse {
  status(code: number): HostResponse
  set(name: string, value: string): HostResponse
  json(value: unknown): unknown
  send(value: string | Buffer): unknown
}
export function header(req: HostRequest, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()]
  return typeof value === 'string' ? value : undefined
}
export function administrator(req: HostRequest): { name: string } {
  const user = req.user
  if (typeof user !== 'object' || user === null)
    throw new DomainError('veratag_unauthenticated', 401, 'Authentication is required.')
  if (!('role' in user) || user.role !== 'admin')
    throw new DomainError('veratag_forbidden', 403, 'Administrator permission is required.')
  if (!('title' in user) || typeof user.title !== 'string')
    throw new DomainError('veratag_user_data', 500, 'Administrator display name is unavailable.')
  return { name: user.title }
}
// ApostropheCMS has no per-session token: its own middleware rejects unsafe requests without the SameSite CSRF
// cookie before they reach this module. The fixed header value additionally rules out cross-origin form posts.
export const nativeCsrfHeaderValue = 'csrf'
export function authorize(req: HostRequest): void {
  administrator(req)
  if (req.method === 'GET' || req.method === 'HEAD') return
  if (header(req, 'x-xsrf-token') !== nativeCsrfHeaderValue)
    throw new DomainError('veratag_csrf', 403, 'Invalid CSRF token.')
}

// ApostropheCMS reads every Bearer header as one of its own login tokens and rejects unknown ones, so the push
// credential is moved out of the headers before the native middleware runs.
export function holdPushAuthorization(req: HostRequest): void {
  if (req.originalUrl.split('?')[0] !== pushReceivePath) return
  const value = header(req, 'authorization')
  if (value === undefined) return
  req.pushAuthorization = value
  delete req.headers.authorization
}
