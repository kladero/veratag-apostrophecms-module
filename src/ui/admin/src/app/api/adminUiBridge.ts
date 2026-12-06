import { loadVeratagAdminConfig } from '../config/loadVeratagAdminConfig'
import {
  AdminDecodeError,
  decodeObject,
  decodeText,
  decodeBoolean,
  decodeNumber,
  decodeNullable,
  decodeList,
  decodeMap,
  decodeChoice,
  decodeJson,
  type Decoder,
} from './decodeValues'

/** Mirrors the backend's ChannelVisitorDisclosureLanguageModeKey unique_name values exactly. */
export type ChannelVisitorDisclosureLanguageMode = 'visitor_preferred' | 'server_preferred'

/** Mirrors the backend's LanguageKey enum's bcp47 values exactly. */
export type SupportedDisclosureLanguage =
  | 'bg'
  | 'hr'
  | 'cs'
  | 'da'
  | 'nl'
  | 'en'
  | 'et'
  | 'fi'
  | 'fr'
  | 'de'
  | 'el'
  | 'hu'
  | 'ga'
  | 'it'
  | 'lv'
  | 'lt'
  | 'mt'
  | 'pl'
  | 'pt'
  | 'ro'
  | 'sk'
  | 'sl'
  | 'es'
  | 'sv'

export const SUPPORTED_DISCLOSURE_LANGUAGES: readonly SupportedDisclosureLanguage[] = [
  'bg',
  'hr',
  'cs',
  'da',
  'nl',
  'en',
  'et',
  'fi',
  'fr',
  'de',
  'el',
  'hu',
  'ga',
  'it',
  'lv',
  'lt',
  'mt',
  'pl',
  'pt',
  'ro',
  'sk',
  'sl',
  'es',
  'sv',
]

/**
 * The backend-ground-truth visitor disclosure language settings for this
 * channel, synced via /pull-synchronization. `hasBeenSynced` is false only before
 * the very first successful sync has ever populated these — the admin UI
 * must not show the editable section until this is true, since there is no
 * meaningful local default to show or edit before then.
 */
export type ChannelVisitorDisclosureLanguageSettings = {
  preferredMode: ChannelVisitorDisclosureLanguageMode | ''
  fallbackLanguageBcp47: SupportedDisclosureLanguage | ''
  hasBeenSynced: boolean
}

type SettingsResponse = {
  apiKey: string
  channelDashboardUrl: string
  channelDisplayName: string
  channelVisitorDisclosureLanguageSettings: ChannelVisitorDisclosureLanguageSettings
  compatibility: CompatibilityStatus
  hasConnectedSuccessfullyAtLeastOnce: boolean
  /** Setup checklist from hosts that need one-time setup; absent on hosts that do not. */
  hostSetup?: HostSetupStatus
  lastPullSynchronizationStatus: PullSynchronizationAttemptStatus
  veratagDashboardBaseUrl: string
}

/** Whether this plugin's own release is still accepted by the backend — see CompatibilityCheckApiService. */
export type CompatibilityStatus = {
  status: 'ok' | 'update_required' | 'disabled'
  message: string | null
}


type VerificationFileState = { exists: boolean; token: string; url: string }

export type HostSetupCheck = {
  id: string
  label: string
  state: 'ok' | 'warning' | 'action_required'
  detail: string
}

/** Host-provided setup checklist. The host words every string; the UI only renders them. */
export type HostSetupStatus = {
  title: string
  checks: HostSetupCheck[]
  actionLabel: string
  actionRequired: boolean
}

type PullSynchronizationAttemptStatus = {
  httpResponseCode: number
  httpStatusText: string
  message: string
  ok: boolean
  receivedDisclosureEntryCount: number | null
  statusSource: 'local-plugin' | 'remote-backend-response' | 'remote-http-protocol'
  updated_at: string
}

const EMPTY_PULL_SYNCHRONIZATION_STATUS: PullSynchronizationAttemptStatus = {
  httpResponseCode: 0,
  httpStatusText: '',
  message: '',
  ok: false,
  receivedDisclosureEntryCount: null,
  statusSource: 'local-plugin',
  updated_at: '',
}

type PullSynchronizationStatusResponse = {
  entryCount: number | null
  lastPullSynchronizationStatus: PullSynchronizationAttemptStatus
  nextPullSynchronizationAt: string | null
  storedContentCount: number
  storedContentSynchronizedAt: string | null
}

type PullSynchronizationRunResponse = PullSynchronizationStatusResponse & {
  batchId: number | null
  message: string
  ok: boolean
}

type SettingsUpdatePayload = {
  apiKey?: string
}

type RawRenderScriptStatus = {
  fileName: string
  requiredVersion: string
  cachedVersion: string | null
  lastFetchOk: boolean
  lastFetchErrorMessage: string | null
  lastFetchAt: string | null
}

