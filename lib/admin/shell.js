import { DomainError } from '../core/errors.js';
import { encodeForHtml, record } from '../core/json.js';
import { administrator, nativeCsrfHeaderValue } from './permission.js';
const screens = [
    ['general', 'General'],
    ['disclosures', 'Content'],
    ['synchronization', 'Synchronization'],
    ['settings', 'Settings'],
];
function escapeHtml(value) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}
export function shell(req, channelDashboardUrl) {
    const user = administrator(req), q = record(req.query ?? {}, 'screen query'), requested = q.screen === undefined ? 'general' : q.screen === 'content' ? 'disclosures' : q.screen;
    if (typeof requested !== 'string' || !screens.some(([key]) => key === requested))
        throw new DomainError('veratag_screen', 400, 'Unknown admin screen.');
    if (typeof req.locale !== 'string' || !req.locale)
        throw new DomainError('veratag_locale', 500, 'Native admin locale is unavailable.');
    const assets = '/veratag/assets/', icons = `${assets}icons/`, bootstrap = encodeForHtml({
        channelDashboardUrl,
        currentUserDisplayName: user.name,
        currentPage: requested,
        formIcons: {
            selectChevron: `${icons}l/chevron-down.svg`,
            server: `${icons}l/server.svg`,
            userRound: `${icons}l/user-round.svg`,
        },
        iconsBaseUrl: icons,
        restApiBaseUrl: '/veratag/admin/api/',
        settingsPageUrl: '/veratag/admin?screen=settings',
        statusIcons: { failure: `${icons}l/circle-x.svg`, success: `${icons}l/circle-check-big.svg` },
        wordmarkUrl: `${assets}logos/veratag/vera-tag-wordmark.svg`,
        cmsDisplayName: 'ApostropheCMS',
        kind: 'module',
        kindTitle: 'Module',
        assetBaseUrl: assets,
        userLanguage: req.locale,
        authHeaderName: 'X-XSRF-TOKEN',
        authHeaderValue: nativeCsrfHeaderValue,
    });
    const nav = screens
        .map(([key, label]) => `<a href="/veratag/admin?screen=${escapeHtml(key ?? '')}"${requested === key ? ' aria-current="page"' : ''}>${escapeHtml(label ?? '')}</a>`)
        .join(' ');
    return `<!doctype html><html lang="${escapeHtml(req.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>vera[tag] ApostropheCMS | Kladero</title><link rel="stylesheet" href="${assets}admin/veratag-admin-ui.css"></head><body><nav aria-label="vera[tag] navigation">${nav} <a href="/">Return to site</a></nav><div id="veratag-admin-root"></div><script>window.veratagAdminConfig=${bootstrap};</script><script type="module" src="${assets}admin/veratag-admin-ui.js"></script></body></html>`;
}
