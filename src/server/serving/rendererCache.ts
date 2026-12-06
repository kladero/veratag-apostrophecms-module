import { createHash } from 'node:crypto'
import { DomainError, type ErrorSource } from '../core/errors.js'
import { boolean, choice, integer, nullable, record, string, list } from '../core/json.js'
import { safeRendererName } from '../core/decoders.js'
import type { Renderer, Snapshot } from '../core/models.js'
import type { BackendClient, RequestOptions } from '../backend/client.js'
import { fetchRenderer } from '../backend/renderer.js'
import { allocate, type Session, type Store } from '../persistence/database.js'
import type { Repository } from '../persistence/repositories.js'
import type { CredentialCipher } from '../persistence/settings.js'
export type CacheRow = Readonly<{
  id: number
  fileName: string
  version: string
  bytesBase64: string
  digest: string
  fetchedAt: string
}>
export type RendererStatus = Readonly<{
  fileName: string
  requiredVersion: string
  cachedVersion: string | null
  lastFetchOk: boolean
  lastFetchErrorMessage: string | null
  lastFetchAt: string | null
}>
type StoredStatus = RendererStatus &
  Readonly<{
    id: number
    httpResponseCode: number
    httpStatusText: string
    statusSource: ErrorSource
    message: string
    httpCallMade: boolean
    conflictingVersions: readonly string[]
  }>