type RenderScriptSyncStatusResponse = {
  ok: boolean
  message: string
  statuses: RawRenderScriptStatus[]
}

type RawIssue = {
  id: number | null
  reason: string
  impact: string
  message: string
  detectedAt: string | null
}

type RawEmbeddedPushApiStatus = {
  configured: boolean
  enabled: boolean
  hasSecret: boolean
  secretStub: string | null
  lastPushAttemptAt: string | null
  lastPushAttemptStatus: string | null
  lastPushAttemptStatusMessage: string | null
  lastSuccessfulPushAt: string | null
  lastSuccessfulPushMessage: string | null
}

type RawConfigurationEntry = {
  name: string
  issues: RawIssue[]
  placementRefs: string[]
  slots: Record<string, Record<string, { templateRef: string } | { custom: string }>>
}

type RawPlacementEntry = {
  name: string
  issues: RawIssue[]
  schema: { schemaName: string; schemaVersion: string }
  renderScript: { fileName: string; scriptReleaseVersion: string }
  rawParams: unknown
  slotBindings: Record<string, string>
}

type RawTextTemplateEntry = {
  name: string
  issues: RawIssue[]
  texts: Record<string, string>
}

type RawContentItem = {
  contentId: string
  contentType: string
  contentHtmlTag: string
  contentDisplay: unknown
  disclosureType: string | null
  configurationRef: string | null
  shouldBeDisclosed: boolean | null
  issues: RawIssue[]
}

type RawPage = { pageUrl: string; content: RawContentItem[] }

export type ContentOverviewIssue = RawIssue

export type ContentOverviewItem = {
  id: string
  pageUrl: string
  contentType: string
  contentHtmlTag: string
  contentDisplay: unknown
  disclosureType: string | null
  configurationRef: string | null
  configurationName: string | null
  isDisclosed: boolean | null
  issues: ContentOverviewIssue[]
}

export type ContentOverviewPage = {
  content: ContentOverviewItem[]
  totalPages: number
  totalElements: number
  pageNumber: number
  pageSize: number
  first: boolean
  last: boolean
  numberOfElements: number
  empty: boolean
}

export type ContentOverviewPageUrlOption = { pageUrl: string; contentCount: number }

export type ContentOverviewSortField =
  | 'ADDED_ORDER'
  | 'CONTENT_TYPE'
  | 'DISCLOSURE_TYPE'
  | 'PAGE_URL'
export type ContentOverviewSortDirection = 'asc' | 'desc'

export type ContentOverviewQuery = {
  searchText: string
  contentTypes: readonly string[]
  disclosureTypes: readonly string[]
  pageUrls: readonly string[]
  isDisclosed: boolean | null
  issueImpacts: readonly string[]
  sortBy: ContentOverviewSortField | null
  sortDir: ContentOverviewSortDirection
  pageNumber: number
  pageSize: number
}

/** Mirrors the backend's CmsPluginChannelPathsDto — every value is a path relative to veratagDashboardBaseUrl. */
type RawChannelPaths = {
  channelDashboardPath: string
  channelDisclosureConfigurationsPath: string
  channelDisclosureTextTemplatesPath: string
  channelDisclosurePlacementsPath: string
  channelContentManagementPath: string
  channelSettingsPath: string
}

type RawDisclosuresResponse = {
  channelDetails: {
    displayName: string | null
    paths: RawChannelPaths
    pushApiStatus: RawEmbeddedPushApiStatus | null
  }
  configurations: Record<string, RawConfigurationEntry>
  placements: Record<string, RawPlacementEntry>
  textTemplates: Record<string, RawTextTemplateEntry>
  pages: RawPage[]
}

type PushApiStatus = {
  configured: boolean
  enabled: boolean
  endpointUrl: string | null
  hasCredential: boolean
  secretStub: string | null
  lastPushAttemptAt: string | null
  lastPushAttemptStatus: 'SUCCESS' | 'FAILURE' | null
  lastPushAttemptStatusMessage: string | null
  lastSuccessfulPushAt: string | null
  lastSuccessfulPushMessage: string | null
  /** The fixed receiving route — always present, independent of `configured`/`endpointUrl`. */
  receivingUrl: string
}

type PushReceivedLogEntry = {
  id: number
  receivedAt: string
  instruction: string
  ref: string | null
  appliedSuccessfully: boolean
  errorMessage: string | null
}

export type PushReceivedLogPage = {
  content: PushReceivedLogEntry[]
  totalPages: number
  totalElements: number
  pageNumber: number
  pageSize: number
  first: boolean
  last: boolean
  numberOfElements: number
  empty: boolean
}

const EMPTY_PUSH_API_STATUS: PushApiStatus = {
  configured: false,
  enabled: false,
  endpointUrl: null,
  hasCredential: false,
  secretStub: null,
  lastPushAttemptAt: null,
  lastPushAttemptStatus: null,
  lastPushAttemptStatusMessage: null,
  lastSuccessfulPushAt: null,
  lastSuccessfulPushMessage: null,
  receivingUrl: '',
}

