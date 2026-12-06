export type ErrorSource = 'local-plugin' | 'remote-http-protocol' | 'remote-backend-response'

export class DomainError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly source: ErrorSource = 'local-plugin',
    readonly http?: Readonly<{ code: number; text: string }>,
  ) {
    super(message)
    this.name = 'DomainError'
  }

  response() {
    return { code: this.code, message: this.message, data: { status: this.status } }
  }
}

export function invalid(message: string): never {
  throw new DomainError('veratag_invalid_data', 400, message)
}
