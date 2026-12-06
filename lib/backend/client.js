import { pushStatus } from '../core/decoders.js';
import { emptyPush } from '../core/models.js';
import { buildConfig } from '../config/generatedBuildConfig.js';
import { DomainError } from '../core/errors.js';
import { endpointUrl } from './endpoints.js';
import { backendFailure } from './errors.js';
export class BackendClient {
    constructor() { }
    async request(options) {
        const url = endpointUrl(options.endpoint, options.version);
        const limit = options.endpoint === 'render-script' ? 1048576 : 32 * 1024 * 1024;
        if (!options.apiKey)
            throw new DomainError('veratag_missing_api_key', 400, 'Missing Pull Synchronization API Key.');
        const headers = new Headers({
            Authorization: `Bearer ${options.apiKey}`,
            'X-Cms-Plugin-Channel-Type': 'channel:type:cms:apostrophecms',
            'X-Cms-Plugin-Version': buildConfig.version,
        });
        const request = {
            method: options.method,
            headers,
            redirect: 'error',
            signal: AbortSignal.timeout(20000),
        };
        if (options.body !== undefined) {
            headers.set('Content-Type', 'application/json');
            request.body = JSON.stringify(options.body);
        }
        try {
            const response = await fetch(url, request);
            const chunks = [];
            let size = 0;
            if (response.body !== null) {
                const reader = response.body.getReader();
                try {
                    for (;;) {
                        const chunk = await reader.read();
                        if (chunk.done)
                            break;
                        size += chunk.value.byteLength;
                        if (size > limit) {
                            await reader.cancel();
                            throw new DomainError('veratag_response_limit', 502, 'Backend response exceeds its size limit.', 'remote-http-protocol', {
                                code: response.status,
                                text: response.statusText.replaceAll(options.apiKey, '[redacted]'),
                            });
                        }
                        chunks.push(chunk.value);
                    }
                }
                finally {
                    reader.releaseLock();
                }
            }
            return {
                status: response.status,
                statusText: response.statusText.replaceAll(options.apiKey, '[redacted]'),
                bytes: Buffer.concat(chunks),
            };
        }
        catch (error) {
            if (error instanceof DomainError)
                throw error;
            throw new DomainError('veratag_backend_transport', 502, 'HTTPS backend request failed or timed out.', 'remote-http-protocol');
        }
    }
    pushRemoval(result, credentials) {
        if (result.status >= 200 && result.status < 300 && result.bytes.toString('utf8').trim() === '')
            return emptyPush;
        return pushStatus(this.json(result, credentials), 'push removal response');
    }
    json(result, credentials) {
        const text = result.bytes.toString('utf8');
        let value;
        try {
            value = JSON.parse(text);
        }
        catch {
            if (result.status < 200 || result.status >= 300)
                throw backendFailure(result.status, result.statusText, text, credentials);
            throw new DomainError('veratag_backend_json', 502, 'Backend returned invalid JSON.', 'remote-backend-response', { code: result.status, text: result.statusText });
        }
        if (result.status < 200 || result.status >= 300)
            throw backendFailure(result.status, result.statusText, value, credentials);
        return value;
    }
}