function dispatchSettingsUpdatedEvent(settings: SettingsResponse): void {
  window.dispatchEvent(
    new CustomEvent<SettingsResponse>('veratag:settings-updated', { detail: settings }),
  )
}

function decodeSettingsResponse(value: unknown, field: string): SettingsResponse {
  const row = decodeObject(value, field)
  return {
    apiKey: decodeText(row.apiKey, 'apiKey'),
    channelDashboardUrl: decodeText(row.channelDashboardUrl, 'channelDashboardUrl'),
    channelDisplayName: decodeText(row.channelDisplayName, 'channelDisplayName'),
    channelVisitorDisclosureLanguageSettings: decodeChannelVisitorDisclosureLanguageSettings(
      row.channelVisitorDisclosureLanguageSettings,
      'channelVisitorDisclosureLanguageSettings',
    ),
    compatibility: decodeCompatibilityStatus(row.compatibility, 'compatibility'),
    hasConnectedSuccessfullyAtLeastOnce: decodeBoolean(
      row.hasConnectedSuccessfullyAtLeastOnce,
      'hasConnectedSuccessfullyAtLeastOnce',
    ),
    ...(row.hostSetup === undefined
      ? {}
      : { hostSetup: decodeHostSetupStatus(row.hostSetup, 'hostSetup') }),
    lastPullSynchronizationStatus: decodePullSynchronizationAttemptStatus(
      row.lastPullSynchronizationStatus,
      'lastPullSynchronizationStatus',
    ),
    veratagDashboardBaseUrl: decodeText(row.veratagDashboardBaseUrl, 'veratagDashboardBaseUrl'),
  }
}

function decodeChannelVisitorDisclosureLanguageSettings(
  value: unknown,
  field: string,
): ChannelVisitorDisclosureLanguageSettings {
  const row = decodeObject(value, field)
  return {
    preferredMode: decodeChoice(['visitor_preferred', 'server_preferred', ''])(
      row.preferredMode,
      'preferredMode',
    ),
    fallbackLanguageBcp47: decodeChoice([
      'bg',
      'hr',
      'cs',
      'da',
      'nl',
      'en',
      'et',
      'fi',
      'fr',
      'de',
      'el',
      'hu',
      'ga',
      'it',
      'lv',
      'lt',
      'mt',
      'pl',
      'pt',
      'ro',
      'sk',
      'sl',
      'es',
      'sv',
      '',
    ])(row.fallbackLanguageBcp47, 'fallbackLanguageBcp47'),
    hasBeenSynced: decodeBoolean(row.hasBeenSynced, 'hasBeenSynced'),
  }
}

function decodeHostSetupStatus(value: unknown, field: string): HostSetupStatus {
  const row = decodeObject(value, field)
  return {
    title: decodeText(row.title, 'title'),
    checks: decodeList(decodeHostSetupCheck)(row.checks, 'checks'),
    actionLabel: decodeText(row.actionLabel, 'actionLabel'),
    actionRequired: decodeBoolean(row.actionRequired, 'actionRequired'),
  }
}

function decodePullSynchronizationRunResponse(
  value: unknown,
  field: string,
): PullSynchronizationRunResponse {
  const row = decodeObject(value, field)
  return {
    ...decodePullSynchronizationStatusResponse(value, field),
    batchId: decodeNullable(decodeNumber)(row.batchId, 'batchId'),
    message: decodeText(row.message, 'message'),
    ok: decodeBoolean(row.ok, 'ok'),
  }
}

function decodePullSynchronizationStatusResponse(
  value: unknown,
  field: string,
): PullSynchronizationStatusResponse {
  const row = decodeObject(value, field)
  return {
    entryCount: decodeNullable(decodeNumber)(row.entryCount, 'entryCount'),
    lastPullSynchronizationStatus: decodePullSynchronizationAttemptStatus(
      row.lastPullSynchronizationStatus,
      'lastPullSynchronizationStatus',
    ),
    nextPullSynchronizationAt: decodeNullable(decodeText)(
      row.nextPullSynchronizationAt,
      'nextPullSynchronizationAt',
    ),
    storedContentCount: decodeNumber(row.storedContentCount, 'storedContentCount'),
    storedContentSynchronizedAt: decodeNullable(decodeText)(
      row.storedContentSynchronizedAt,
      'storedContentSynchronizedAt',
    ),
  }
}

