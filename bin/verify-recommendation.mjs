#!/usr/bin/env node
// Checks one signed recommendation-disclosure record against one payment ledger. The ledger
// decides whether a recommendation was sponsored, never the record itself: see src/ledger.mjs.
//
//   node bin/verify-recommendation.mjs <record.json> <ledger.json>

import { readFileSync } from 'node:fs'
import { verify } from '../src/verify.mjs'

const [recordPath, ledgerPath] = process.argv.slice(2)
if (!recordPath || !ledgerPath) {
  console.log('usage: node bin/verify-recommendation.mjs <record.json> <ledger.json>')
  process.exit(2)
}

const signed = JSON.parse(readFileSync(recordPath, 'utf8'))
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'))
const result = verify(signed, ledger)
console.log(`${result.verdict}  ${result.reason}`)
process.exit(result.verdict === 'PASS' ? 0 : 1)
