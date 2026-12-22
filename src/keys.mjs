// Ed25519 keys, node:crypto only. An issuer identifier is the literal string "ed25519:" followed
// by the base64url-encoded 32-byte raw public key, not a did:key multicodec: simpler to read in a
// prototype vector file, and the prefix alone is enough to say which algorithm a verifier needs.

import { generateKeyPairSync, sign as cryptoSign, verify as cryptoVerify, createPublicKey, createPrivateKey } from 'node:crypto'

const PREFIX = 'ed25519:'

function rawPublicKeyOf(publicKey) {
  // node:crypto has no raw-key export for Ed25519 before Node 16's KeyObject.export({format:'jwk'});
  // the JWK 'x' field is the raw 32-byte public key, base64url already.
  return publicKey.export({ format: 'jwk' }).x
}

export function generateKeypair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  return { publicKey, privateKey, issuer: PREFIX + rawPublicKeyOf(publicKey) }
}

export function issuerOf(publicKey) {
  return PREFIX + rawPublicKeyOf(publicKey)
}

function publicKeyFromIssuer(issuer) {
  if (typeof issuer !== 'string' || !issuer.startsWith(PREFIX)) throw new Error(`issuer is not an ed25519 key: ${issuer}`)
  const x = issuer.slice(PREFIX.length)
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' })
}

export function sign(privateKey, bytes) {
  return cryptoSign(null, bytes, privateKey).toString('base64url')
}

/** True only if `signatureB64url` verifies over `bytes` under the Ed25519 key named by `issuer`. Never throws: an issuer that is not a well-formed key returns false. */
export function verifySignature(issuer, bytes, signatureB64url) {
  let publicKey
  try {
    publicKey = publicKeyFromIssuer(issuer)
  } catch {
    return false
  }
  try {
    return cryptoVerify(null, bytes, publicKey, Buffer.from(signatureB64url, 'base64url'))
  } catch {
    return false
  }
}

export { createPrivateKey }