function decodeRawDisclosuresResponse(value: unknown, field: string): RawDisclosuresResponse {
  const row = decodeObject(value, field)
  return {
    channelDetails: ((value: unknown, field: string) => {
      const row = decodeObject(value, field)
      return {
        displayName: decodeNullable(decodeText)(row.displayName, 'displayName'),
        paths: decodeRawChannelPaths(row.paths, 'paths'),
        pushApiStatus: decodeNullable(decodeRawEmbeddedPushApiStatus)(
          row.pushApiStatus,
          'pushApiStatus',
        ),
      }
    })(row.channelDetails, 'channelDetails'),
    configurations: decodeMap(decodeRawConfigurationEntry)(row.configurations, 'configurations'),
    placements: decodeMap(decodeRawPlacementEntry)(row.placements, 'placements'),
    textTemplates: decodeMap(decodeRawTextTemplateEntry)(row.textTemplates, 'textTemplates'),
    pages: decodeList(decodeRawPage)(row.pages, 'pages'),
  }
}

function decodeContentOverviewPage(value: unknown, field: string): ContentOverviewPage {
  const row = decodeObject(value, field)
  return {
    content: decodeList(decodeContentOverviewItem)(row.content, 'content'),
    totalPages: decodeNumber(row.totalPages, 'totalPages'),
    totalElements: decodeNumber(row.totalElements, 'totalElements'),
    pageNumber: decodeNumber(row.pageNumber, 'pageNumber'),
    pageSize: decodeNumber(row.pageSize, 'pageSize'),
    first: decodeBoolean(row.first, 'first'),
    last: decodeBoolean(row.last, 'last'),
    numberOfElements: decodeNumber(row.numberOfElements, 'numberOfElements'),
    empty: decodeBoolean(row.empty, 'empty'),
  }
}

function decodeRenderScriptSyncStatusResponse(
  value: unknown,
  field: string,
): RenderScriptSyncStatusResponse {
  const row = decodeObject(value, field)
  return {
    ok: decodeBoolean(row.ok, 'ok'),
    message: decodeText(row.message, 'message'),
    statuses: decodeList(decodeRawRenderScriptStatus)(row.statuses, 'statuses'),
  }
}

function decodePushApiStatus(value: unknown, field: string): PushApiStatus {
  const row = decodeObject(value, field)
  return {
    configured: decodeBoolean(row.configured, 'configured'),
    enabled: decodeBoolean(row.enabled, 'enabled'),
    endpointUrl: decodeNullable(decodeText)(row.endpointUrl, 'endpointUrl'),
    hasCredential: decodeBoolean(row.hasCredential, 'hasCredential'),
    secretStub: decodeNullable(decodeText)(row.secretStub, 'secretStub'),
    lastPushAttemptAt: decodeNullable(decodeText)(row.lastPushAttemptAt, 'lastPushAttemptAt'),
    lastPushAttemptStatus: decodeNullable(
      decodeChoice<'SUCCESS' | 'FAILURE'>(['SUCCESS', 'FAILURE']),
    )(row.lastPushAttemptStatus, 'lastPushAttemptStatus'),
    lastPushAttemptStatusMessage: decodeNullable(decodeText)(
      row.lastPushAttemptStatusMessage,
      'lastPushAttemptStatusMessage',
    ),
    lastSuccessfulPushAt: decodeNullable(decodeText)(
      row.lastSuccessfulPushAt,
      'lastSuccessfulPushAt',
    ),
    lastSuccessfulPushMessage: decodeNullable(decodeText)(
      row.lastSuccessfulPushMessage,
      'lastSuccessfulPushMessage',
    ),
    receivingUrl: decodeText(row.receivingUrl, 'receivingUrl'),
  }
}

function decodeUnregisterFromChannelResult(
  value: unknown,
  field: string,
): UnregisterFromChannelResult {
  const row = decodeObject(value, field)
  return {
    ok: decodeBoolean(row.ok, 'ok'),
    backendRemovalWarning: decodeNullable(decodeText)(
      row.backendRemovalWarning,
      'backendRemovalWarning',
    ),
  }
}

function decodePushReceivedLogPage(value: unknown, field: string): PushReceivedLogPage {
  const row = decodeObject(value, field)
  return {
    content: decodeList(decodePushReceivedLogEntry)(row.content, 'content'),
    totalPages: decodeNumber(row.totalPages, 'totalPages'),
    totalElements: decodeNumber(row.totalElements, 'totalElements'),
    pageNumber: decodeNumber(row.pageNumber, 'pageNumber'),
    pageSize: decodeNumber(row.pageSize, 'pageSize'),
    first: decodeBoolean(row.first, 'first'),
    last: decodeBoolean(row.last, 'last'),
    numberOfElements: decodeNumber(row.numberOfElements, 'numberOfElements'),
    empty: decodeBoolean(row.empty, 'empty'),
  }
}

function decodeVerificationFileState(value: unknown, field: string): VerificationFileState {
  const row = decodeObject(value, field)
  return {
    exists: decodeBoolean(row.exists, 'exists'),
    token: decodeText(row.token, 'token'),
    url: decodeText(row.url, 'url'),
  }
}

