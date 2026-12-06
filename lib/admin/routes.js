import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { buildConfig } from '../config/generatedBuildConfig.js';
import { DomainError } from '../core/errors.js';
import { boolean, record, string } from '../core/json.js';
import { BackendClient } from '../backend/client.js';
import { Store, emptyAttempt } from '../persistence/database.js';
import { CredentialCipher } from '../persistence/settings.js';
import { Repository } from '../persistence/repositories.js';
import { PullService } from '../sync/pull.js';
import { PushService } from '../sync/push.js';
import { RendererCache } from '../serving/rendererCache.js';
import { runDue } from '../sync/scheduler.js';
import { unregister } from '../sync/reset.js';
import { pageContext, publicOrigin } from '../serving/pageContext.js';
import { resolvePage } from '../serving/resolve.js';
import { disclosureData } from '../serving/html.js';
import { safeRendererName } from '../core/decoders.js';
import { administrator, pushReceivePath, authorize, header, } from './permission.js';
import { hostSetup } from './setup.js';
import { Verification } from './verification.js';
import { updateLanguage } from './language.js';
import { contentOverview, pageUrls, paging } from './content.js';
import { shell } from './shell.js';
const mime = {
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
};
const prefix = '/veratag/admin/api/';
const memo = new WeakMap();
export class Integration {
    root;
    store;
    repository;
    backend;
    cipher;
    pull;
    push;
    renderers;
    verification;
    origin = () => publicOrigin(process.env.APOS_BASE_URL);
    constructor(db, client, root) {
        this.root = root;
        this.store = new Store(db, client);
        this.repository = new Repository(this.store);
        this.cipher = new CredentialCipher(db.databaseName, process.env.VERATAG_ENCRYPTION_KEY);
        this.backend = new BackendClient();
        this.renderers = new RendererCache(this.store, this.repository, this.backend, this.cipher);
        this.pull = new PullService(this.store, this.repository, this.backend, this.cipher, this.renderers);
        this.push = new PushService(this.store, this.repository, this.backend, this.cipher, this.renderers, this.origin);
        this.verification = new Verification(this.store, this.origin);
    }
    async migrate() {
        await this.store.ensureSchema();
    }
    async syncDue(heartbeat) {
        return runDue(this.store, this.pull, this.renderers, heartbeat);
    }
    dashboard(path) {
        if (!path)
            return '';
        const base = new URL(buildConfig.dashboardBaseUrl), target = new URL(path.replace(/^\/+/, ''), base);
        if (target.origin !== base.origin || !target.pathname.startsWith(base.pathname))
            throw new DomainError('veratag_dashboard_path', 502, 'Invalid channel dashboard path.');
        return target.href;
    }
    async compatibility(apiKey, state) {
        if (!apiKey)
            return { status: 'ok', message: null };
        try {
            const response = await this.backend.request({ method: 'GET', endpoint: 'push-api', apiKey });
            const data = JSON.parse(response.bytes.toString('utf8'));
            if (typeof data === 'object' && data !== null && 'status' in data) {
                const message = 'message' in data && typeof data.message === 'string' ? data.message : null;
                if (data.status === 'CMS_PLUGIN_UPDATE_REQUIRED')
                    return {
                        status: 'update_required',
                        message: message?.trim()
                            ? message.replaceAll(apiKey, '[redacted]')
                            : 'This module version is no longer supported. Please update.',
                    };
                if (data.status === 'CMS_PLUGIN_DISABLED')
                    return {
                        status: 'disabled',
                        message: message?.trim()
                            ? message.replaceAll(apiKey, '[redacted]')
                            : 'This integration is currently disabled on the vera[tag] platform.',
                    };
            }
        }
        catch (error) {
            if (!(error instanceof DomainError) && !(error instanceof SyntaxError))
                throw error;
        }
        return { status: 'ok', message: null };
    }
    async settings() {
        const state = await this.store.state(), apiKey = this.cipher.decrypt('apiKey', state.apiKey), channel = state.channel;
        return {
            apiKey,
            channelDashboardUrl: this.dashboard(channel?.paths.channelDashboardPath),
            channelDisplayName: channel?.displayName ?? '',
            channelVisitorDisclosureLanguageSettings: {
                preferredMode: channel?.visitorPreferredDisclosureLanguageMode ?? '',
                fallbackLanguageBcp47: channel?.visitorFallbackDisclosureLanguageBcp47 ?? '',
                hasBeenSynced: channel !== null,
            },
            compatibility: await this.compatibility(apiKey, state),
            hasConnectedSuccessfullyAtLeastOnce: state.connected,
            hostSetup: await hostSetup(this.store, this.cipher, false),
            lastPullSynchronizationStatus: state.attempt,
            veratagDashboardBaseUrl: buildConfig.dashboardBaseUrl,
        };
    }
    async changeSettings(body) {
        const r = record(body, 'settings'), key = r.apiKey === undefined ? undefined : string(r.apiKey, 'apiKey').trim();
        await this.store.exclusive(async (owner) => {
            if (key !== undefined &&
                key !== this.cipher.decrypt('apiKey', (await this.store.state()).apiKey)) {
                await this.store.mutate(owner, async (state) => {
                    state.apiKey = this.cipher.encrypt('apiKey', key);
                    state.attempt = emptyAttempt;
                });
                await this.pull.run(owner);
            }
        });
        return this.settings();
    }
    async raw() {
        return this.store.read(async (state, session) => {
            const local = await this.repository.load(state, session), result = local.snapshot;
            if (result)
                return {
                    channelDetails: {
                        displayName: result.channelDetails.displayName ?? '',
                        paths: result.channelDetails.paths,
                        pushApiStatus: null,
                    },
                    configurations: result.configurations,
                    placements: result.placements,
                    textTemplates: result.textTemplates,
                    pages: local.pages.map((page) => ({
                        pageUrl: page.pageUrl,
                        content: local.content
                            .filter((row) => row.pageId === page.id)
                            .map((row) => ({
                            ...row.data,
                            shouldBeDisclosed: row.data.configurationRef === null ? null : row.data.shouldBeDisclosed === true,
                            issues: local.issuesByContent.get(row.id) ?? [],
                        })),
                    })),
                };
            return {
                channelDetails: {
                    displayName: '',
                    paths: {
                        channelDashboardPath: '',
                        channelDisclosureConfigurationsPath: '',
                        channelDisclosureTextTemplatesPath: '',
                        channelDisclosurePlacementsPath: '',
                        channelContentManagementPath: '',
                        channelSettingsPath: '',
                    },
                    pushApiStatus: null,
                },
                configurations: {},
                placements: {},
                textTemplates: {},
                pages: [],
            };
        });
    }
    wrap(handler, admin) {
        return async (req, res) => {
            res.set('Cache-Control', 'no-store');
            res.set('X-Content-Type-Options', 'nosniff');
            try {
                if (admin)
                    authorize(req);
                return await handler(req, res);
            }
            catch (error) {
                const e = error instanceof DomainError
                    ? error
                    : new DomainError('veratag_internal', 500, 'The module could not complete the operation.');
                return res.status(e.status).json(e.response());
            }
        };
    }
    api(handler) {
        return this.wrap(async (req, res) => res.json(await handler(req)), true);
    }
    async asset(req, res, group, nested) {
        administrator(req);
        const params = record(req.params, 'asset path'), name = string(params.file, 'file');
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name.includes('..'))
            throw new DomainError('veratag_asset', 404, 'Asset not found.');
        const directory = resolve(this.root, 'assets', group, ...(nested ? [nested] : [])), files = await readdir(directory, { withFileTypes: true });
        if (!files.some((f) => f.name === name && f.isFile() && !f.isSymbolicLink()))
            throw new DomainError('veratag_asset', 404, 'Asset not found.');
        const contentType = mime[extname(name)];
        if (!contentType)
            throw new DomainError('veratag_asset', 404, 'Asset not found.');
        return res.set('Content-Type', contentType).send(await readFile(resolve(directory, name)));
    }
    routes() {
        const get = {
            '/veratag/admin': this.wrap(async (req, res) => {
                const state = await this.store.state();
                return res
                    .set('Content-Type', 'text/html; charset=utf-8')
                    .send(shell(req, this.dashboard(state.channel?.paths.channelDashboardPath)));
            }, true),
            [`${prefix}settings`]: this.api(() => this.settings()),
            [`${prefix}verification-file`]: this.api(() => this.verification.status()),
            [`${prefix}pull-synchronization/status`]: this.api(async () => {
                await this.syncDue(false);
                return this.pull.status();
            }),
            [`${prefix}raw-disclosures`]: this.api(() => this.raw()),
            [`${prefix}content-overview`]: this.api((req) => contentOverview(this.store, this.repository, req.query ?? {})),
            [`${prefix}content-overview/page-urls`]: this.api(() => pageUrls(this.store, this.repository)),
            [`${prefix}render-script-sync/status`]: this.api(() => this.renderers.status()),
            [`${prefix}push-api`]: this.api(() => this.push.status()),
            [`${prefix}push-api/recent`]: this.api((req) => {
                const p = paging(req.query ?? {}, 5, 200);
                return this.push.recent(p.pageNumber, p.pageSize);
            }),
            '/.well-known/veratag-verify-:token.txt': this.wrap(async (req, res) => {
                const token = string(record(req.params, 'path').token, 'token'), value = await this.verification.bytes(token);
                if (value === null)
                    return res.status(404).send('Not found');
                return res.set('Content-Type', 'text/plain; charset=utf-8').send(value);
            }, false),
            '/veratag/render-scripts/:file': this.wrap(async (req, res) => {
                const name = safeRendererName(record(req.params, 'path').file, 'filename'), q = record(req.query, 'renderer query'), bytes = await this.renderers.bytes(name, string(q.version, 'version'), string(q.sha256, 'sha256'));
                if (bytes === null)
                    return res.status(404).send('Not found');
                return res
                    .set('Content-Type', 'application/javascript')
                    .set('Cache-Control', 'public, max-age=31536000, immutable')
                    .send(bytes);
            }, false),
        };
        for (const group of ['admin', 'poppins', 'flags'])
            get[`/veratag/assets/${group}/:file`] = this.wrap((req, res) => this.asset(req, res, group), false);
        get['/veratag/assets/icons/l/:file'] = this.wrap((req, res) => this.asset(req, res, 'icons', 'l'), false);
        get['/veratag/assets/logos/veratag/:file'] = this.wrap((req, res) => this.asset(req, res, 'logos', 'veratag'), false);
        return {
            get,
            post: {
                [`${prefix}settings`]: this.api((req) => this.changeSettings(req.body)),
                [`${prefix}host-setup`]: this.api(() => hostSetup(this.store, this.cipher, true)),
                [`${prefix}verification-file`]: this.api((req) => this.store.exclusive((owner) => this.verification.change(owner, 'POST', req.body))),
                [`${prefix}pull-synchronization/run`]: this.wrap(async (_req, res) => {
                    const result = await this.store.exclusive((owner) => this.pull.run(owner));
                    return res.status(result.ok ? 200 : 500).json(result);
                }, true),
                [`${prefix}render-script-sync/pull`]: this.api(async () => {
                    await this.store.exclusive((owner) => this.renderers.reconcile(owner));
                    return this.renderers.status();
                }),
                [`${prefix}unregister-from-channel`]: this.api(() => this.store.exclusive((owner) => unregister(this.store, this.backend, this.cipher, owner))),
                [pushReceivePath]: this.wrap(async (req, res) => {
                    const result = await this.push.receive(req.pushAuthorization, req.body);
                    return res.status(result.status).json(result.body);
                }, false),
            },
            put: {
                [`${prefix}push-api`]: this.api(() => this.store.exclusive((owner) => this.push.configure(owner, 'configure'))),
                [`${prefix}visitor-disclosure-language-settings`]: this.api((req) => this.store.exclusive((owner) => updateLanguage(this.store, this.backend, this.cipher, owner, req.body))),
            },
            patch: {
                [`${prefix}push-api/enabled`]: this.api((req) => this.store.exclusive((owner) => this.push.configure(owner, 'enable', boolean(record(req.body, 'push enabled').enabled, 'enabled')))),
            },
            delete: {
                [`${prefix}verification-file`]: this.api(() => this.store.exclusive((owner) => this.verification.change(owner, 'DELETE', null))),
                [`${prefix}push-api`]: this.api(() => this.store.exclusive((owner) => this.push.configure(owner, 'remove'))),
            },
        };
    }
    frontend(req) {
        let value = memo.get(req);
        if (!value) {
            value = this.computeFrontend(req);
            memo.set(req, value);
        }
        return value;
    }
    async computeFrontend(req) {
        if (req.method !== 'GET' ||
            req.originalUrl.startsWith('/veratag/') ||
            req.originalUrl.startsWith('/api/') ||
            req.originalUrl.includes('aposRefresh=1'))
            return { data: '', scripts: [] };
        if (typeof req.data !== 'object' ||
            req.data === null ||
            !('page' in req.data) ||
            !req.data.page)
            return { data: '', scripts: [] };
        req.res?.set('Vary', 'Accept-Language').set('Cache-Control', 'private, no-store');
        return this.store.read(async (state, session) => {
            if (!state.channel)
                return { data: '', scripts: [] };
            const snapshot = (await this.repository.load(state, session)).snapshot;
            if (!snapshot)
                return { data: '', scripts: [] };
            if (typeof req.locale !== 'string')
                throw new DomainError('veratag_locale', 500, 'Active locale is unavailable.');
            const resolved = resolvePage(snapshot, pageContext(this.origin(), req.originalUrl), state.channel.visitorPreferredDisclosureLanguageMode, state.channel.visitorFallbackDisclosureLanguageBcp47, req.locale, header(req, 'accept-language') ?? '');
            return {
                data: disclosureData(resolved.payload),
                scripts: await this.renderers.urls(resolved.renderers, session, snapshot),
            };
        });
    }
}
