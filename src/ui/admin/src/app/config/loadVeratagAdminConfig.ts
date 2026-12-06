import { decodeObject, decodeText, decodeChoice } from '../api/decodeValues'
export type VeratagAdminPage = 'general' | 'disclosures' | 'synchronization' | 'settings'
export type VeratagAdminConfig = Readonly<{
  channelDashboardUrl: string
  currentUserDisplayName: string
  currentPage: VeratagAdminPage
  formIcons: { selectChevron: string; server: string; userRound: string }
  iconsBaseUrl: string
  restApiBaseUrl: string
  settingsPageUrl: string
  statusIcons: { failure: string; success: string }
  wordmarkUrl: string
  cmsDisplayName: string
  kind: string
  kindTitle: string
  assetBaseUrl: string
  userLanguage: string
  authHeaderName: string
  authHeaderValue: string
}>
const pages: readonly VeratagAdminPage[] = ['general', 'disclosures', 'synchronization', 'settings']
export function loadVeratagAdminConfig(): VeratagAdminConfig {
  if (!Object.hasOwn(window, 'veratagAdminConfig'))
    throw new Error('Admin configuration is missing.')
  const value: unknown = Reflect.get(window, 'veratagAdminConfig')
  const config = decodeObject(value, 'admin configuration')
  const form = decodeObject(config.formIcons, 'formIcons')
  const status = decodeObject(config.statusIcons, 'statusIcons')
  const authHeaderName = decodeText(config.authHeaderName, 'authHeaderName')
  const authHeaderValue = decodeText(config.authHeaderValue, 'authHeaderValue')
  if (!/^[A-Za-z0-9-]+$/.test(authHeaderName) || !authHeaderValue || /[\r\n]/.test(authHeaderValue))
    throw new Error('Invalid admin authentication configuration.')
  const restApiBaseUrl = decodeText(config.restApiBaseUrl, 'restApiBaseUrl')
  if (!restApiBaseUrl.startsWith('/') || restApiBaseUrl.startsWith('//'))
    throw new Error('Admin endpoint must be same-origin.')
  return {
    channelDashboardUrl: decodeText(config.channelDashboardUrl, 'channelDashboardUrl'),
    currentUserDisplayName: decodeText(config.currentUserDisplayName, 'currentUserDisplayName'),
    currentPage: decodeChoice(pages)(config.currentPage, 'currentPage'),
    formIcons: {
      selectChevron: decodeText(form.selectChevron, 'selectChevron'),
      server: decodeText(form.server, 'server'),
      userRound: decodeText(form.userRound, 'userRound'),
    },
    iconsBaseUrl: decodeText(config.iconsBaseUrl, 'iconsBaseUrl'),
    restApiBaseUrl,
    settingsPageUrl: decodeText(config.settingsPageUrl, 'settingsPageUrl'),
    statusIcons: {
      failure: decodeText(status.failure, 'failure'),
      success: decodeText(status.success, 'success'),
    },
    wordmarkUrl: decodeText(config.wordmarkUrl, 'wordmarkUrl'),
    cmsDisplayName: decodeText(config.cmsDisplayName, 'cmsDisplayName'),
    kind: decodeText(config.kind, 'kind'),
    kindTitle: decodeText(config.kindTitle, 'kindTitle'),
    assetBaseUrl: decodeText(config.assetBaseUrl, 'assetBaseUrl'),
    userLanguage: decodeText(config.userLanguage, 'userLanguage'),
    authHeaderName,
    authHeaderValue,
  }
}