function decodeContentOverviewPageUrlOption(
  value: unknown,
  field: string,
): ContentOverviewPageUrlOption {
  const row = decodeObject(value, field)
  return {
    pageUrl: decodeText(row.pageUrl, 'pageUrl'),
    contentCount: decodeNumber(row.contentCount, 'contentCount'),
  }
}

function decodeCompatibilityStatus(value: unknown, field: string): CompatibilityStatus {
  const row = decodeObject(value, field)
  return {
    status: decodeChoice(['ok', 'update_required', 'disabled'])(row.status, 'status'),
    message: decodeNullable(decodeText)(row.message, 'message'),
  }
}


function decodePullSynchronizationAttemptStatus(
  value: unknown,
  field: string,
): PullSynchronizationAttemptStatus {
  const row = decodeObject(value, field)
  return {
    httpResponseCode: decodeNumber(row.httpResponseCode, 'httpResponseCode'),
    httpStatusText: decodeText(row.httpStatusText, 'httpStatusText'),
    message: decodeText(row.message, 'message'),
    ok: decodeBoolean(row.ok, 'ok'),
    receivedDisclosureEntryCount: decodeNullable(decodeNumber)(
      row.receivedDisclosureEntryCount,
      'receivedDisclosureEntryCount',
    ),
    statusSource: decodeChoice(['local-plugin', 'remote-backend-response', 'remote-http-protocol'])(
      row.statusSource,
      'statusSource',
    ),
    updated_at: decodeText(row.updated_at, 'updated_at'),
  }
}

function decodeHostSetupCheck(value: unknown, field: string): HostSetupCheck {
  const row = decodeObject(value, field)
  return {
    id: decodeText(row.id, 'id'),
    label: decodeText(row.label, 'label'),
    state: decodeChoice(['ok', 'warning', 'action_required'])(row.state, 'state'),
    detail: decodeText(row.detail, 'detail'),
  }
}

function decodeRawChannelPaths(value: unknown, field: string): RawChannelPaths {
  const row = decodeObject(value, field)
  return {
    channelDashboardPath: decodeText(row.channelDashboardPath, 'channelDashboardPath'),
    channelDisclosureConfigurationsPath: decodeText(
      row.channelDisclosureConfigurationsPath,
      'channelDisclosureConfigurationsPath',
    ),
    channelDisclosureTextTemplatesPath: decodeText(
      row.channelDisclosureTextTemplatesPath,
      'channelDisclosureTextTemplatesPath',
    ),
    channelDisclosurePlacementsPath: decodeText(
      row.channelDisclosurePlacementsPath,
      'channelDisclosurePlacementsPath',
    ),
    channelContentManagementPath: decodeText(
      row.channelContentManagementPath,
      'channelContentManagementPath',
    ),
    channelSettingsPath: decodeText(row.channelSettingsPath, 'channelSettingsPath'),
  }
}

function decodeRawEmbeddedPushApiStatus(value: unknown, field: string): RawEmbeddedPushApiStatus {
  const row = decodeObject(value, field)
  return {
    configured: decodeBoolean(row.configured, 'configured'),
    enabled: decodeBoolean(row.enabled, 'enabled'),
    hasSecret: decodeBoolean(row.hasSecret, 'hasSecret'),
    secretStub: decodeNullable(decodeText)(row.secretStub, 'secretStub'),
    lastPushAttemptAt: decodeNullable(decodeText)(row.lastPushAttemptAt, 'lastPushAttemptAt'),
    lastPushAttemptStatus: decodeNullable(decodeText)(
      row.lastPushAttemptStatus,
      'lastPushAttemptStatus',
    ),
    lastPushAttemptStatusMessage: decodeNullable(decodeText)(
      row.lastPushAttemptStatusMessage,
      'lastPushAttemptStatusMessage',
    ),
    lastSuccessfulPushAt: decodeNullable(decodeText)(
      row.lastSuccessfulPushAt,
      'lastSuccessfulPushAt',
    ),
    lastSuccessfulPushMessage: decodeNullable(decodeText)(
      row.lastSuccessfulPushMessage,
      'lastSuccessfulPushMessage',
    ),
  }
}

function decodeRawConfigurationEntry(value: unknown, field: string): RawConfigurationEntry {
  const row = decodeObject(value, field)
  return {
    name: decodeText(row.name, 'name'),
    issues: decodeList(decodeRawIssue)(row.issues, 'issues'),
    placementRefs: decodeList(decodeText)(row.placementRefs, 'placementRefs'),
    slots: decodeMap(decodeMap(decodeSlot))(row.slots, 'slots'),
  }
}

