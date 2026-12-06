import { configuration, content, issue, placement, textTemplate } from '../core/decoders.js'
import type {
  Configuration,
  Content,
  Issue,
  Page,
  Placement,
  Snapshot,
  TextTemplate,
} from '../core/models.js'
import { integer, record, string, type Decoder } from '../core/json.js'
import { DomainError } from '../core/errors.js'
import { normalizePage } from '../serving/pageContext.js'
import { aggregateIssues, templateRefs } from './issues.js'
import { allocate, type Session, type State, type Store } from './database.js'
export type StoredContent = Readonly<{ id: number; pageId: number; data: Content }>
export type StoredPage = Readonly<{ id: number; pageUrl: string; batchId: number }>
export type Batch = Readonly<{ id: number; fetchedAt: string }>
export type StoredSnapshot = Readonly<{
  snapshot: Snapshot | null
  pages: StoredPage[]
  content: StoredContent[]
  batch: Batch | null
  issuesByContent: ReadonlyMap<number, Issue[]>
}>
export class Repository {
  constructor(readonly store: Store) {}
  async rows(name: string, session: Session): Promise<Record<string, unknown>[]> {
    return (await this.store.collection(name).find({}, { session }).toArray()).map((x) =>
      record(x, name),
    )
  }
  async refs<T>(name: string, decode: Decoder<T>, session: Session): Promise<Record<string, T>> {
    return Object.fromEntries(
      (await this.rows(name, session)).map((row) => [
        string(row.ref, `${name} ref`),
        decode(row.data, name),
      ]),
    )
  }
  async load(state: State, session: Session): Promise<StoredSnapshot> {
    const pageRows = (await this.rows('pages', session))
      .map((r) => ({
        id: integer(r.id, 'page ID'),
        pageUrl: string(r.pageUrl, 'page URL'),
        batchId: integer(r.batchId, 'batch ID'),
      }))
      .sort((a, b) => a.id - b.id)
    const items = (await this.rows('content', session))
      .map((r) => ({
        id: integer(r.id, 'content ID'),
        pageId: integer(r.pageId, 'page ID'),
        data: content(r.data, 'content'),
      }))
      .sort((a, b) => a.id - b.id)
    const batches = (await this.rows('batches', session))
      .map((r) => ({ id: integer(r.id, 'batch ID'), fetchedAt: string(r.fetchedAt, 'batch time') }))
      .sort((a, b) => b.id - a.id)
    const issuesByContent = new Map<number, Issue[]>()
    for (const row of await this.rows('issues', session)) {
      const itemId = integer(row.contentItemId, 'issue content ID')
      const value = {
        ...issue(row.data, 'stored issue'),
        id: integer(row.id, 'issue ID'),
        detectedAt: string(row.detectedAt, 'issue detection time'),
      }
      const values = issuesByContent.get(itemId) ?? []
      values.push(value)
      issuesByContent.set(itemId, values)
    }
    for (const values of issuesByContent.values()) values.sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
    const configurations = await this.refs('configurations', configuration, session),
      placements = await this.refs('placements', placement, session),
      textTemplates = await this.refs('templates', textTemplate, session)
    if (!state.channel && (pageRows.length || items.length))
      throw new DomainError('veratag_database_data', 500, 'Content exists without channel state.')
    const pages: Page[] = pageRows.map((p) => ({
      pageUrl: p.pageUrl,
      content: items.filter((c) => c.pageId === p.id).map((c) => c.data),
    }))
    return {
      snapshot: state.channel
        ? { channelDetails: state.channel, configurations, placements, textTemplates, pages }
        : null,
      pages: pageRows,
      content: items,
      batch: batches[0] ?? null,
      issuesByContent,
    }
  }
  async replaceRows(
    name: string,
    rows: readonly { id: number }[],
    session: Session,
  ): Promise<void> {
    const existing = await this.rows(name, session)
    const existingById = new Map(existing.map((row) => [integer(row.id, `${name} ID`), row]))
    await this.store
      .collection(name)
      .deleteMany({ id: { $nin: rows.map((r) => r.id) } }, { session })
    for (const row of rows) {
      const old = existingById.get(row.id)
      if (old) {
        const { _id, ...data } = old
        if (JSON.stringify(data) === JSON.stringify(row)) continue
      }
      await this.store.collection(name).replaceOne({ id: row.id }, row, { session, upsert: true })
    }
  }
  async writeRefs<T>(
    name: string,
    values: Readonly<Record<string, T>>,
    derive: (value: T) => object,
    state: State,
    session: Session,
  ): Promise<void> {
    const existing = await this.rows(name, session),
      ids = new Map(existing.map((row) => [string(row.ref, 'reference'), integer(row.id, 'ID')]))
    await this.replaceRows(
      name,
      Object.entries(values).map(([ref, data]) => ({
        id: ids.get(ref) ?? allocate(state),
        ref,
        data,
        ...derive(data),
      })),
      session,
    )
  }
  async save(
    state: State,
    session: Session,
    snapshot: Snapshot,
    previous: StoredSnapshot,
    replace: boolean,
  ): Promise<number | null> {
    const batch = replace
      ? { id: allocate(state), fetchedAt: new Date().toISOString() }
      : previous.batch
    if (replace && batch) await this.replaceRows('batches', [batch], session)
    const oldIssues = new Map<string, { id: number; detectedAt: string }[]>()
    const issueKey = (contentItemId: number, value: Issue) =>
      JSON.stringify([contentItemId, value.reason, value.impact, value.message, value.detectedAt])
    if (!replace)
      for (const row of await this.rows('issues', session)) {
        const key = issueKey(
          integer(row.contentItemId, 'issue content ID'),
          issue(row.data, 'stored issue'),
        )
        const values = oldIssues.get(key) ?? []
        values.push({
          id: integer(row.id, 'issue ID'),
          detectedAt: string(row.detectedAt, 'issue detection time'),
        })
        oldIssues.set(key, values)
      }
    const now = new Date().toISOString()
    const pages: { id: number; pageUrl: string; batchId: number; lookup: string }[] = [],
      items: {
        id: number
        pageId: number
        contentId: string
        contentType: string
        configurationRef: string | null
        disclosureType: string | null
        data: Content
      }[] = [],
      issues: {
        id: number
        contentItemId: number
        impact: string
        data: Issue
        detectedAt: string
      }[] = []
    for (const page of snapshot.pages) {
      const old = replace ? undefined : previous.pages.find((p) => p.pageUrl === page.pageUrl),
        id = old?.id ?? allocate(state)
      pages.push({
        id,
        pageUrl: page.pageUrl,
        batchId: batch?.id ?? 0,
        lookup: normalizePage(page.pageUrl),
      })
      for (const item of page.content) {
        const oldItem = replace
            ? undefined
            : previous.content.find((c) => c.pageId === id && c.data.contentId === item.contentId),
          itemId = oldItem?.id ?? allocate(state)
        items.push({
          id: itemId,
          pageId: id,
          contentId: item.contentId,
          contentType: item.contentType,
          configurationRef: item.configurationRef,
          disclosureType: item.disclosureType,
          data: { ...item, shouldBeDisclosed: item.shouldBeDisclosed === true },
        })
        for (const value of aggregateIssues(item, snapshot)) {
          const old = oldIssues.get(issueKey(itemId, value))?.shift()
          const detectedAt =
            value.detectedAt === null ? now : new Date(value.detectedAt).toISOString()
          issues.push({
            id: old?.id ?? allocate(state),
            contentItemId: itemId,
            impact: value.impact,
            data: value,
            detectedAt: old?.detectedAt ?? detectedAt,
          })
        }
      }
    }
    await this.writeRefs<Configuration>(
      'configurations',
      snapshot.configurations,
      (c) => ({ placementRefs: c.placementRefs, templateRefs: templateRefs(c) }),
      state,
      session,
    )
    await this.writeRefs<Placement>(
      'placements',
      snapshot.placements,
      (p) => ({ fileName: p.renderScript.fileName }),
      state,
      session,
    )
    await this.writeRefs<TextTemplate>(
      'templates',
      snapshot.textTemplates,
      () => ({}),
      state,
      session,
    )
    await this.replaceRows('pages', pages, session)
    await this.replaceRows('content', items, session)
    await this.replaceRows('issues', issues, session)
    const fileNames = [
      ...new Set(Object.values(snapshot.placements).map((p) => p.renderScript.fileName)),
    ]
    for (const name of ['renderers', 'renderer_status'])
      await this.store.collection(name).deleteMany({ fileName: { $nin: fileNames } }, { session })
    return batch?.id ?? null
  }
}
