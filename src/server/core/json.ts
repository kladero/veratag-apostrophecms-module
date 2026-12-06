import { invalid } from './errors.js'

export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject
export type JsonObject = { [key: string]: JsonValue }
export type Decoder<T> = (input: unknown, field: string) => T

export function safeKey(key: string): string {
  if (
    key === '__proto__' ||
    key === 'prototype' ||
    key === 'constructor' ||
    !key ||
    key.includes('\0')
  )
    invalid(`Invalid object key: ${key}`)
  return key
}

export function ownValue<T>(values: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(values, key) ? values[key] : undefined
}

export function record(input: unknown, field: string): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    invalid(`${field} must be an object.`)
  const result: Record<string, unknown> = {}
  Object.setPrototypeOf(result, null)
  for (const [key, value] of Object.entries(input)) result[safeKey(key)] = value
  return result
}

export function string(input: unknown, field: string): string {
  if (typeof input !== 'string') invalid(`${field} must be a string.`)
  return input
}

export function nonblank(input: unknown, field: string): string {
  const value = string(input, field).trim()
  if (!value) invalid(`${field} must not be blank.`)
  return value
}

export function boolean(input: unknown, field: string): boolean {
  if (typeof input !== 'boolean') invalid(`${field} must be a boolean.`)
  return input
}

export function integer(input: unknown, field: string): number {
  if (typeof input !== 'number' || !Number.isSafeInteger(input))
    invalid(`${field} must be a safe integer.`)
  return input
}

export function nullable<T>(decode: Decoder<T>): Decoder<T | null> {
  return (value, field) => (value === null ? null : decode(value, field))
}

export function list<T>(decode: Decoder<T>): Decoder<T[]> {
  return (value, field) => {
    if (!Array.isArray(value)) invalid(`${field} must be an array.`)
    return value.map((item: unknown, i) => decode(item, `${field}[${i}]`))
  }
}

export function dictionary<T>(decode: Decoder<T>): Decoder<Record<string, T>> {
  return (value, field) =>
    Object.fromEntries(
      Object.entries(record(value, field)).map(([key, item]) => [
        key,
        decode(item, `${field}.${key}`),
      ]),
    )
}

export function choice<T extends string>(values: readonly T[]): Decoder<T> {
  return (value, field) => {
    const match = values.find((item) => item === value)
    if (match === undefined) invalid(`${field} has an unsupported value.`)
    return match
  }
}

export function json(value: unknown, field: string): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (Array.isArray(value)) return list(json)(value, field)
  return dictionary(json)(value, field)
}

export function jsonObject(value: unknown, field: string): JsonObject {
  return dictionary(json)(value, field)
}

export function encodeForHtml(value: JsonValue): string {
  return JSON.stringify(value).replace(
    /[<>&'\u2028\u2029]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
}
