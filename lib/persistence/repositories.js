import { configuration, content, issue, placement, textTemplate } from '../core/decoders.js';
import { integer, record, string } from '../core/json.js';
import { DomainError } from '../core/errors.js';
import { normalizePage } from '../serving/pageContext.js';
import { aggregateIssues, templateRefs } from './issues.js';
import { allocate } from './database.js';
export class Repository {
    store;
    constructor(store) {
        this.store = store;
    }
    async rows(name, session) {
        return (await this.store.collection(name).find({}, { session }).toArray()).map((x) => record(x, name));
    }
    async refs(name, decode, session) {
        return Object.fromEntries((await this.rows(name, session)).map((row) => [
            string(row.ref, `${name} ref`),
            decode(row.data, name),
        ]));
    }
    async load(state, session) {
        const pageRows = (await this.rows('pages', session))
            .map((r) => ({
            id: integer(r.id, 'page ID'),
            pageUrl: string(r.pageUrl, 'page URL'),
            batchId: integer(r.batchId, 'batch ID'),
        }))
            .sort((a, b) => a.id - b.id);
        const items = (await this.rows('content', session))
            .map((r) => ({
            id: integer(r.id, 'content ID'),
            pageId: integer(r.pageId, 'page ID'),
            data: content(r.data, 'content'),
        }))
            .sort((a, b) => a.id - b.id);
        const batches = (await this.rows('batches', session))
            .map((r) => ({ id: integer(r.id, 'batch ID'), fetchedAt: string(r.fetchedAt, 'batch time') }))
            .sort((a, b) => b.id - a.id);
        const issuesByContent = new Map();
        for (const row of await this.rows('issues', session)) {
            const itemId = integer(row.contentItemId, 'issue content ID');
            const value = {
                ...issue(row.data, 'stored issue'),
                id: integer(row.id, 'issue ID'),
                detectedAt: string(row.detectedAt, 'issue detection time'),
            };
            const values = issuesByContent.get(itemId) ?? [];
            values.push(value);
            issuesByContent.set(itemId, values);
        }
        for (const values of issuesByContent.values())
            values.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
        const configurations = await this.refs('configurations', configuration, session), placements = await this.refs('placements', placement, session), textTemplates = await this.refs('templates', textTemplate, session);
        if (!state.channel && (pageRows.length || items.length))
            throw new DomainError('veratag_database_data', 500, 'Content exists without channel state.');
        const pages = pageRows.map((p) => ({
            pageUrl: p.pageUrl,
            content: items.filter((c) => c.pageId === p.id).map((c) => c.data),
        }));
        return {
            snapshot: state.channel
                ? { channelDetails: state.channel, configurations, placements, textTemplates, pages }
                : null,
            pages: pageRows,
            content: items,
            batch: batches[0] ?? null,
            issuesByContent,
        };
    }
    async replaceRows(name, rows, session) {
        const existing = await this.rows(name, session);
        const existingById = new Map(existing.map((row) => [integer(row.id, `${name} ID`), row]));
        await this.store
            .collection(name)
            .deleteMany({ id: { $nin: rows.map((r) => r.id) } }, { session });
        for (const row of rows) {
            const old = existingById.get(row.id);
            if (old) {
                const { _id, ...data } = old;
                if (JSON.stringify(data) === JSON.stringify(row))
                    continue;
            }
            await this.store.collection(name).replaceOne({ id: row.id }, row, { session, upsert: true });
        }
    }
    async writeRefs(name, values, derive, state, session) {
        const existing = await this.rows(name, session), ids = new Map(existing.map((row) => [string(row.ref, 'reference'), integer(row.id, 'ID')]));
        await this.replaceRows(name, Object.entries(values).map(([ref, data]) => ({
            id: ids.get(ref) ?? allocate(state),
            ref,
            data,
            ...derive(data),
        })), session);
    }
    async save(state, session, snapshot, previous, replace) {
        const batch = replace
            ? { id: allocate(state), fetchedAt: new Date().toISOString() }
            : previous.batch;
        if (replace && batch)
            await this.replaceRows('batches', [batch], session);
        const oldIssues = new Map();
        const issueKey = (contentItemId, value) => JSON.stringify([contentItemId, value.reason, value.impact, value.message, value.detectedAt]);
        if (!replace)
            for (const row of await this.rows('issues', session)) {
                const key = issueKey(integer(row.contentItemId, 'issue content ID'), issue(row.data, 'stored issue'));
                const values = oldIssues.get(key) ?? [];
                values.push({
                    id: integer(row.id, 'issue ID'),
                    detectedAt: string(row.detectedAt, 'issue detection time'),
                });
                oldIssues.set(key, values);
            }
        const now = new Date().toISOString();
        const pages = [], items = [], issues = [];
        for (const page of snapshot.pages) {
            const old = replace ? undefined : previous.pages.find((p) => p.pageUrl === page.pageUrl), id = old?.id ?? allocate(state);
            pages.push({
                id,
                pageUrl: page.pageUrl,
                batchId: batch?.id ?? 0,
                lookup: normalizePage(page.pageUrl),
            });
            for (const item of page.content) {
                const oldItem = replace
                    ? undefined
                    : previous.content.find((c) => c.pageId === id && c.data.contentId === item.contentId), itemId = oldItem?.id ?? allocate(state);
                items.push({
                    id: itemId,
                    pageId: id,
                    contentId: item.contentId,
                    contentType: item.contentType,
                    configurationRef: item.configurationRef,
                    disclosureType: item.disclosureType,
                    data: { ...item, shouldBeDisclosed: item.shouldBeDisclosed === true },
                });
                for (const value of aggregateIssues(item, snapshot)) {
                    const old = oldIssues.get(issueKey(itemId, value))?.shift();
                    const detectedAt = value.detectedAt === null ? now : new Date(value.detectedAt).toISOString();
                    issues.push({
                        id: old?.id ?? allocate(state),
                        contentItemId: itemId,
                        impact: value.impact,
                        data: value,
                        detectedAt: old?.detectedAt ?? detectedAt,
                    });
                }
            }
        }
        await this.writeRefs('configurations', snapshot.configurations, (c) => ({ placementRefs: c.placementRefs, templateRefs: templateRefs(c) }), state, session);
        await this.writeRefs('placements', snapshot.placements, (p) => ({ fileName: p.renderScript.fileName }), state, session);
        await this.writeRefs('templates', snapshot.textTemplates, () => ({}), state, session);
        await this.replaceRows('pages', pages, session);
        await this.replaceRows('content', items, session);
        await this.replaceRows('issues', issues, session);
        const fileNames = [
            ...new Set(Object.values(snapshot.placements).map((p) => p.renderScript.fileName)),
        ];
        for (const name of ['renderers', 'renderer_status'])
            await this.store.collection(name).deleteMany({ fileName: { $nin: fileNames } }, { session });
        return batch?.id ?? null;
    }
}
