// Plants one fault at a time onto one valid signed record and asserts verify() catches every
// single one. A checker is not considered finished until a test proves a deliberately-introduced
// fault actually makes it fail — this file is that proof, not an assertion in prose.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeypair } from '../src/keys.mjs'
import { buildRecord, signRecord } from '../src/record.mjs'
import { verify } from '../src/verify.mjs'

const { privateKey, issuer } = generateKeypair()

const ledger = {
  entries: [{ recommendationRef: 'asin:MUT001', sponsor: 'Acme Vacuum Co', amount: '250.00', currency: 'USD', paidAt: '2026-12-01T00:00:00.000Z' }],
}

function freshValidSigned() {
  const record = buildRecord({
    recommendationRef: 'asin:MUT001',
    sponsored: true,
    sponsor: 'Acme Vacuum Co',
    basis: 'sponsored-placement',
    issuedAt: '2026-12-22T09:00:00.000Z',
    issuer,
  })
  return signRecord(privateKey, record)
}

function clone(signed) {
  return { record: { ...signed.record }, signature: signed.signature }
}

test('sanity: the unmutated record passes', () => {
  assert.equal(verify(freshValidSigned(), ledger).verdict, 'PASS')
})

test('mutation: sponsored flag flipped (with sponsor nulled to stay shape-valid) is caught', () => {
  const signed = clone(freshValidSigned())
  signed.record.sponsored = false
  signed.record.sponsor = null
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
})

test('mutation: sponsor name changed is caught', () => {
  const signed = clone(freshValidSigned())
  signed.record.sponsor = 'Some Other Company'
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'signature_invalid')
})

test('mutation: one signature byte changed is caught', () => {
  const signed = clone(freshValidSigned())
  const last2 = signed.signature.slice(-2)
  signed.signature = signed.signature.slice(0, -2) + (last2 === 'aa' ? 'bb' : 'aa')
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'signature_invalid')
})

test('mutation: a required field deleted is caught, cleanly, without throwing', () => {
  const signed = clone(freshValidSigned())
  delete signed.record.basis
  assert.doesNotThrow(() => verify(signed, ledger))
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'missing_basis_field')
})

test('mutation: timestamp changed breaks the signature and is caught', () => {
  const signed = clone(freshValidSigned())
  signed.record.issuedAt = '2030-01-01T00:00:00.000Z'
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'signature_invalid')
})

test('mutation: record duplicated/reused under a different recommendationRef is caught', () => {
  const signed = clone(freshValidSigned())
  signed.record.recommendationRef = 'asin:MUT002'
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'signature_invalid')
})

test('mutation: an extra, unexpected field added to the record is caught', () => {
  const signed = clone(freshValidSigned())
  signed.record.priority = 'high'
  const result = verify(signed, ledger)
  assert.equal(result.verdict, 'FAIL')
  assert.equal(result.reason, 'signature_invalid')
})

test('all seven mutations fail even when only one is tried at a time, no exceptions', () => {
  const mutators = [
    (r) => { r.sponsored = false; r.sponsor = null },
    (r) => { r.sponsor = 'Some Other Company' },
    (r) => { r.basis = 'highest-rated' },
    (r) => { delete r.issuedAt },
    (r) => { r.issuedAt = '2030-01-01T00:00:00.000Z' },
    (r) => { r.recommendationRef = 'asin:MUT003' },
    (r) => { r.priority = 'high' },
  ]
  for (const mutate of mutators) {
    const signed = clone(freshValidSigned())
    mutate(signed.record)
    const result = verify(signed, ledger)
    assert.equal(result.verdict, 'FAIL', `mutator produced verdict ${result.verdict}, expected FAIL`)
  }
})
