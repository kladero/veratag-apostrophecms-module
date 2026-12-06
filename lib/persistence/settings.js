import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../core/errors.js';
import { integer, record, string } from '../core/json.js';
export function encryptionKey(value) {
    if (value === undefined || !/^[A-Za-z0-9+/]{43}=$/.test(value))
        throw new DomainError('veratag_encryption_key_required', 503, 'Configure VERATAG_ENCRYPTION_KEY.');
    const bytes = Buffer.from(value, 'base64');
    if (bytes.length !== 32 || bytes.toString('base64') !== value)
        throw new DomainError('veratag_encryption_key_required', 503, 'Configure a canonical 32-byte encryption key.');
    return bytes;
}
export function encryptedCredential(value, field) {
    const r = record(value, field);
    return {
        version: integer(r.version, field),
        iv: string(r.iv, field),
        tag: string(r.tag, field),
        ciphertext: string(r.ciphertext, field),
    };
}
export class CredentialCipher {
    site;
    keyValue;
    constructor(site, keyValue) {
        this.site = site;
        this.keyValue = keyValue;
    }
    ready() {
        try {
            encryptionKey(this.keyValue);
            return true;
        }
        catch (error) {
            if (error instanceof DomainError)
                return false;
            throw error;
        }
    }
    encrypt(field, value) {
        if (!value)
            return null;
        const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', encryptionKey(this.keyValue), iv);
        cipher.setAAD(Buffer.from(`${this.site}:${field}:1`));
        const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
        return {
            version: 1,
            iv: iv.toString('base64'),
            tag: cipher.getAuthTag().toString('base64'),
            ciphertext: data.toString('base64'),
        };
    }
    decrypt(field, value) {
        if (value === null)
            return '';
        if (value.version !== 1)
            throw new DomainError('veratag_credential_version', 500, 'Unsupported credential version.');
        try {
            const decipher = createDecipheriv('aes-256-gcm', encryptionKey(this.keyValue), Buffer.from(value.iv, 'base64'));
            decipher.setAAD(Buffer.from(`${this.site}:${field}:1`));
            decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
            return Buffer.concat([
                decipher.update(Buffer.from(value.ciphertext, 'base64')),
                decipher.final(),
            ]).toString('utf8');
        }
        catch (error) {
            if (error instanceof DomainError)
                throw error;
            throw new DomainError('veratag_credential_decryption', 503, 'Stored credential could not be decrypted.');
        }
    }
}
export function validBearer(header, secret) {
    if (!header || !secret)
        return false;
    const token = /^Bearer\s+(\S+)$/i.exec(header.trim())?.[1];
    if (!token)
        return false;
    const a = Buffer.from(token), b = Buffer.from(secret);
    return a.length === b.length && timingSafeEqual(a, b);
}
