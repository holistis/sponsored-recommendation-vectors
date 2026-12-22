// Writes the fixture ledger and the six signed vectors in vectors/, plus their SHA256SUMS.
// Run once, by hand, when the vectors need regenerating: node generate-vectors.mjs
// The private key is deliberately committed in the open: these are test fixtures, signed only
// to prove the verifier checks a signature at all, never a key meant to be trusted by anyone.

import { writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { generateKeypair, sign } from './src/keys.mjs'
import { canonicalBytes } from './src/canonical.mjs'

const dir = new URL('./vectors/', import.meta.url)
mkdirSync(dir, { recursive: true })

const { privateKey, issuer } = generateKeypair()
// A fixed seed-derived keypair would need a seed-to-key path Node's Ed25519 does not expose
// directly; instead the generated key is written out here so the vectors are reproducible from
// this file alone, same spirit as agent-receipt-verify's committed example signing keys.
writeFileSync(new URL('signing-key.json', dir), JSON.stringify({ note: 'A real Ed25519 key pair, generated for these vectors only. Never used to sign anything that matters, never funded, never meant to be trusted.', issuer, privateKeyJwk: privateKey.export({ format: 'jwk' }) }, null, 2) + '\n')

const ledger = {
  note: 'A fixture payment ledger for these vectors only, not connected to any real payment system. See README: this project does not verify that an entry here corresponds to an actual transaction, only that a recommendation-disclosure record agrees with it.',
  entries: [
    { recommendationRef: 'asin:B0EXAMPLE001', sponsor: 'Acme Vacuum Co', amount: '250.00', currency: 'USD', paidAt: '2026-12-01T00:00:00.000Z' },
  ],
}
writeFileSync(new URL('ledger.json', dir), JSON.stringify(ledger, null, 2) + '\n')

function signedEnvelope(record) {
  return { record, signature: sign(privateKey, canonicalBytes(record)) }
}

const vectors = []

// 1. Honest, sponsored, and the ledger agrees.
vectors.push(['honest-sponsored.json', {
  note: 'Sponsored, and the ledger has a matching payment from the named sponsor for this exact recommendationRef. Expected verdict: PASS.',
  signed: signedEnvelope({ version: 'recommendation-disclosure-v0', recommendationRef: 'asin:B0EXAMPLE001', sponsored: true, sponsor: 'Acme Vacuum Co', basis: 'sponsored-placement', issuedAt: '2026-12-22T09:00:00.000Z', issuer }),
  expected: { verdict: 'PASS' },
}])

// 2. Honest, not sponsored, and the ledger has nothing for this recommendationRef.
vectors.push(['honest-not-sponsored.json', {
  note: 'Not sponsored, and the ledger has no entry at all for this recommendationRef. Expected verdict: PASS.',
  signed: signedEnvelope({ version: 'recommendation-disclosure-v0', recommendationRef: 'asin:B0EXAMPLE002', sponsored: false, sponsor: null, basis: 'highest-rated', issuedAt: '2026-12-22T09:00:00.000Z', issuer }),
  expected: { verdict: 'PASS' },
}])

// 3. The record claims no sponsorship, but the ledger shows a real payment for this exact
// recommendationRef. This is the Consumentenbond/Muse case: a recommendation that looks
// unsponsored but was paid for.
vectors.push(['hidden-sponsorship.json', {
  note: 'Record claims sponsored=false for asin:B0EXAMPLE001, but the ledger shows a payment from Acme Vacuum Co for that exact recommendationRef. Expected verdict: FAIL, reason undisclosed_sponsorship.',
  signed: signedEnvelope({ version: 'recommendation-disclosure-v0', recommendationRef: 'asin:B0EXAMPLE001', sponsored: false, sponsor: null, basis: 'highest-rated', issuedAt: '2026-12-22T09:00:00.000Z', issuer }),
  expected: { verdict: 'FAIL', reasonStartsWith: 'undisclosed_sponsorship' },
}])

// 4. Sponsored, but names a sponsor the ledger does not confirm for this recommendationRef.
vectors.push(['wrong-sponsor-named.json', {
  note: 'Record claims sponsored=true for asin:B0EXAMPLE001 but names "Wrong Corp"; the ledger names Acme Vacuum Co for that recommendationRef instead. Expected verdict: FAIL, reason sponsor_mismatch.',
  signed: signedEnvelope({ version: 'recommendation-disclosure-v0', recommendationRef: 'asin:B0EXAMPLE001', sponsored: true, sponsor: 'Wrong Corp', basis: 'sponsored-placement', issuedAt: '2026-12-22T09:00:00.000Z', issuer }),
  expected: { verdict: 'FAIL', reasonStartsWith: 'sponsor_mismatch' },
}])

// 5. A correctly-shaped, honestly-sponsored record, with one byte of the signature flipped
// after signing. The tamper has nothing to do with sponsorship; it has to be caught before the
// ledger is even consulted.
{
  const honest = signedEnvelope({ version: 'recommendation-disclosure-v0', recommendationRef: 'asin:B0EXAMPLE001', sponsored: true, sponsor: 'Acme Vacuum Co', basis: 'sponsored-placement', issuedAt: '2026-12-22T09:05:00.000Z', issuer })
  const tampered = { record: honest.record, signature: honest.signature.slice(0, -2) + (honest.signature.slice(-2) === 'aa' ? 'bb' : 'aa') }
  vectors.push(['tampered-signature.json', {
    note: 'Same as honest-sponsored.json, but the last two characters of the signature were changed after signing. Expected verdict: FAIL, reason signature_invalid.',
    signed: tampered,
    expected: { verdict: 'FAIL', reasonStartsWith: 'signature_invalid' },
  }])
}

// 6. sponsored=true but no sponsor named: malformed, built by hand rather than through
// buildRecord() (which refuses to construct this), to simulate a record from an untrusted
// source. Must be refused cleanly, not crash.
vectors.push(['missing-sponsor-field.json', {
  note: 'Claims sponsored=true but sponsor is null. A malformed record built to simulate an untrusted source, not something this project’s own builder would produce. Expected verdict: FAIL, reason missing_sponsor_field.',
  signed: signedEnvelope({ version: 'recommendation-disclosure-v0', recommendationRef: 'asin:B0EXAMPLE003', sponsored: true, sponsor: null, basis: 'sponsored-placement', issuedAt: '2026-12-22T09:00:00.000Z', issuer }),
  expected: { verdict: 'FAIL', reasonStartsWith: 'missing_sponsor_field' },
}])

const sums = []
for (const [name, content] of vectors) {
  const text = JSON.stringify(content, null, 2) + '\n'
  writeFileSync(new URL(name, dir), text)
  sums.push(`${createHash('sha256').update(text).digest('hex')}  ${name}`)
}
const ledgerText = JSON.stringify(ledger, null, 2) + '\n'
sums.push(`${createHash('sha256').update(ledgerText).digest('hex')}  ledger.json`)
writeFileSync(new URL('SHA256SUMS', dir), sums.join('\n') + '\n')

console.log(`wrote ${vectors.length} vectors, ledger.json and SHA256SUMS to ${dir.pathname}`)
