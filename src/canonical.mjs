// A sorted-key canonical form, not a full RFC 8785 implementation: it does not need RFC 8785's
// number formatting, because every field this project signs is a string, a boolean or null.
// Object keys are sorted at every level, arrays keep their order, and the result has no whitespace.

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue)
  if (value !== null && typeof value === 'object') {
    const sorted = {}
    for (const key of Object.keys(value).sort()) sorted[key] = sortValue(value[key])
    return sorted
  }
  return value
}

/** Canonical UTF-8 bytes of `value`, as a Buffer. */
export function canonicalBytes(value) {
  return Buffer.from(JSON.stringify(sortValue(value)), 'utf8')
}
