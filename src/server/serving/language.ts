export function preferredLanguages(header: string): string[] {
  const weighted = header
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';')
      let weight = 1
      for (const parameter of params) {
        const match = /^q=\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)$/i.exec(parameter.trim())
        if (match?.[1] !== undefined) {
          weight = Number(match[1])
          break
        }
      }
      return { tag: tag?.trim().replaceAll('-', '_') ?? '', weight, index }
    })
    .filter(({ tag, weight }) => /^[a-z]{2,3}(?:_[a-z0-9]{2,8})*$/i.test(tag) && weight > 0)
  return [
    ...new Set(
      weighted.sort((a, b) => b.weight - a.weight || a.index - b.index).map(({ tag }) => tag),
    ),
  ]
}
const normalize = (tag: string) => tag.trim().replaceAll('_', '-').toLowerCase()
export function languageCandidates(preferred: string, available: readonly string[]): string[] {
  const tag = preferred.trim(),
    normalized = normalize(tag),
    base = normalized.split('-')[0]
  if (!tag || !base) return []
  const matches = [
    ...available.filter((key) => key === tag),
    ...available.filter((key) => normalize(key) === normalized),
  ]
  // A regional request may fall back to its base and sibling variants. A bare
  // language request does not choose an arbitrary regional translation.
  if (normalized !== base) {
    const rawBase = tag.split(/[-_]/)[0]
    matches.push(
      ...available.filter((key) => key === rawBase),
      ...available.filter((key) => normalize(key) === base),
      ...available.filter((key) => normalize(key).split('-')[0] === base),
    )
  }
  return [...new Set(matches)]
}
export function selectLanguage(
  preferred: readonly string[],
  fallback: string,
  available: readonly string[],
  usable: (language: string) => boolean,
): string | null {
  if (!fallback.trim()) return null
  const fallbackMatch = languageCandidates(fallback, available).find(usable)
  if (fallbackMatch === undefined) return null
  for (const tag of preferred) {
    const match = languageCandidates(tag, available).find(usable)
    if (match !== undefined) return match
  }
  return fallbackMatch
}
