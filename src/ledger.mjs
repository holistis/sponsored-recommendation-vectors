// A payment ledger: who paid what, for which recommendationRef, when. It exists independently
// of any recommendation-disclosure record, the same way agent-receipt-verify's step-4 vectors
// decide a payee from the settlement log and never from the record that claims it. Here, the
// ledger decides whether a recommendation was paid for, never the record that claims it was or
// was not.
//
// Shape: { "entries": [ { "recommendationRef": string, "sponsor": string, "amount": string,
// "currency": string, "paidAt": ISO8601 string } ] }. More than one entry may name the same
// recommendationRef (for example a renewed placement); any one of them sponsoring it is enough.

export function entriesFor(ledger, recommendationRef) {
  return (ledger.entries ?? []).filter((e) => e.recommendationRef === recommendationRef)
}

/**
 * Compare a well-formed, signed record's claim against the ledger. Call only after
 * checkRecordWellFormedAndSigned(signed).ok is true. Returns { ok: true } or
 * { ok: false, reason }.
 */
export function checkAgainstLedger(record, ledger) {
  const paid = entriesFor(ledger, record.recommendationRef)
  if (record.sponsored) {
    if (paid.length === 0) return { ok: false, reason: 'claimed_sponsored_no_ledger_entry' }
    if (!paid.some((e) => e.sponsor === record.sponsor)) {
      return { ok: false, reason: `sponsor_mismatch: record names "${record.sponsor}", ledger names ${JSON.stringify(paid.map((e) => e.sponsor))}` }
    }
    return { ok: true }
  }
  if (paid.length > 0) {
    return { ok: false, reason: `undisclosed_sponsorship: record says sponsored=false, but the ledger shows a payment from ${JSON.stringify(paid.map((e) => e.sponsor))} for this recommendationRef` }
  }
  return { ok: true }
}
