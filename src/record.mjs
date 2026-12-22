// A recommendation disclosure record: one AI agent's claim about whether one specific
// recommendation was sponsored, signed by the key named in its own `issuer` field.
//
// Fields, all required, `sponsor` conditionally:
//   version           "recommendation-disclosure-v0"
//   recommendationRef a short, stable reference to the thing being recommended (a URL, a
//                      product id, anything the ledger below can also key on)
//   sponsored         boolean
//   sponsor           the paying party's name, required (non-null) when sponsored is true,
//                      and must be null when sponsored is false
//   basis             a short, non-empty string naming why the recommendation was made
//                      (free text or a category such as "sponsored-placement",
//                      "highest-rated", "best-price-match")
//   issuedAt          ISO 8601 timestamp
//   issuer            "ed25519:<base64url public key>", see keys.mjs
//
// A signed record is { record, signature }, signature over canonicalBytes(record).

import { canonicalBytes } from './canonical.mjs'
import { sign, verifySignature } from './keys.mjs'

export function buildRecord({ recommendationRef, sponsored, sponsor = null, basis, issuedAt, issuer }) {
  if (sponsored && sponsor === null) throw new Error('sponsored is true but sponsor is null: this would build an inconsistent record')
  if (!sponsored && sponsor !== null) throw new Error('sponsored is false but sponsor is not null: this would build an inconsistent record')
  return { version: 'recommendation-disclosure-v0', recommendationRef, sponsored, sponsor, basis, issuedAt, issuer }
}

export function signRecord(privateKey, record) {
  return { record, signature: sign(privateKey, canonicalBytes(record)) }
}

/**
 * Validate only the shape and the signature of a signed record. Returns { ok: true } or
 * { ok: false, reason }. Says nothing about the ledger; see verify.mjs for that half.
 */
export function checkRecordWellFormedAndSigned(signed) {
  if (signed === null || typeof signed !== 'object') return { ok: false, reason: 'not_an_object' }
  const { record, signature } = signed
  if (record === null || typeof record !== 'object') return { ok: false, reason: 'missing_record' }
  if (typeof signature !== 'string' || signature.length === 0) return { ok: false, reason: 'missing_signature' }
  if (record.version !== 'recommendation-disclosure-v0') return { ok: false, reason: `unknown_version: ${record.version}` }
  if (typeof record.recommendationRef !== 'string' || record.recommendationRef.length === 0) return { ok: false, reason: 'missing_recommendationRef' }
  if (typeof record.sponsored !== 'boolean') return { ok: false, reason: 'missing_sponsored_flag' }
  if (record.sponsored) {
    if (typeof record.sponsor !== 'string' || record.sponsor.length === 0) return { ok: false, reason: 'missing_sponsor_field' }
  } else if (record.sponsor !== null && record.sponsor !== undefined) {
    return { ok: false, reason: 'unexpected_sponsor_field' }
  }
  if (typeof record.basis !== 'string' || record.basis.length === 0) return { ok: false, reason: 'missing_basis_field' }
  if (typeof record.issuedAt !== 'string' || Number.isNaN(Date.parse(record.issuedAt))) return { ok: false, reason: 'missing_or_invalid_issuedAt' }
  if (typeof record.issuer !== 'string' || record.issuer.length === 0) return { ok: false, reason: 'missing_issuer' }

  if (!verifySignature(record.issuer, canonicalBytes(record), signature)) return { ok: false, reason: 'signature_invalid' }
  return { ok: true }
}
