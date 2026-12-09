/**
 * HTTP `Range` for the clip player (RFC 9110 §14). One range only: `bytes=a-b`, `bytes=a-`
 * and `bytes=-n`. Several ranges get the whole file (a server may ignore Range).
 */
export type RangeResult =
  | { kind: 'full' }
  | { kind: 'partial'; start: number; end: number }
  | { kind: 'unsatisfiable' }

export function parseRange(header: string | null, size: number): RangeResult {
  if (!header) return { kind: 'full' }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return { kind: 'full' } // several ranges, or a unit we don't know: ignore
  const [, from, to] = match
  if (from === '' && to === '') return { kind: 'full' }
  if (from === '') {
    const suffix = Number(to)
    if (suffix === 0 || size === 0) return { kind: 'unsatisfiable' }
    return { kind: 'partial', start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(from)
  if (start >= size) return { kind: 'unsatisfiable' }
  const end = to === '' ? size - 1 : Math.min(Number(to), size - 1)
  if (end < start) return { kind: 'full' } // invalid range: ignore it
  return { kind: 'partial', start, end }
}
