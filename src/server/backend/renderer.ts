import { backendFailure } from './errors.js'
import { DomainError } from '../core/errors.js'
import type { BackendClient, HttpResult, RequestOptions } from './client.js'
export async function fetchRenderer(
  client: BackendClient,
  options: RequestOptions,
): Promise<HttpResult> {
  const result = await client.request(options)
  if (result.status < 200 || result.status >= 300)
    throw backendFailure(result.status, result.statusText, result.bytes.toString('utf8'), [
      options.apiKey,
    ])
  if (!result.bytes.toString('utf8').trim() || result.bytes.length > 1048576)
    throw new DomainError(
      'veratag_renderer_content',
      502,
      'Renderer response is empty or too large.',
      'remote-backend-response',
      { code: result.status, text: result.statusText },
    )
  return result
}
