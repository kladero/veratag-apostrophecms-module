export class DomainError extends Error {
    code;
    status;
    source;
    http;
    constructor(code, status, message, source = 'local-plugin', http) {
        super(message);
        this.code = code;
        this.status = status;
        this.source = source;
        this.http = http;
        this.name = 'DomainError';
    }
    response() {
        return { code: this.code, message: this.message, data: { status: this.status } };
    }
}
export function invalid(message) {
    throw new DomainError('veratag_invalid_data', 400, message);
}