function decodeRawPlacementEntry(value: unknown, field: string): RawPlacementEntry {
  const row = decodeObject(value, field)
  return {
    name: decodeText(row.name, 'name'),
    issues: decodeList(decodeRawIssue)(row.issues, 'issues'),
    schema: ((value: unknown, field: string) => {
      const row = decodeObject(value, field)
      return {
        schemaName: decodeText(row.schemaName, 'schemaName'),
        schemaVersion: decodeText(row.schemaVersion, 'schemaVersion'),
      }
    })(row.schema, 'schema'),
    renderScript: ((value: unknown, field: string) => {
      const row = decodeObject(value, field)
      return {
        fileName: decodeText(row.fileName, 'fileName'),
        scriptReleaseVersion: decodeText(row.scriptReleaseVersion, 'scriptReleaseVersion'),
      }
    })(row.renderScript, 'renderScript'),
    rawParams: decodeJson(row.rawParams, 'rawParams'),
    slotBindings: decodeMap(decodeText)(row.slotBindings, 'slotBindings'),
  }
}

function decodeRawTextTemplateEntry(value: unknown, field: string): RawTextTemplateEntry {
  const row = decodeObject(value, field)
  return {
    name: decodeText(row.name, 'name'),
    issues: decodeList(decodeRawIssue)(row.issues, 'issues'),
    texts: decodeMap(decodeText)(row.texts, 'texts'),
  }
}

function decodeRawPage(value: unknown, field: string): RawPage {
  const row = decodeObject(value, field)
  return {
    pageUrl: decodeText(row.pageUrl, 'pageUrl'),
    content: decodeList(decodeRawContentItem)(row.content, 'content'),
  }
}

function decodeContentOverviewItem(value: unknown, field: string): ContentOverviewItem {
  const row = decodeObject(value, field)
  return {
    id: decodeText(row.id, 'id'),
    pageUrl: decodeText(row.pageUrl, 'pageUrl'),
    contentType: decodeText(row.contentType, 'contentType'),
    contentHtmlTag: decodeText(row.contentHtmlTag, 'contentHtmlTag'),
    contentDisplay: decodeJson(row.contentDisplay, 'contentDisplay'),
    disclosureType: decodeNullable(decodeText)(row.disclosureType, 'disclosureType'),
    configurationRef: decodeNullable(decodeText)(row.configurationRef, 'configurationRef'),
    configurationName: decodeNullable(decodeText)(row.configurationName, 'configurationName'),
    isDisclosed: decodeNullable(decodeBoolean)(row.isDisclosed, 'isDisclosed'),
    issues: decodeList(decodeContentOverviewIssue)(row.issues, 'issues'),
  }
}

function decodeRawRenderScriptStatus(value: unknown, field: string): RawRenderScriptStatus {
  const row = decodeObject(value, field)
  return {
    fileName: decodeText(row.fileName, 'fileName'),
    requiredVersion: decodeText(row.requiredVersion, 'requiredVersion'),
    cachedVersion: decodeNullable(decodeText)(row.cachedVersion, 'cachedVersion'),
    lastFetchOk: decodeBoolean(row.lastFetchOk, 'lastFetchOk'),
    lastFetchErrorMessage: decodeNullable(decodeText)(
      row.lastFetchErrorMessage,
      'lastFetchErrorMessage',
    ),
    lastFetchAt: decodeNullable(decodeText)(row.lastFetchAt, 'lastFetchAt'),
  }
}

function decodePushReceivedLogEntry(value: unknown, field: string): PushReceivedLogEntry {
  const row = decodeObject(value, field)
  return {
    id: decodeNumber(row.id, 'id'),
    receivedAt: decodeText(row.receivedAt, 'receivedAt'),
    instruction: decodeText(row.instruction, 'instruction'),
    ref: decodeNullable(decodeText)(row.ref, 'ref'),
    appliedSuccessfully: decodeBoolean(row.appliedSuccessfully, 'appliedSuccessfully'),
    errorMessage: decodeNullable(decodeText)(row.errorMessage, 'errorMessage'),
  }
}

function decodeRawIssue(value: unknown, field: string): RawIssue {
  const row = decodeObject(value, field)
  return {
    id: decodeNullable(decodeNumber)(row.id, 'id'),
    reason: decodeText(row.reason, 'reason'),
    impact: decodeText(row.impact, 'impact'),
    message: decodeText(row.message, 'message'),
    detectedAt: decodeNullable(decodeText)(row.detectedAt, 'detectedAt'),
  }
}

function decodeRawContentItem(value: unknown, field: string): RawContentItem {
  const row = decodeObject(value, field)
  return {
    contentId: decodeText(row.contentId, 'contentId'),
    contentType: decodeText(row.contentType, 'contentType'),
    contentHtmlTag: decodeText(row.contentHtmlTag, 'contentHtmlTag'),
    contentDisplay: decodeJson(row.contentDisplay, 'contentDisplay'),
    disclosureType: decodeNullable(decodeText)(row.disclosureType, 'disclosureType'),
    configurationRef: decodeNullable(decodeText)(row.configurationRef, 'configurationRef'),
    shouldBeDisclosed: decodeNullable(decodeBoolean)(row.shouldBeDisclosed, 'shouldBeDisclosed'),
    issues: decodeList(decodeRawIssue)(row.issues, 'issues'),
  }
}

