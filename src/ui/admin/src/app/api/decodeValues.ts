export class AdminDecodeError extends Error {
  constructor(field: string) {
    super(`Invalid admin response: ${field}.`)
    this.name = 'AdminDecodeError'
  }
}
export type Decoder<T> = (value: unknown, field: string) => T
export function decodeObject(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new AdminDecodeError(field)
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new AdminDecodeError(field)
      return [key, entry]
    }),
  )
}
export function decodeText(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new AdminDecodeError(field)
  return value
}
export function decodeBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new AdminDecodeError(field)
  return value
}
export function decodeNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new AdminDecodeError(field)
  return value
}
export function decodeNullable<T>(decode: Decoder<T>): Decoder<T | null> {
  return (value, field) => (value === null ? null : decode(value, field))
}
export function decodeList<T>(decode: Decoder<T>): Decoder<T[]> {
  return (value, field) => {
    if (!Array.isArray(value)) throw new AdminDecodeError(field)
    return value.map((item: unknown, index) => decode(item, `${field}[${index}]`))
  }
}
export function decodeMap<T>(decode: Decoder<T>): Decoder<Record<string, T>> {
  return (value, field) =>
    Object.fromEntries(
      Object.entries(decodeObject(value, field)).map(([key, entry]) => [
        key,
        decode(entry, `${field}.${key}`),
      ]),
    )
}
export function decodeChoice<T extends string>(options: readonly T[]): Decoder<T> {
  return (value, field) => {
    const match = options.find((item) => item === value)
    if (match === undefined) throw new AdminDecodeError(field)
    return match
  }
}
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
export function decodeJson(value: unknown, field: string): Json {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return decodeNumber(value, field)
  if (Array.isArray(value)) return decodeList(decodeJson)(value, field)
  return decodeMap(decodeJson)(value, field)
}
