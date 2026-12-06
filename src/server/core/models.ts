import type { JsonObject, JsonValue } from './json.js'
export type LanguageMode = 'visitor_preferred' | 'server_preferred'
export type Language =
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
export type Issue = Readonly<{
  id: number | null
  reason: string
  impact: string
  message: string
  detectedAt: string | null
}>
export type Slot = Readonly<{ custom: string }> | Readonly<{ templateRef: string }>
export type Configuration = Readonly<{
  name: string
  issues: readonly Issue[]
  placementRefs: readonly string[]
  slots: Readonly<Record<string, Readonly<Record<string, Slot>>>>
}>
export type Renderer = Readonly<{ fileName: string; scriptReleaseVersion: string }>
export type Placement = Readonly<{
  name: string
  issues: readonly Issue[]
  schema: Readonly<{ schemaName: string; schemaVersion: string }>
  renderScript: Renderer
  rawParams: JsonObject
  slotBindings: Readonly<Record<string, string>>
}>
export type TextTemplate = Readonly<{
  name: string
  issues: readonly Issue[]
  texts: Readonly<Record<string, string>>
}>
export type Content = Readonly<{
  contentId: string
  contentType: string
  contentHtmlTag: string
  contentDisplay: JsonValue
  disclosureType: string | null
  configurationRef: string | null
  shouldBeDisclosed: boolean | null
  issues: readonly Issue[]
}>
export type Page = Readonly<{ pageUrl: string; content: readonly Content[] }>
export type ChannelPaths = Readonly<{
  channelDashboardPath: string
  channelDisclosureConfigurationsPath: string
  channelDisclosureTextTemplatesPath: string
  channelDisclosurePlacementsPath: string
  channelContentManagementPath: string
  channelSettingsPath: string
}>
export type PushStatus = Readonly<{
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
}>
export type EmbeddedPushStatus = Omit<PushStatus, 'endpointUrl' | 'hasCredential'> &
  Readonly<{ hasSecret: boolean }>
export type Channel = Readonly<{
  displayName: string | null
  paths: ChannelPaths
  visitorPreferredDisclosureLanguageMode: LanguageMode
  visitorFallbackDisclosureLanguageBcp47: Language
  pushApiStatus: EmbeddedPushStatus | null
}>
export type Snapshot = Readonly<{
  channelDetails: Channel
  configurations: Readonly<Record<string, Configuration>>
  placements: Readonly<Record<string, Placement>>
  textTemplates: Readonly<Record<string, TextTemplate>>
  pages: readonly Page[]
}>
export const emptyPush: PushStatus = {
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
}
