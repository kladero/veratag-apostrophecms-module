import { randomUUID } from 'node:crypto'
import { DomainError } from '../core/errors.js'
import { boolean, integer, nullable, record, string } from '../core/json.js'
import { channel, pushStatus } from '../core/decoders.js'
import { emptyPush, type Channel, type PushStatus } from '../core/models.js'
import { encryptedCredential, type EncryptedCredential } from './settings.js'

// The host supplies its own MongoDB driver. No separate database connection is opened.
export interface Session {
  withTransaction<T>(
    callback: () => Promise<T>,
    options: { readConcern: { level: 'snapshot' }; writeConcern: { w: 'majority' } },
  ): Promise<T>
  endSession(): Promise<void>
}
export interface Collection {
  createIndex(keys: Record<string, 1 | -1>, options?: { unique?: boolean }): Promise<unknown>
  findOne(filter: Record<string, unknown>, options?: { session?: Session }): Promise<unknown>
  find(
    filter: Record<string, unknown>,
    options?: { session?: Session },
  ): { toArray(): Promise<unknown[]> }
  updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: { session?: Session; upsert?: boolean },
  ): Promise<{ matchedCount: number }>
  replaceOne(
    filter: Record<string, unknown>,
    replacement: object,
    options?: { session?: Session; upsert?: boolean },
  ): Promise<{ matchedCount: number }>
  deleteMany(filter: Record<string, unknown>, options?: { session?: Session }): Promise<unknown>
}
export interface Database {
  databaseName: string
  collection(name: string): Collection
  command(command: object): Promise<unknown>
}
export interface DatabaseClient {
  startSession(): Session
}
export type Attempt = Readonly<{
  httpResponseCode: number
  httpStatusText: string
  message: string
  ok: boolean
  receivedDisclosureEntryCount: number | null
  statusSource: 'local-plugin' | 'remote-http-protocol' | 'remote-backend-response'
  updated_at: string
}>
export type Lease = Readonly<{ owner: string; expiresAt: number }>
export type State = {
  _id: 'state'
  schemaVersion: number
  revision: number
  nextId: number
  apiKey: EncryptedCredential | null
  pushSecret: EncryptedCredential | null
  pushEnabled: boolean
  pushStatus: PushStatus
  channel: Channel | null
  connected: boolean
  verificationToken: string
  attempt: Attempt
  nextPullAt: number
  nextRenderAt: number
  jobHeartbeat: number | null
  lease: Lease | null
  lastReceivedAt: string | null
}
export const emptyAttempt: Attempt = {
  httpResponseCode: 0,
  httpStatusText: '',
  message: '',
  ok: false,
  receivedDisclosureEntryCount: null,
  statusSource: 'local-plugin',
  updated_at: '',
}
export function initialState(now: number): State {
  return {
    _id: 'state',
    schemaVersion: 1,
    revision: 0,
    nextId: 1,
    apiKey: null,
    pushSecret: null,
    pushEnabled: false,
    pushStatus: emptyPush,
    channel: null,
    connected: false,
    verificationToken: '',
    attempt: emptyAttempt,
    nextPullAt: now,
    nextRenderAt: now,
    jobHeartbeat: null,
    lease: null,
    lastReceivedAt: null,
  }
}
function attempt(value: unknown): Attempt {
  const r = record(value, 'attempt'),
    source = r.statusSource
  if (
    source !== 'local-plugin' &&
    source !== 'remote-http-protocol' &&
    source !== 'remote-backend-response'
  )
    throw new DomainError('veratag_database_data', 500, 'Invalid attempt source.')
  return {
    httpResponseCode: integer(r.httpResponseCode, 'attempt HTTP code'),
    httpStatusText: string(r.httpStatusText, 'attempt HTTP text'),
    message: string(r.message, 'attempt message'),
    ok: boolean(r.ok, 'attempt success'),
    receivedDisclosureEntryCount: nullable(integer)(
      r.receivedDisclosureEntryCount,
      'attempt count',
    ),
    statusSource: source,
    updated_at: string(r.updated_at, 'attempt time'),
  }
}
function lease(value: unknown): Lease {
  const r = record(value, 'lease')
  return { owner: string(r.owner, 'lease owner'), expiresAt: integer(r.expiresAt, 'lease expiry') }
}
function decodeState(value: unknown): State {
  const r = record(value, 'state')
  if (r._id !== 'state' || r.schemaVersion !== 1)
    throw new DomainError('veratag_schema_version', 503, 'Unsupported schema version.')
  return {
    _id: 'state',
    schemaVersion: 1,
    revision: integer(r.revision, 'revision'),
    nextId: integer(r.nextId, 'next ID'),
    apiKey: nullable(encryptedCredential)(r.apiKey, 'API key'),
    pushSecret: nullable(encryptedCredential)(r.pushSecret, 'push secret'),
    pushEnabled: boolean(r.pushEnabled, 'push enabled'),
    pushStatus: pushStatus(r.pushStatus, 'push status'),
    channel: nullable(channel)(r.channel, 'channel'),
    connected: boolean(r.connected, 'connected'),
    verificationToken: string(r.verificationToken, 'verification token'),
    attempt: attempt(r.attempt),
    nextPullAt: integer(r.nextPullAt, 'next pull'),
    nextRenderAt: integer(r.nextRenderAt, 'next renderer check'),
    jobHeartbeat: nullable(integer)(r.jobHeartbeat, 'heartbeat'),
    lease: nullable(lease)(r.lease, 'lease'),
    lastReceivedAt: nullable(string)(r.lastReceivedAt, 'last delivery'),
  }
}
export function allocate(state: State): number {
  if (
    !Number.isSafeInteger(state.nextId) ||
    state.nextId < 1 ||
    state.nextId >= Number.MAX_SAFE_INTEGER
  )
    throw new DomainError('veratag_id_limit', 500, 'Identifier capacity exhausted.')
  return state.nextId++
}
const names = [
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
]
export class Store {
  constructor(
    readonly db: Database,
    private readonly client: DatabaseClient,
  ) {}
  collection(name: string): Collection {
    if (name !== 'state' && !names.includes(name))
      throw new DomainError('veratag_collection', 500, 'Unknown module collection.')
    return this.db.collection(`veratag_${name}`)
  }
  private async requireReplicaSet(): Promise<void> {
    const hello = record(await this.db.command({ hello: 1 }), 'database capabilities')
    if (typeof hello.setName !== 'string' || !hello.setName)
      throw new DomainError('veratag_replica_set', 503, 'MongoDB replica set is required.')
  }
  async checkTransactionSupport(): Promise<State> {
    await this.requireReplicaSet()
    return this.read(async (state) => state)
  }
  async ensureSchema(): Promise<void> {
    await this.requireReplicaSet()
    const existing = await this.collection('state').findOne({ _id: 'state' })
    if (existing !== null) decodeState(existing)
    for (const name of names) await this.collection(name).createIndex({ id: 1 }, { unique: true })
    await this.collection('pages').createIndex({ pageUrl: 1 }, { unique: true })
    await this.collection('pages').createIndex({ lookup: 1 })
    await this.collection('content').createIndex({ pageId: 1, contentId: 1 }, { unique: true })
    await this.collection('content').createIndex({ configurationRef: 1 })
    await this.collection('content').createIndex({ contentType: 1 })
    await this.collection('content').createIndex({ disclosureType: 1 })
    for (const name of ['configurations', 'placements', 'templates'])
      await this.collection(name).createIndex({ ref: 1 }, { unique: true })
    await this.collection('configurations').createIndex({ placementRefs: 1 })
    await this.collection('configurations').createIndex({ templateRefs: 1 })
    await this.collection('placements').createIndex({ fileName: 1 })
    await this.collection('issues').createIndex({ contentItemId: 1 })
    await this.collection('issues').createIndex({ impact: 1 })
    await this.collection('renderers').createIndex({ fileName: 1 }, { unique: true })
    await this.collection('renderer_status').createIndex(
      { fileName: 1, requiredVersion: 1 },
      { unique: true },
    )
    await this.collection('push_log').createIndex({ receivedAt: -1, id: -1 })
    await this.collection('state').updateOne(
      { _id: 'state' },
      { $setOnInsert: initialState(Date.now()) },
      { upsert: true },
    )
    await this.read(async () => true)
  }
  async state(session?: Session): Promise<State> {
    return decodeState(
      await this.collection('state').findOne({ _id: 'state' }, session ? { session } : undefined),
    )
  }
  async read<T>(work: (state: State, session: Session) => Promise<T>): Promise<T> {
    const session = this.client.startSession()
    try {
      return await session.withTransaction(async () => work(await this.state(session), session), {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      })
    } finally {
      await session.endSession()
    }
  }
  async claim(): Promise<string | null> {
    const owner = randomUUID(),
      now = Date.now()
    const result = await this.collection('state').updateOne(
      { _id: 'state', $or: [{ lease: null }, { 'lease.expiresAt': { $lte: now } }] },
      { $set: { lease: { owner, expiresAt: now + 300000 } }, $inc: { revision: 1 } },
    )
    return result.matchedCount === 1 ? owner : null
  }
  async release(owner: string): Promise<void> {
    await this.collection('state').updateOne(
      { _id: 'state', 'lease.owner': owner },
      { $set: { lease: null }, $inc: { revision: 1 } },
    )
  }
  async renew(owner: string): Promise<void> {
    const r = await this.collection('state').updateOne(
      { _id: 'state', 'lease.owner': owner, 'lease.expiresAt': { $gt: Date.now() } },
      { $set: { 'lease.expiresAt': Date.now() + 300000 }, $inc: { revision: 1 } },
    )
    if (r.matchedCount !== 1)
      throw new DomainError('veratag_lease_lost', 409, 'Synchronization claim expired.')
  }
  async mutate<T>(owner: string, work: (state: State, session: Session) => Promise<T>): Promise<T> {
    return this.read(async (state, session) => {
      if (state.lease?.owner !== owner || state.lease.expiresAt <= Date.now())
        throw new DomainError('veratag_lease_lost', 409, 'Synchronization claim expired.')
      const revision = state.revision
      const result = await work(state, session)
      state.revision++
      const update = await this.collection('state').replaceOne(
        { _id: 'state', revision, 'lease.owner': owner },
        state,
        { session },
      )
      if (update.matchedCount !== 1)
        throw new DomainError(
          'veratag_revision_conflict',
          409,
          'State changed during synchronization.',
        )
      return result
    })
  }
  async exclusive<T>(work: (owner: string) => Promise<T>): Promise<T> {
    const owner = await this.claim()
    if (owner === null)
      throw new DomainError('veratag_busy', 409, 'Another synchronization is running.')
    try {
      return await work(owner)
    } finally {
      await this.release(owner)
    }
  }
}
