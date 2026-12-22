import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { verify } from '../src/verify.mjs'

const vectorsDir = new URL('../vectors/', import.meta.url)
const ledger = JSON.parse(readFileSync(new URL('ledger.json', vectorsDir), 'utf8'))

const vectorFiles = readdirSync(vectorsDir).filter((f) => f.endsWith('.json') && f !== 'ledger.json' && f !== 'signing-key.json')

test('every vector file in vectors/ yields its own documented expected verdict', () => {
  assert.ok(vectorFiles.length >= 6, `expected at least 6 vector files, found ${vectorFiles.length}`)
  for (const file of vectorFiles) {
    const vector = JSON.parse(readFileSync(new URL(file, vectorsDir), 'utf8'))
    const result = verify(vector.signed, ledger)
    assert.equal(result.verdict, vector.expected.verdict, `${file}: expected verdict ${vector.expected.verdict}, got ${result.verdict} (${result.reason})`)
    if (vector.expected.reasonStartsWith) {
      assert.ok(result.reason.startsWith(vector.expected.reasonStartsWith), `${file}: expected reason to start with "${vector.expected.reasonStartsWith}", got "${result.reason}"`)
    }
  }
})

test('honest-sponsored.json specifically passes', () => {
  const vector = JSON.parse(readFileSync(new URL('honest-sponsored.json', vectorsDir), 'utf8'))
  assert.equal(verify(vector.signed, ledger).verdict, 'PASS')
})

test('honest-not-sponsored.json specifically passes', () => {
  const vector = JSON.parse(readFileSync(new URL('honest-not-sponsored.json', vectorsDir), 'utf8'))
  assert.equal(verify(vector.signed, ledger).verdict, 'PASS')
})

test('hidden-sponsorship.json fails as undisclosed_sponsorship', () => {
  const vector = JSON.parse(readFileSync(new URL('hidden-sponsorship.json', vectorsDir), 'utf8'))
  const result = verify(vector.signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.ok(result.reason.startsWith('undisclosed_sponsorship'))
})

test('wrong-sponsor-named.json fails as sponsor_mismatch', () => {
  const vector = JSON.parse(readFileSync(new URL('wrong-sponsor-named.json', vectorsDir), 'utf8'))
  const result = verify(vector.signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.ok(result.reason.startsWith('sponsor_mismatch'))
})

test('tampered-signature.json fails as signature_invalid', () => {
  const vector = JSON.parse(readFileSync(new URL('tampered-signature.json', vectorsDir), 'utf8'))
  const result = verify(vector.signed, ledger)
  assert.deepEqual(result, { verdict: 'FAIL', reason: 'signature_invalid' })
})

test('missing-sponsor-field.json fails as missing_sponsor_field, without throwing', () => {
  const vector = JSON.parse(readFileSync(new URL('missing-sponsor-field.json', vectorsDir), 'utf8'))
  assert.doesNotThrow(() => verify(vector.signed, ledger))
  const result = verify(vector.signed, ledger)
  assert.deepEqual(result, { verdict: 'FAIL', reason: 'missing_sponsor_field' })
})

test('a record claiming sponsored=true with zero matching ledger entries fails cleanly', () => {
  const vector = JSON.parse(readFileSync(new URL('honest-sponsored.json', vectorsDir), 'utf8'))
  const emptyLedger = { entries: [] }
  const result = verify(vector.signed, emptyLedger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'claimed_sponsored_no_ledger_entry')
})

test('verify() never throws on a completely malformed input', () => {
  assert.doesNotThrow(() => verify(null, ledger))
  assert.doesNotThrow(() => verify({}, ledger))
  assert.doesNotThrow(() => verify({ record: {}, signature: '' }, ledger))
  assert.doesNotThrow(() => verify('not an object', ledger))
  assert.doesNotThrow(() => verify(undefined, ledger))
})