function decodeContentOverviewIssue(value: unknown, field: string): ContentOverviewIssue {
  return decodeRawIssue(value, field)
}
function decodeSlot(value: unknown, field: string): { custom: string } | { templateRef: string } {
  const row = decodeObject(value, field)
  if (Object.keys(row).length !== 1) throw new AdminDecodeError(field)
  return Object.hasOwn(row, 'custom')
    ? { custom: decodeText(row.custom, field) }
    : { templateRef: decodeText(row.templateRef, field) }
}
function decodeVerificationEnvelope(value: unknown, field: string) {
  return {
    verificationFile: decodeVerificationFileState(
      decodeObject(value, field).verificationFile,
      'verificationFile',
    ),
  }
}
function decodePageUrlsEnvelope(value: unknown, field: string) {
  return {
    pageUrls: decodeList(decodeContentOverviewPageUrlOption)(
      decodeObject(value, field).pageUrls,
      'pageUrls',
    ),
  }
}
export { decodeSettingsResponse }

async function requestAdminUiBridge<TResponse>(
  path: string,
  decode: Decoder<TResponse>,
  init: { method: string; body?: string },
): Promise<TResponse> {
  const config = loadVeratagAdminConfig()
  const headers = new Headers({
    'Content-Type': 'application/json',
    [config.authHeaderName]: config.authHeaderValue,
  })
  const response = await fetch(`${config.restApiBaseUrl}${path}`, {
    method: init.method,
    ...(init.body === undefined ? {} : { body: init.body }),
    credentials: 'same-origin',
    headers,
  })
  const responseData: unknown = await response.json()
  if (!response.ok) {
    const message =
      typeof responseData === 'object' &&
      responseData !== null &&
      'message' in responseData &&
      typeof responseData.message === 'string'
        ? responseData.message
        : 'Request failed.'
    throw new Error(message)
  }
  return decode(responseData, path)
}

export async function loadAdminSettings(): Promise<SettingsResponse> {
  const response = await requestAdminUiBridge('settings', decodeSettingsResponse, { method: 'GET' })
  dispatchSettingsUpdatedEvent(response)
  return response
}

export async function updateAdminSettings(
  payload: SettingsUpdatePayload,
): Promise<SettingsResponse> {
  const response = await requestAdminUiBridge('settings', decodeSettingsResponse, {
    body: JSON.stringify(payload),
    method: 'POST',
  })
  dispatchSettingsUpdatedEvent(response)
  return response
}

export async function updateVisitorDisclosureLanguageSettings(
  preferredMode: ChannelVisitorDisclosureLanguageMode,
  fallbackLanguageBcp47: SupportedDisclosureLanguage,
): Promise<ChannelVisitorDisclosureLanguageSettings> {
  return requestAdminUiBridge(
    'visitor-disclosure-language-settings',
    decodeChannelVisitorDisclosureLanguageSettings,
    {
      body: JSON.stringify({ preferredMode, fallbackLanguageBcp47 }),
      method: 'PUT',
    },
  )
}

/** Runs the host's one-click setup action and returns the refreshed checklist. */
export async function runHostSetup(): Promise<HostSetupStatus> {
  return requestAdminUiBridge('host-setup', decodeHostSetupStatus, {
    body: JSON.stringify({}),
    method: 'POST',
  })
}

export async function loadVerificationFile(): Promise<{ verificationFile: VerificationFileState }> {
  return requestAdminUiBridge('verification-file', decodeVerificationEnvelope, { method: 'GET' })
}
export async function configureVerificationFile(
  verificationFileToken: string,
): Promise<{ verificationFile: VerificationFileState }> {
  return requestAdminUiBridge('verification-file', decodeVerificationEnvelope, {
    body: JSON.stringify({ verificationFileToken }),
    method: 'POST',
  })
}
export async function removeVerificationFile(): Promise<{
  verificationFile: VerificationFileState
}> {
  return requestAdminUiBridge('verification-file', decodeVerificationEnvelope, { method: 'DELETE' })
}

export async function runPullSynchronization(): Promise<PullSynchronizationRunResponse> {
  return requestAdminUiBridge('pull-synchronization/run', decodePullSynchronizationRunResponse, {
    body: JSON.stringify({}),
    method: 'POST',
  })
}
export async function loadPullSynchronizationStatus(): Promise<PullSynchronizationStatusResponse> {
  return requestAdminUiBridge(
    'pull-synchronization/status',
    decodePullSynchronizationStatusResponse,
    { method: 'GET' },
  )
}
export async function loadRawDisclosures(): Promise<RawDisclosuresResponse> {
  return requestAdminUiBridge('raw-disclosures', decodeRawDisclosuresResponse, { method: 'GET' })
}

