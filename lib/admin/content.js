import { invalid } from '../core/errors.js';
import { record, string, list } from '../core/json.js';
function selection(query, field) {
    const bracketed = query[`${field}[]`], plain = query[field];
    if (bracketed !== undefined && plain !== undefined)
        invalid(`Duplicate ${field} filter.`);
    const value = bracketed ?? plain;
    if (value === undefined)
        return [];
    const items = typeof value === 'string' ? [value] : list(string)(value, field);
    return items.filter((item) => item.trim() !== '');
}
function number(value, field, initial, max) {
    if (value === undefined)
        return initial;
    const text = string(value, field);
    if (!/^-?\d+$/.test(text))
        invalid(`${field} must be an integer.`);
    const n = Number(text);
    if (!Number.isSafeInteger(n))
        invalid(`${field} must be a safe integer.`);
    return n < 1 ? initial : Math.min(max, n);
}
export function paging(value, initial, max) {
    const r = record(value, 'query');
    return {
        pageNumber: number(r.pageNumber, 'pageNumber', 1, Number.MAX_SAFE_INTEGER),
        pageSize: number(r.pageSize, 'pageSize', initial, max),
    };
}
function disclosed(value) {
    if (value === undefined || value === null || value === '')
        return null;
    if (value === true || value === false)
        return value;
    const text = string(value, 'isDisclosed').toLowerCase();
    if (text === 'true' || text === '1')
        return true;
    if (text === 'false' || text === '0')
        return false;
    return invalid('Invalid isDisclosed.');
}
function query(value) {
    const r = record(value, 'query'), sort = r.sortBy === undefined ? 'ADDED_ORDER' : string(r.sortBy, 'sortBy'), direction = r.sortDir === undefined ? 'desc' : string(r.sortDir, 'sortDir');
    return {
        ...paging(r, 15, 100),
        searchText: r.searchText === undefined ? '' : string(r.searchText, 'searchText').trim().toLowerCase(),
        types: selection(r, 'contentType'),
        disclosureTypes: selection(r, 'disclosureType'),
        urls: selection(r, 'pageUrl'),
        impacts: selection(r, 'issueImpact'),
        isDisclosed: disclosed(r.isDisclosed),
        sort: ['ADDED_ORDER', 'CONTENT_TYPE', 'DISCLOSURE_TYPE', 'PAGE_URL'].includes(sort)
            ? sort
            : 'ADDED_ORDER',
        direction: direction.toLowerCase() === 'asc' ? 'asc' : 'desc',
    };
}
export async function contentOverview(store, repository, queryValue) {
    const q = query(queryValue);
    return store.read(async (state, session) => {
        const data = await repository.load(state, session), snapshot = data.snapshot;
        const pages = new Map(data.pages.map((page) => [page.id, page.pageUrl]));
        const rows = snapshot
            ? data.content.map((row) => {
                const pageUrl = pages.get(row.pageId);
                if (pageUrl === undefined)
                    invalid('Stored content has no page.');
                const c = row.data, configuration = c.configurationRef && Object.hasOwn(snapshot.configurations, c.configurationRef)
                    ? snapshot.configurations[c.configurationRef]
                    : undefined;
                return {
                    orderId: row.id,
                    disclosedFlag: c.shouldBeDisclosed === true,
                    id: c.contentId,
                    pageUrl,
                    contentType: c.contentType,
                    contentHtmlTag: c.contentHtmlTag,
                    contentDisplay: c.contentDisplay,
                    disclosureType: c.disclosureType,
                    configurationRef: c.configurationRef,
                    configurationName: configuration?.name ?? null,
                    isDisclosed: c.configurationRef === null ? null : c.shouldBeDisclosed === true,
                    issues: data.issuesByContent.get(row.id) ?? [],
                };
            })
            : [];
        const filtered = rows.filter((row) => {
            const display = row.contentDisplay;
            const text = typeof display === 'object' && display !== null && !Array.isArray(display)
                ? [display.text, display.caption]
                : [];
            const searchable = [row.id, ...text].filter((v) => typeof v === 'string');
            return ((!q.searchText || searchable.some((v) => v.toLowerCase().includes(q.searchText))) &&
                (!q.types.length || q.types.includes(row.contentType)) &&
                (!q.disclosureTypes.length || q.disclosureTypes.includes(row.disclosureType ?? '')) &&
                (!q.urls.length || q.urls.includes(row.pageUrl)) &&
                (q.isDisclosed === null || q.isDisclosed === row.disclosedFlag) &&
                (!q.impacts.length ||
                    row.issues.some((i) => q.impacts.includes(i.impact)) ||
                    (row.issues.length === 0 && q.impacts.includes('none'))));
        });
        const compare = (a, b) => {
            switch (q.sort) {
                case 'CONTENT_TYPE':
                    return a.contentType.localeCompare(b.contentType);
                case 'DISCLOSURE_TYPE':
                    return (a.disclosureType ?? '').localeCompare(b.disclosureType ?? '');
                case 'PAGE_URL':
                    return a.pageUrl.localeCompare(b.pageUrl);
                default:
                    return a.orderId - b.orderId;
            }
        };
        filtered.sort((a, b) => (q.direction === 'asc' ? 1 : -1) * compare(a, b) || a.orderId - b.orderId);
        const totalElements = filtered.length, totalPages = Math.ceil(totalElements / q.pageSize);
        const content = filtered
            .slice((q.pageNumber - 1) * q.pageSize, q.pageNumber * q.pageSize)
            .map(({ orderId, disclosedFlag, ...row }) => row);
        return {
            content,
            totalPages,
            totalElements,
            pageNumber: q.pageNumber - 1,
            pageSize: q.pageSize,
            first: q.pageNumber === 1,
            last: q.pageNumber >= totalPages,
            numberOfElements: content.length,
            empty: content.length === 0,
        };
    });
}
export async function pageUrls(store, repository) {
    return store.read(async (state, session) => {
        const data = await repository.load(state, session);
        const counts = new Map();
        for (const row of data.content)
            counts.set(row.pageId, (counts.get(row.pageId) ?? 0) + 1);
        return {
            pageUrls: data.pages
                .flatMap((page) => {
                const contentCount = counts.get(page.id);
                return contentCount === undefined ? [] : [{ pageUrl: page.pageUrl, contentCount }];
            })
                .sort((a, b) => a.pageUrl.localeCompare(b.pageUrl)),
        };
    });
}
