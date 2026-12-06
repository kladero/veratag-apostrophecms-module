import { DomainError } from '../core/errors.js'
export function backendFailure(
  status: number,
  statusText: string,
  body: unknown,
  credentials: readonly string[],
): DomainError {
  let detail = ''
  if (
    typeof body === 'object' &&
    body !== null &&
    'message' in body &&
    typeof body.message === 'string'
  )
    detail = body.message
  else if (typeof body === 'string') detail = body
  for (const credential of credentials)
    if (credential) {
      detail = detail.replaceAll(credential, '[redacted]')
      statusText = statusText.replaceAll(credential, '[redacted]')
    }
  detail = detail.replace(/[\u0000-\u001f]/g, ' ').slice(0, 300)
  return new DomainError(
    'veratag_backend_response',
    502,
    `Backend HTTP ${status} ${statusText}${detail ? `: ${detail}` : ''}`,
    'remote-backend-response',
    { code: status, text: statusText },
  )
}