function buildContentOverviewQueryString(query: ContentOverviewQuery): string {
  const params = new URLSearchParams()
  if (query.searchText.trim() !== '') params.set('searchText', query.searchText.trim())
  for (const contentType of query.contentTypes) params.append('contentType[]', contentType)
  for (const disclosureType of query.disclosureTypes)
    params.append('disclosureType[]', disclosureType)
  for (const pageUrl of query.pageUrls) params.append('pageUrl[]', pageUrl)
  if (query.isDisclosed !== null) params.set('isDisclosed', String(query.isDisclosed))
  for (const issueImpact of query.issueImpacts) params.append('issueImpact[]', issueImpact)
  if (query.sortBy !== null) {
    params.set('sortBy', query.sortBy)
    params.set('sortDir', query.sortDir)
  }
  params.set('pageNumber', String(query.pageNumber))
  params.set('pageSize', String(query.pageSize))
  return params.toString()
}

export async function loadContentOverviewPage(
  query: ContentOverviewQuery,
): Promise<ContentOverviewPage> {
  return requestAdminUiBridge(
    `content-overview?${buildContentOverviewQueryString(query)}`,
    decodeContentOverviewPage,
    {
      method: 'GET',
    },
  )
}

export async function loadContentOverviewPageUrls(): Promise<{
  pageUrls: ContentOverviewPageUrlOption[]
}> {
  return requestAdminUiBridge('content-overview/page-urls', decodePageUrlsEnvelope, {
    method: 'GET',
  })
}

export async function loadRenderScriptSyncStatus(): Promise<RenderScriptSyncStatusResponse> {
  return requestAdminUiBridge('render-script-sync/status', decodeRenderScriptSyncStatusResponse, {
    method: 'GET',
  })
}
export async function runRenderScriptSync(): Promise<RenderScriptSyncStatusResponse> {
  return requestAdminUiBridge('render-script-sync/pull', decodeRenderScriptSyncStatusResponse, {
    body: JSON.stringify({}),
    method: 'POST',
  })
}

export async function loadPushApiStatus(): Promise<PushApiStatus> {
  return requestAdminUiBridge('push-api', decodePushApiStatus, { method: 'GET' })
}
export async function configurePushApi(): Promise<PushApiStatus> {
  return requestAdminUiBridge('push-api', decodePushApiStatus, {
    body: JSON.stringify({}),
    method: 'PUT',
  })
}
export async function setPushApiEnabled(enabled: boolean): Promise<PushApiStatus> {
  return requestAdminUiBridge('push-api/enabled', decodePushApiStatus, {
    body: JSON.stringify({ enabled }),
    method: 'PATCH',
  })
}
export async function removePushApi(): Promise<PushApiStatus> {
  return requestAdminUiBridge('push-api', decodePushApiStatus, { method: 'DELETE' })
}

export type UnregisterFromChannelResult = {
  ok: boolean
  backendRemovalWarning: string | null
}

/**
 * Tells the backend to remove this channel's push API configuration, then
 * resets this plugin's own local state back to exactly how it was on a
 * fresh install — same local reset an authenticated CHANNEL_DELETE push
 * from the backend would trigger. After this resolves, every other
 * settings/status value this admin UI holds is stale and the page should
 * reload or re-fetch everything from scratch.
 */
export async function unregisterFromChannel(): Promise<UnregisterFromChannelResult> {
  return requestAdminUiBridge('unregister-from-channel', decodeUnregisterFromChannelResult, {
    body: JSON.stringify({}),
    method: 'POST',
  })
}
export async function loadPushReceivedLogPage(
  pageNumber: number,
  pageSize: number,
): Promise<PushReceivedLogPage> {
  return requestAdminUiBridge(
    `push-api/recent?pageNumber=${encodeURIComponent(String(pageNumber))}&pageSize=${encodeURIComponent(String(pageSize))}`,
    decodePushReceivedLogPage,
    { method: 'GET' },
  )
}
export async function loadPushReceivedLog(limit = 50): Promise<PushReceivedLogEntry[]> {
  const page = await loadPushReceivedLogPage(1, limit)
  return page.content
}

export { EMPTY_PUSH_API_STATUS, EMPTY_PULL_SYNCHRONIZATION_STATUS }
export type {
  PullSynchronizationStatusResponse,
  PushApiStatus,
  PushReceivedLogEntry,
  RawChannelPaths,
  RawConfigurationEntry,
  RawContentItem,
  RawDisclosuresResponse,
  RawEmbeddedPushApiStatus,
  RawIssue,
  RawPage,
  RawPlacementEntry,
  RawRenderScriptStatus,
  RawTextTemplateEntry,
  RenderScriptSyncStatusResponse,
  SettingsResponse,
  PullSynchronizationRunResponse,
  PullSynchronizationAttemptStatus,
  VerificationFileState,
}
