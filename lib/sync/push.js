import { randomBytes } from 'node:crypto';
import { DomainError, invalid } from '../core/errors.js';
import { configuration, content, language, languageMode, placement, pushStatus, textTemplate, } from '../core/decoders.js';
import { boolean, dictionary, integer, record, string, nullable, safeKey, } from '../core/json.js';
import { emptyPush, } from '../core/models.js';
import { allocate } from '../persistence/database.js';
import { validBearer } from '../persistence/settings.js';
import { collectDetached } from '../persistence/garbageCollector.js';
import { resetLocal } from './reset.js';
function envelope(value) {
    if (typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('instruction' in value) ||
        typeof value.instruction !== 'string' ||
        !('data' in value) ||
        typeof value.data !== 'object' ||
        value.data === null ||
        Array.isArray(value.data))
        throw new DomainError('veratag_push_api_invalid_payload', 400, 'Push payload must contain string instruction and object data.');
    const instruction = value.instruction.trim();
    if (!instruction)
        throw new DomainError('veratag_push_api_invalid_instruction', 400, 'Push instruction is required.');
    const data = record(value.data, 'push data');
    let ref = null;
    for (const key of [
        'configurationRef',
        'placementRef',
        'textTemplateRef',
        'contentId',
        'channelPublicId',
    ]) {
        const item = data[key];
        if (typeof item === 'string' && item.trim()) {
            ref = item.trim();
            break;
        }
    }
    if (ref === null &&
        instruction === 'WEB_CONTENT_UPSERT' &&
        typeof data.content === 'object' &&
        data.content !== null &&
        'contentId' in data.content &&
        typeof data.content.contentId === 'string')
        ref = data.content.contentId.trim() || null;
    return { instruction, data, ref };
}
function required(data, key) {
    const value = data[key];
    if (typeof value !== 'string' || !value.trim())
        invalid(`Missing required ${key}.`);
    return safeKey(value.trim());
}
function requiredObject(data, key, instruction) {
    const value = data[key];
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        invalid(`${instruction} requires ${key}.`);
    return value;
}
function bundles(data) {
    return {
        configurations: data.configurations === undefined
            ? {}
            : dictionary(configuration)(data.configurations, 'configurations'),
        placements: data.placements === undefined ? {} : dictionary(placement)(data.placements, 'placements'),
        textTemplates: data.textTemplates === undefined
            ? {}
            : dictionary(textTemplate)(data.textTemplates, 'textTemplates'),
    };
}
function apply(snapshot, env) {
    const { instruction, data } = env;
    let configs = { ...snapshot.configurations }, placements = { ...snapshot.placements }, templates = { ...snapshot.textTemplates }, pages = [...snapshot.pages];
    if (instruction === 'WEB_CONTENT_UPSERT' || instruction === 'WEB_CONFIGURATION_UPSERT') {
        const bundle = bundles(data);
        configs = { ...configs, ...bundle.configurations };
        placements = { ...placements, ...bundle.placements };
        templates = { ...templates, ...bundle.textTemplates };
    }
    switch (instruction) {
        case 'WEB_CONTENT_UPSERT': {
            const url = required(data, 'pageUrl'), raw = record(requiredObject(data, 'content', instruction), 'content');
            if (typeof raw.contentId !== 'string' || !raw.contentId.trim())
                invalid('WEB_CONTENT_UPSERT contentId is required.');
            const item = content(raw, 'content'), existing = pages.find((p) => p.pageUrl === url);
            const items = existing ? [...existing.content] : [];
            const index = items.findIndex((c) => c.contentId === item.contentId);
            if (index === -1)
                items.push(item);
            else
                items[index] = item;
            pages = existing
                ? pages.map((p) => (p.pageUrl === url ? { pageUrl: url, content: items } : p))
                : [...pages, { pageUrl: url, content: items }];
            break;
        }
        case 'WEB_CONTENT_DELETE': {
            const url = required(data, 'pageUrl'), id = required(data, 'contentId');
            pages = pages.map((p) => p.pageUrl === url
                ? { pageUrl: url, content: p.content.filter((c) => c.contentId !== id) }
                : p);
            break;
        }
        case 'WEB_CONFIGURATION_UPSERT':
            configs[required(data, 'configurationRef')] = configuration(requiredObject(data, 'configuration', instruction), 'configuration');
            break;
        case 'WEB_CONFIGURATION_DELETE':
            delete configs[required(data, 'configurationRef')];
            break;
        case 'WEB_PLACEMENT_UPSERT':
            placements[required(data, 'placementRef')] = placement(requiredObject(data, 'placement', instruction), 'placement');
            break;
        case 'WEB_PLACEMENT_DELETE':
            delete placements[required(data, 'placementRef')];
            break;
        case 'WEB_TEXT_TEMPLATE_UPSERT':
            templates[required(data, 'textTemplateRef')] = textTemplate(requiredObject(data, 'textTemplate', instruction), 'text template');
            break;
        case 'WEB_TEXT_TEMPLATE_DELETE':
            delete templates[required(data, 'textTemplateRef')];
            break;
        default:
            invalid(`Unsupported push instruction: ${instruction}.`);
    }
    return collectDetached(snapshot, {
        ...snapshot,
        configurations: configs,
        placements,
        textTemplates: templates,
        pages,
    });
}
function updateChannel(state, data) {
    if (!state.channel)
        invalid('Channel state is not available.');
    const displayName = data.displayName === undefined ? '' : string(data.displayName, 'displayName').trim();
    let mode = state.channel.visitorPreferredDisclosureLanguageMode, fallback = state.channel.visitorFallbackDisclosureLanguageBcp47;
    const requestedMode = data.visitorPreferredDisclosureLanguageMode === undefined
        ? ''
        : string(data.visitorPreferredDisclosureLanguageMode, 'language mode').trim();
    const requestedFallback = data.visitorFallbackDisclosureLanguageBcp47 === undefined
        ? ''
        : string(data.visitorFallbackDisclosureLanguageBcp47, 'fallback language').trim();
    if (requestedMode && requestedFallback) {
        mode = languageMode(requestedMode, 'language mode');
        fallback = language(requestedFallback, 'fallback language');
    }
    state.channel = {
        ...state.channel,
        displayName,
        visitorPreferredDisclosureLanguageMode: mode,
        visitorFallbackDisclosureLanguageBcp47: fallback,
    };
}
export class PushService {
    store;
    repository;
    backend;
    cipher;
    renderers;
    origin;
    constructor(store, repository, backend, cipher, renderers, origin) {
        this.store = store;
        this.repository = repository;
        this.backend = backend;
        this.cipher = cipher;
        this.renderers = renderers;
        this.origin = origin;
    }
    receivingUrl() {
        return `${this.origin()}/veratag/v1/push-api/receive`;
    }
    async configure(owner, action, enabled) {
        const state = await this.store.state(), apiKey = this.cipher.decrypt('apiKey', state.apiKey);
        let secret = null;
        let method, endpoint = 'push-api', body;
        if (action === 'configure') {
            secret = randomBytes(32).toString('base64url');
            method = 'PUT';
            body = { endpointUrl: this.receivingUrl(), secret };
        }
        else if (action === 'enable') {
            if (enabled === undefined)
                invalid('Enabled flag required.');
            method = 'PATCH';
            endpoint = 'push-api/enabled';
            body = { enabled };
        }
        else
            method = 'DELETE';
        const options = {
            method,
            endpoint,
            apiKey,
            ...(body === undefined ? {} : { body }),
        };
        const response = await this.backend.request(options);
        const status = action === 'remove'
            ? this.backend.pushRemoval(response, [apiKey])
            : pushStatus(this.backend.json(response, [apiKey, secret ?? '']), 'push status');
        if (action === 'configure' && (!status.configured || !status.hasCredential))
            throw new DomainError('veratag_push_configure_unconfirmed', 502, 'Backend did not confirm the new push credential.', 'remote-backend-response');
        await this.store.mutate(owner, async (current) => {
            current.pushStatus = status;
            if (action === 'configure' && secret !== null && status.configured && status.hasCredential)
                current.pushSecret = this.cipher.encrypt('pushSecret', secret);
            if (action === 'remove') {
                current.pushSecret = null;
                current.pushEnabled = false;
            }
            else
                current.pushEnabled = current.pushSecret !== null && status.configured && status.enabled;
        });
        return { ...status, receivingUrl: this.receivingUrl() };
    }
    async status() {
        const state = await this.store.state();
        const apiKey = this.cipher.decrypt('apiKey', state.apiKey);
        if (!apiKey)
            return { ...emptyPush, receivingUrl: this.receivingUrl() };
        const options = {
            method: 'GET',
            endpoint: 'push-api',
            apiKey,
        };
        return {
            ...pushStatus(this.backend.json(await this.backend.request(options), [apiKey]), 'push status'),
            receivingUrl: this.receivingUrl(),
        };
    }
    auth(state, header) {
        if (!state.pushEnabled)
            throw new DomainError('veratag_push_api_disabled', 403, 'Push API receiving is disabled.');
        if (!validBearer(header, this.cipher.decrypt('pushSecret', state.pushSecret)))
            throw new DomainError('veratag_push_api_unauthorized', 401, 'Invalid push API credential.');
    }
    async history(state, session, env, ok, message) {
        const id = allocate(state), receivedAt = new Date().toISOString();
        await this.store.collection('push_log').replaceOne({ id }, {
            id,
            receivedAt,
            instruction: env.instruction,
            ref: env.ref,
            appliedSuccessfully: ok,
            errorMessage: message,
        }, { session, upsert: true });
        state.lastReceivedAt = receivedAt;
    }
    async receive(header, body) {
        this.auth(await this.store.state(), header);
        const env = envelope(body);
        return this.store.exclusive(async (owner) => {
            this.auth(await this.store.state(), header);
            try {
                await this.store.mutate(owner, async (state, session) => {
                    if (env.instruction === 'CHANNEL_DELETE')
                        await resetLocal(this.store, state, session);
                    else if (env.instruction === 'CHANNEL_UPSERT')
                        updateChannel(state, env.data);
                    else {
                        const previous = await this.repository.load(state, session);
                        if (!previous.snapshot)
                            invalid('Channel state is not available.');
                        const changed = apply(previous.snapshot, env);
                        await this.repository.save(state, session, changed, previous, false);
                    }
                    await this.history(state, session, env, true, null);
                });
            }
            catch (error) {
                const status = error instanceof DomainError && error.status === 400 ? 400 : 500, message = error instanceof DomainError && status === 400
                    ? error.message
                    : 'Push could not be applied.';
                await this.store.mutate(owner, async (state, session) => this.history(state, session, env, false, message));
                return { status, body: { ok: false, instruction: env.instruction, ref: env.ref, message } };
            }
            if (env.instruction !== 'CHANNEL_DELETE')
                await this.renderers.reconcile(owner);
            return { status: 200, body: { ok: true, instruction: env.instruction, ref: env.ref } };
        });
    }
    async recent(pageNumber, pageSize) {
        return this.store.read(async (_state, session) => {
            const rows = (await this.repository.rows('push_log', session))
                .map((r) => ({
                id: integer(r.id, 'ID'),
                receivedAt: string(r.receivedAt, 'received at'),
                instruction: string(r.instruction, 'instruction'),
                ref: nullable(string)(r.ref, 'ref'),
                appliedSuccessfully: boolean(r.appliedSuccessfully, 'success'),
                errorMessage: nullable(string)(r.errorMessage, 'error'),
            }))
                .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.id - a.id);
            const totalElements = rows.length, totalPages = Math.ceil(totalElements / pageSize), content = rows.slice((pageNumber - 1) * pageSize, pageNumber * pageSize);
            return {
                content,
                totalPages,
                totalElements,
                pageNumber: pageNumber - 1,
                pageSize,
                first: pageNumber === 1,
                last: pageNumber >= totalPages,
                numberOfElements: content.length,
                empty: content.length === 0,
            };
        });
    }
}
