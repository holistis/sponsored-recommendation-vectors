// The one entry point a caller needs: is this signed recommendation-disclosure record both
// correctly signed AND consistent with the independent payment ledger. The signature check
// runs first and short-circuits: a tampered record never reaches the ledger comparison, so a
// forged "not sponsored" claim cannot be waved through by any ledger content.

import { checkRecordWellFormedAndSigned } from './record.mjs'
import { checkAgainstLedger } from './ledger.mjs'

export function verify(signed, ledger) {
  const shapeAndSignature = checkRecordWellFormedAndSigned(signed)
  if (!shapeAndSignature.ok) return { verdict: 'FAIL', reason: shapeAndSignature.reason }

  const ledgerCheck = checkAgainstLedger(signed.record, ledger)
  if (!ledgerCheck.ok) return { verdict: 'FAIL', reason: ledgerCheck.reason }

  return { verdict: 'PASS', reason: 'signature valid, and the record agrees with the independent ledger' }
}