type RequiredRenderer = Renderer & Readonly<{ conflictingVersions: readonly string[] }>
function digest(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}
function cacheRow(value: unknown): CacheRow {
  const r = record(value, 'renderer row')
  return {
    id: integer(r.id, 'renderer ID'),
    fileName: safeRendererName(r.fileName, 'filename'),
    version: string(r.version, 'version'),
    bytesBase64: string(r.bytesBase64, 'renderer bytes'),
    digest: string(r.digest, 'renderer digest'),
    fetchedAt: string(r.fetchedAt, 'renderer fetch time'),
  }
}
function statusRow(value: unknown): StoredStatus {
  const r = record(value, 'renderer status')
  return {
    id: integer(r.id, 'status ID'),
    fileName: safeRendererName(r.fileName, 'filename'),
    requiredVersion: string(r.requiredVersion, 'version'),
    cachedVersion: nullable(string)(r.cachedVersion, 'cached version'),
    lastFetchOk: boolean(r.lastFetchOk, 'last result'),
    lastFetchErrorMessage: nullable(string)(r.lastFetchErrorMessage, 'last message'),
    lastFetchAt: nullable(string)(r.lastFetchAt, 'last time'),
    httpResponseCode: integer(r.httpResponseCode, 'HTTP code'),
    httpStatusText: string(r.httpStatusText, 'HTTP text'),
    statusSource: choice<ErrorSource>([
      'local-plugin',
      'remote-http-protocol',
      'remote-backend-response',
    ])(r.statusSource, 'status source'),
    message: string(r.message, 'status message'),
    httpCallMade: boolean(r.httpCallMade, 'HTTP call'),
    conflictingVersions: list(string)(r.conflictingVersions, 'conflicting versions'),
  }
}
function validBytes(row: CacheRow): Buffer | null {
  const bytes = Buffer.from(row.bytesBase64, 'base64')
  return bytes.length <= 1048576 &&
    bytes.length > 0 &&
    bytes.toString('base64') === row.bytesBase64 &&
    digest(bytes) === row.digest
    ? bytes
    : null
}
function required(snapshot: Snapshot | null): RequiredRenderer[] {
  const map = new Map<string, Set<string>>()
  if (snapshot)
    for (const p of Object.values(snapshot.placements)) {
      const r = p.renderScript,
        versions = map.get(r.fileName) ?? new Set<string>()
      versions.add(r.scriptReleaseVersion)
      map.set(r.fileName, versions)
    }
  const result: RequiredRenderer[] = []
  for (const [fileName, versions] of map) {
    const ordered = [...versions].sort(),
      scriptReleaseVersion = ordered.pop()
    if (scriptReleaseVersion === undefined)
      throw new DomainError('veratag_renderer_version', 500, 'Required renderer has no version.')
    result.push({ fileName, scriptReleaseVersion, conflictingVersions: ordered })
  }
  return result.sort((a, b) => a.fileName.localeCompare(b.fileName, 'en'))
}
export class RendererCache {
  constructor(
    private readonly store: Store,
    private readonly repository: Repository,
    private readonly client: BackendClient,
    private readonly cipher: CredentialCipher,
  ) {}
  async status() {
    return this.store.read(async (state, session) => {
      const snapshot = (await this.repository.load(state, session)).snapshot,
        rows = (await this.repository.rows('renderer_status', session)).map(statusRow),
        cache = (await this.repository.rows('renderers', session)).map(cacheRow)
      const requirements = required(snapshot)
      const statuses = requirements.map((r) => {
        const row = rows.find(
            (s) => s.fileName === r.fileName && s.requiredVersion === r.scriptReleaseVersion,
          ),
          cached = cache.find((c) => c.fileName === r.fileName && validBytes(c))
        const lastFetchOk = cached?.version === r.scriptReleaseVersion && (row?.lastFetchOk ?? true)
        return {
          fileName: r.fileName,
          requiredVersion: r.scriptReleaseVersion,
          cachedVersion: cached?.version ?? null,
          lastFetchOk,
          lastFetchErrorMessage: lastFetchOk ? null : (row?.lastFetchErrorMessage ?? null),
          lastFetchAt: row?.lastFetchAt ?? null,
        }
      })
      const conflicts = requirements.filter((r) => r.conflictingVersions.length > 0)
      const ok = statuses.every((s) => s.lastFetchOk) && conflicts.length === 0
      const message = conflicts.length
        ? `Conflicting renderer versions: ${conflicts.map((r) => `${r.fileName} (${[...r.conflictingVersions, r.scriptReleaseVersion].join(', ')}; selected ${r.scriptReleaseVersion})`).join('; ')}.`
        : !statuses.length
          ? 'No render scripts are currently required.'
          : ok
            ? 'All required render scripts are cached.'
            : 'One or more required render scripts are missing or stale.'
      return { ok, message, statuses }
    })
  }
  async reconcile(owner: string): Promise<void> {
    const input = await this.store.read(async (state, session) => ({
      state,
      snapshot: (await this.repository.load(state, session)).snapshot,
      cache: (await this.repository.rows('renderers', session)).map(cacheRow),
    }))
    for (const r of required(input.snapshot)) {
      const existing = input.cache.find((c) => c.fileName === r.fileName)
      const alreadyCurrent =
        existing?.version === r.scriptReleaseVersion && validBytes(existing) !== null
      await this.store.renew(owner)
      let bytes: Buffer | null = null,
        errorMessage: string | null = null,
        code = 0,
        text = '',
        source: ErrorSource = 'local-plugin',
        httpCallMade = false
      if (!alreadyCurrent)
        try {
          const options: RequestOptions = {
            method: 'GET',
            endpoint: 'render-script',
            apiKey: this.cipher.decrypt('apiKey', input.state.apiKey),
            version: r.scriptReleaseVersion,
          }
          const response = await fetchRenderer(this.client, options)
          bytes = response.bytes
          code = response.status
          text = response.statusText
          source = 'remote-backend-response'
          httpCallMade = true
        } catch (error) {
          if (!(error instanceof DomainError)) throw error
          errorMessage = error.message
          source = error.source
          httpCallMade = source !== 'local-plugin'
          if (error.http) {
            code = error.http.code
            text = error.http.text
          }
        }
      const fetchedAt = new Date().toISOString()
      await this.store.mutate(owner, async (state, session) => {
        if (bytes) {
          const row: CacheRow = {
            id: existing?.id ?? allocate(state),
            fileName: r.fileName,
            version: r.scriptReleaseVersion,
            bytesBase64: bytes.toString('base64'),
            digest: digest(bytes),
            fetchedAt,
          }
          await this.store
            .collection('renderers')
            .replaceOne({ fileName: r.fileName }, row, { session, upsert: true })
        }
        const raw = await this.store
          .collection('renderer_status')
          .findOne({ fileName: r.fileName, requiredVersion: r.scriptReleaseVersion }, { session })
        const old = raw === null ? null : statusRow(raw)
        const row: StoredStatus = {
          id: old?.id ?? allocate(state),
          fileName: r.fileName,
          requiredVersion: r.scriptReleaseVersion,
          cachedVersion: bytes
            ? r.scriptReleaseVersion
            : existing && validBytes(existing)
              ? existing.version
              : null,
          lastFetchOk: alreadyCurrent || bytes !== null,
          lastFetchErrorMessage: errorMessage,
          lastFetchAt: alreadyCurrent ? (old?.lastFetchAt ?? existing.fetchedAt) : fetchedAt,
          httpResponseCode: alreadyCurrent ? (old?.httpResponseCode ?? 0) : code,
          httpStatusText: alreadyCurrent ? (old?.httpStatusText ?? '') : text,
          statusSource: source,
          message: alreadyCurrent
            ? 'Render script is already up to date.'
            : (errorMessage ?? 'Render script downloaded successfully.'),
          httpCallMade,
          conflictingVersions: r.conflictingVersions,
        }
        await this.store
          .collection('renderer_status')
          .replaceOne({ fileName: r.fileName, requiredVersion: r.scriptReleaseVersion }, row, {
            session,
            upsert: true,
          })
      })
    }
    await this.store.mutate(owner, async (state) => {
      state.nextRenderAt = Date.now() + 2700000
    })
  }
  async urls(
    renderers: readonly Renderer[],
    session: Session,
    snapshot: Snapshot,
  ): Promise<string[]> {
    const rows = (await this.repository.rows('renderers', session)).map(cacheRow),
      seen = new Set<string>(),
      urls: string[] = [],
      active = new Map(required(snapshot).map((r) => [r.fileName, r.scriptReleaseVersion]))
    for (const r of renderers) {
      if (seen.has(r.fileName) || active.get(r.fileName) !== r.scriptReleaseVersion) continue
      const row = rows.find(
        (c) => c.fileName === r.fileName && c.version === r.scriptReleaseVersion && validBytes(c),
      )
      if (!row) continue
      seen.add(r.fileName)
      urls.push(
        `/veratag/render-scripts/${encodeURIComponent(row.fileName)}?version=${encodeURIComponent(row.version)}&sha256=${row.digest}`,
      )
    }
    return urls
  }
  async bytes(name: string, version: string, hash: string): Promise<Buffer | null> {
    return this.store.read(async (state, session) => {
      const snapshot = (await this.repository.load(state, session)).snapshot
      if (
        !required(snapshot).some((r) => r.fileName === name && r.scriptReleaseVersion === version)
      )
        return null
      const raw = await this.store
        .collection('renderers')
        .findOne({ fileName: name, version, digest: hash }, { session })
      return raw === null ? null : validBytes(cacheRow(raw))
    })
  }
}
