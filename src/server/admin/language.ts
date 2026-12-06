import { DomainError } from '../core/errors.js'
import { language, languageMode } from '../core/decoders.js'
import { record } from '../core/json.js'
import type { BackendClient, RequestOptions } from '../backend/client.js'
import type { Store } from '../persistence/database.js'
import type { CredentialCipher } from '../persistence/settings.js'
export async function updateLanguage(
  store: Store,
  backend: BackendClient,
  cipher: CredentialCipher,
  owner: string,
  body: unknown,
) {
  const r = record(body, 'language settings'),
    preferredMode = languageMode(r.preferredMode, 'preferredMode'),
    fallbackLanguageBcp47 = language(r.fallbackLanguageBcp47, 'fallbackLanguageBcp47'),
    state = await store.state()
  if (!state.channel)
    throw new DomainError(
      'veratag_language_not_synced',
      409,
      'Language settings have not been synchronized.',
    )
  const apiKey = cipher.decrypt('apiKey', state.apiKey),
    options: RequestOptions = {
      method: 'PUT',
      endpoint: 'visitor-disclosure-language-settings',
      apiKey,
      body: { preferredMode, fallbackLanguageBcp47 },
    }
  const response = record(
      backend.json(await backend.request(options), [apiKey]),
      'language response',
    ),
    mode = languageMode(response.preferredMode, 'preferredMode'),
    fallback = language(response.fallbackLanguageBcp47, 'fallbackLanguageBcp47')
  await store.mutate(owner, async (current) => {
    if (!current.channel)
      throw new DomainError(
        'veratag_language_not_synced',
        409,
        'Language settings have not been synchronized.',
      )
    current.channel = {
      ...current.channel,
      visitorPreferredDisclosureLanguageMode: mode,
      visitorFallbackDisclosureLanguageBcp47: fallback,
    }
  })
  return { preferredMode: mode, fallbackLanguageBcp47: fallback, hasBeenSynced: true }
}
