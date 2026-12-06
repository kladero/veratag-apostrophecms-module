import { normalizePage } from '../serving/pageContext.js'
import { DomainError } from '../core/errors.js'
import { snapshot } from '../core/decoders.js'
import type { BackendClient, RequestOptions } from '../backend/client.js'
import type { CredentialCipher } from '../persistence/settings.js'
import type { Store, Attempt } from '../persistence/database.js'
import type { Repository } from '../persistence/repositories.js'
import { publishSnapshot } from '../persistence/snapshot.js'
import type { RendererCache } from '../serving/rendererCache.js'
export class PullService {
  constructor(
    private readonly store: Store,
    private readonly repository: Repository,
    private readonly backend: BackendClient,
    private readonly cipher: CredentialCipher,
    private readonly renderers: RendererCache,
  ) {}
  async status() {
    return this.store.read(async (state, session) => {
      const local = await this.repository.load(state, session)
      return {
        entryCount: state.attempt.receivedDisclosureEntryCount,
        lastPullSynchronizationStatus: state.attempt,
        nextPullSynchronizationAt: new Date(state.nextPullAt).toISOString(),
        storedContentCount: local.content.length,
        storedContentSynchronizedAt: local.batch?.fetchedAt ?? null,
      }
    })
  }
  async run(owner: string) {
    const state = await this.store.state()
    let batchId: number | null = null,
      count: number | null = null,
      code = 0,
      statusText = '',
      message = '',
      ok = false,
      source: Attempt['statusSource'] = 'local-plugin',
      phase: 'request' | 'decode' | 'persistence' = 'request'
    try {
      const apiKey = this.cipher.decrypt('apiKey', state.apiKey)
      const options: RequestOptions = {
        method: 'GET',
        endpoint: 'pull-synchronization',
        apiKey,
      }
      const response = await this.backend.request(options)
      code = response.status
      statusText = response.statusText
      source = 'remote-backend-response'
      phase = 'decode'
      const data = snapshot(this.backend.json(response, [apiKey]), 'pull response')
      for (const page of data.pages) normalizePage(page.pageUrl)
      phase = 'persistence'
      count = data.pages.reduce((n, p) => n + p.content.length, 0)
      await this.store.mutate(owner, async (current) => {
        current.channel = data.channelDetails
        current.connected = true
        const embedded = data.channelDetails.pushApiStatus
        current.pushEnabled =
          current.pushSecret !== null &&
          embedded !== null &&
          embedded.configured &&
          embedded.enabled
      })
      batchId = await publishSnapshot(this.store, this.repository, owner, data)
      ok = true
      message = 'Pull synchronization completed successfully.'
    } catch (error) {
      if (phase === 'persistence') {
        source = 'local-plugin'
        code = 0
        statusText = ''
        message = 'Local snapshot could not be stored.'
      } else if (error instanceof DomainError) {
        source =
          phase === 'decode' && error.source === 'local-plugin'
            ? 'remote-backend-response'
            : error.source
        message = error.message
        if (error.http) {
          code = error.http.code
          statusText = error.http.text
        }
      } else throw error
    }
    if (!ok) count = null
    await this.store.mutate(owner, async (current) => {
      current.attempt = {
        httpResponseCode: code,
        httpStatusText: statusText,
        message,
        ok,
        receivedDisclosureEntryCount: count,
        statusSource: source,
        updated_at: new Date().toISOString(),
      }
      current.nextPullAt = Date.now() + 2700000
    })
    if (ok) await this.renderers.reconcile(owner)
    return { ...(await this.status()), batchId, message, ok }
  }
}
