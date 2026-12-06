import type { Snapshot } from '../core/models.js'
import type { Repository } from './repositories.js'
import type { Store } from './database.js'
export async function publishSnapshot(
  store: Store,
  repository: Repository,
  owner: string,
  snapshot: Snapshot,
): Promise<number | null> {
  return store.mutate(owner, async (state, session) => {
    const previous = await repository.load(state, session)
    return repository.save(state, session, snapshot, previous, true)
  })
}
