import type { Store } from '../persistence/database.js'
import type { CredentialCipher } from '../persistence/settings.js'
import { DomainError } from '../core/errors.js'
import { publicOrigin } from '../serving/pageContext.js'
type Check = Readonly<{
  id: string
  label: string
  detail: string
  state: 'ok' | 'warning' | 'action_required'
}>
export async function hostSetup(store: Store, cipher: CredentialCipher, refresh: boolean) {
  const keyReady = cipher.ready()
  const checks: Check[] = [
    {
      id: 'encryption-key',
      label: 'Credential encryption key',
      detail:
        'Set VERATAG_ENCRYPTION_KEY to a base64-encoded 32-byte key in the application environment and restart every process.',
      state: keyReady ? 'ok' : 'action_required',
    },
  ]
  let urlState: Check['state'] = 'ok'
  try {
    publicOrigin(process.env.APOS_BASE_URL)
  } catch (error) {
    if (!(error instanceof DomainError)) throw error
    urlState = 'action_required'
  }
  let database = false,
    heartbeat: number | null = null
  try {
    if (refresh && keyReady && urlState !== 'action_required') await store.ensureSchema()
    const state = await store.checkTransactionSupport()
    heartbeat = state.jobHeartbeat
    database = true
  } catch (error) {
    // Native database failures and typed capability failures both require operator action.
    if (!(error instanceof Error)) throw error
  }
  checks.push(
    {
      id: 'database',
      label: 'MongoDB transaction support',
      detail: 'Connect to a replica set and allow creation of vera[tag] collections and indexes.',
      state: database ? 'ok' : 'action_required',
    },
    {
      id: 'scheduler',
      label: 'Scheduled synchronization',
      detail: 'Run the vera[tag] sync-due task once a minute from the application directory.',
      state:
        heartbeat === null ? 'action_required' : Date.now() - heartbeat > 180000 ? 'warning' : 'ok',
    },
  )
  checks.push({
    id: 'public-url',
    label: 'Public site URL',
    detail: 'Set APOS_BASE_URL to the public HTTPS origin of the site and restart every process.',
    state: urlState,
  })
  return {
    title: 'Extension setup',
    checks,
    actionLabel: 'Check setup',
    actionRequired: checks.some((c) => c.state === 'action_required'),
  }
}
