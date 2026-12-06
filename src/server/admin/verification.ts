import { DomainError } from '../core/errors.js'
import { record, string } from '../core/json.js'
import type { Store } from '../persistence/database.js'
export class Verification {
  constructor(
    private readonly store: Store,
    private readonly origin: () => string,
  ) {}
  async status() {
    const token = (await this.store.state()).verificationToken
    return {
      verificationFile: {
        exists: token !== '',
        token,
        url: token ? `${this.origin()}/.well-known/veratag-verify-${token}.txt` : '',
      },
    }
  }
  async change(owner: string, method: 'POST' | 'DELETE', body: unknown) {
    let token = ''
    if (method === 'POST') {
      token = string(
        record(body, 'verification body').verificationFileToken,
        'verificationFileToken',
      ).trim()
      if (!token)
        throw new DomainError(
          'veratag_settings_invalid_verification_file_token',
          400,
          'verificationFileToken must not be empty.',
        )
      if (!/^[A-Za-z0-9_-]+$/.test(token))
        throw new DomainError(
          'veratag_settings_invalid_verification_file_token_format',
          400,
          'verificationFileToken may only contain letters, numbers, underscores, and dashes.',
        )
      this.origin()
    }
    await this.store.mutate(owner, async (state) => {
      if (method === 'POST' && state.verificationToken && state.verificationToken !== token)
        throw new DomainError(
          'veratag_settings_verification_file_already_exists',
          409,
          'An existing verification file must be removed before configuring a new one.',
        )
      state.verificationToken = token
    })
    return this.status()
  }
  async bytes(token: string): Promise<string | null> {
    const current = (await this.store.state()).verificationToken
    return current && token === current ? current : null
  }
}
