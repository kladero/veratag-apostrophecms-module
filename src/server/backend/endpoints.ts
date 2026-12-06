import { buildConfig } from '../config/generatedBuildConfig.js'
import { DomainError } from '../core/errors.js'
export type Endpoint =
  | 'pull-synchronization'
  | 'push-api'
  | 'push-api/enabled'
  | 'render-script'
  | 'visitor-disclosure-language-settings'
export function endpointUrl(endpoint: Endpoint, version?: string): URL {
  const base = new URL(buildConfig.backendBaseUrl)
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== '/api'
  )
    throw new DomainError('veratag_backend_url', 500, 'Invalid configured backend URL.')
  const url = new URL(`${base.href}/cms-integrations/${endpoint}`)
  if (endpoint === 'render-script') {
    if (!version || !version.trim())
      throw new DomainError('veratag_renderer_version', 400, 'Renderer version is required.')
    url.searchParams.set('version', version)
  } else if (version !== undefined)
    throw new DomainError('veratag_backend_url', 500, 'Unexpected endpoint version.')
  if (url.origin !== base.origin || url.pathname !== `/api/cms-integrations/${endpoint}`)
    throw new DomainError('veratag_backend_url', 500, 'Backend endpoint is not allowed.')
  return url
}
