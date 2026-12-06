import type { Store, State, Session } from '../persistence/database.js'
import { initialState } from '../persistence/database.js'
import type { BackendClient, RequestOptions } from '../backend/client.js'
import type { CredentialCipher } from '../persistence/settings.js'
import { DomainError } from '../core/errors.js'
export async function resetLocal(store: Store, state: State, session: Session): Promise<void> {
  for (const name of [
    'batches',
    'pages',
    'content',
    'configurations',
    'placements',
    'templates',
    'issues',
    'renderers',
    'renderer_status',
    'push_log',
  ])
    await store.collection(name).deleteMany({}, { session })
  const fresh = initialState(Date.now())
  Object.assign(state, fresh, {
    revision: state.revision,
    lease: state.lease,
    jobHeartbeat: state.jobHeartbeat,
  })
}
export async function unregister(
  store: Store,
  backend: BackendClient,
  cipher: CredentialCipher,
  owner: string,
): Promise<{ ok: true; backendRemovalWarning: string | null }> {
  const state = await store.state()
  let warning: string | null = null
  try {
    const apiKey = cipher.decrypt('apiKey', state.apiKey)
    if (apiKey) {
      const options: RequestOptions = {
        method: 'DELETE',
        endpoint: 'push-api',
        apiKey,
      }
      backend.pushRemoval(await backend.request(options), [apiKey])
    }
  } catch (error) {
    if (!(error instanceof DomainError)) throw error
    warning = error.message
  }
  await store.mutate(owner, async (current, session) => resetLocal(store, current, session))
  return { ok: true, backendRemovalWarning: warning }
}
