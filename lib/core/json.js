import { invalid } from './errors.js';
export function safeKey(key) {
    if (key === '__proto__' ||
        key === 'prototype' ||
        key === 'constructor' ||
        !key ||
        key.includes('\0'))
        invalid(`Invalid object key: ${key}`);
    return key;
}
export function ownValue(values, key) {
    return Object.hasOwn(values, key) ? values[key] : undefined;
}
export function record(input, field) {
    if (typeof input !== 'object' || input === null || Array.isArray(input))
        invalid(`${field} must be an object.`);
    const result = {};
    Object.setPrototypeOf(result, null);
    for (const [key, value] of Object.entries(input))
        result[safeKey(key)] = value;
    return result;
}
export function string(input, field) {
    if (typeof input !== 'string')
        invalid(`${field} must be a string.`);
    return input;
}
export function nonblank(input, field) {
    const value = string(input, field).trim();
    if (!value)
        invalid(`${field} must not be blank.`);
    return value;
}
export function boolean(input, field) {
    if (typeof input !== 'boolean')
        invalid(`${field} must be a boolean.`);
    return input;
}
export function integer(input, field) {
    if (typeof input !== 'number' || !Number.isSafeInteger(input))
        invalid(`${field} must be a safe integer.`);
    return input;
}
export function nullable(decode) {
    return (value, field) => (value === null ? null : decode(value, field));
}
export function list(decode) {
    return (value, field) => {
        if (!Array.isArray(value))
            invalid(`${field} must be an array.`);
        return value.map((item, i) => decode(item, `${field}[${i}]`));
    };
}
export function dictionary(decode) {
    return (value, field) => Object.fromEntries(Object.entries(record(value, field)).map(([key, item]) => [
        key,
        decode(item, `${field}.${key}`),
    ]));
}
export function choice(values) {
    return (value, field) => {
        const match = values.find((item) => item === value);
        if (match === undefined)
            invalid(`${field} has an unsupported value.`);
        return match;
    };
}
export function json(value, field) {
    if (value === null || typeof value === 'string' || typeof value === 'boolean')
        return value;
    if (typeof value === 'number' && Number.isFinite(value))
        return value;
    if (Array.isArray(value))
        return list(json)(value, field);
    return dictionary(json)(value, field);
}
export function jsonObject(value, field) {
    return dictionary(json)(value, field);
}
export function encodeForHtml(value) {
    return JSON.stringify(value).replace(/[<>&'\u2028\u2029]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
