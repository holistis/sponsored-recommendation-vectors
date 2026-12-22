# sponsored-recommendation-vectors

A prototype record format and verifier for one narrow question: does an AI
recommendation's sponsorship disclosure match an independent payment ledger.

## Why

Consumentenbond reported on Meta's "Muse" product-recommendation assistant and
the question of whether a recommendation it makes is disclosed as sponsored
when money changed hands for it. There is no existing technical standard that
answers that question for AI-generated recommendations specifically. The EU
Digital Fairness Act, which would touch this, is still a draft. In the US,
commentary on FTC disclosure rules names a gap for AI-mediated endorsements
without resolving it. This project does not claim to close that gap. It is a
small, concrete answer to one part of it: given a signed claim from an agent
("this recommendation was/was not sponsored, by X") and a record of actual
payments, can a verifier catch the cases where the claim and the payments
disagree.

## The core idea: the ledger decides, never the record

A signed record is a statement by an interested party — the same agent, or
the same company, that made the recommendation. Checking only its signature
proves who said it, not whether it is true. So this verifier never trusts the
record's own `sponsored`/`sponsor` fields by themselves. It checks them
against a second, independent source: a payment ledger that exists on its
own, with its own entries, and was not produced by whoever signed the record.
If the two disagree, the ledger wins and the record fails. This mirrors the
same principle used for payee verification in
[agent-receipt-verify](https://github.com/holistis/agent-receipt-verify)'s
ERC-8004 step-4 vectors, where a claimed payee is only trusted once checked
against the real settlement log, applied here to a different domain.

## The record format

```jsonc
{
  "record": {
    "version": "recommendation-disclosure-v0",
    "recommendationRef": "asin:B0EXAMPLE001",   // what was recommended
    "sponsored": true,                           // was this paid placement
    "sponsor": "Acme Vacuum Co",                 // required iff sponsored, else null
    "basis": "sponsored-placement",              // why this was recommended
    "issuedAt": "2026-12-22T09:00:00.000Z",
    "issuer": "ed25519:MCoOuZR1BKxAc1CpNXE9C7DHyRpFHNPw18IwmpTwCuc"
  },
  "signature": "fsNmD2NbA4Iyfbz7CYk-8-Oz7h0TCqdj8UlNN5m85x3YvNZgwGqR4CoqJaM1nYIUz1iXLnrwLzApYuUo6MD-AQ"
}
```

The signature is Ed25519, over the canonical JSON bytes of `record` (sorted
keys, no whitespace; see `src/canonical.mjs` — this is not a full RFC 8785
implementation, it does not need to be, since every field here is a string, a
boolean, or null). The `issuer` is the literal string `ed25519:` followed by
the base64url-encoded 32-byte raw public key, not a `did:key` multicodec:
simpler to read in a vector file, and `node:crypto` has no raw-key export for
Ed25519, so it is produced via JWK export instead (`src/keys.mjs`).

The independent payment ledger is a separate file (`vectors/ledger.json`):

```jsonc
{
  "entries": [
    { "recommendationRef": "asin:B0EXAMPLE001", "sponsor": "Acme Vacuum Co",
      "amount": "250.00", "currency": "USD", "paidAt": "2026-12-01T00:00:00.000Z" }
  ]
}
```

## Run it

```sh
npm test
node bin/verify-recommendation.mjs <record.json> <ledger.json>
```

The CLI takes one signed record (a bare `{ record, signature }` object, not a
vector wrapper) and one ledger file, and prints `PASS`/`FAIL` plus a reason,
exiting 0 on PASS and 1 on FAIL. No dependencies beyond Node's standard
library and `node:crypto`.

## Test vectors

`vectors/` holds a shared `ledger.json` and six signed vectors, each wrapped
as `{ note, signed, expected }`:

| File | Claim | Ledger | Verdict |
|---|---|---|---|
| `honest-sponsored.json` | sponsored, names Acme Vacuum Co | matching entry | PASS |
| `honest-not-sponsored.json` | not sponsored | no entry for this ref | PASS |
| `hidden-sponsorship.json` | not sponsored | ledger shows a payment for this exact ref | FAIL, `undisclosed_sponsorship` |
| `wrong-sponsor-named.json` | sponsored, names "Wrong Corp" | entry names Acme Vacuum Co | FAIL, `sponsor_mismatch` |
| `tampered-signature.json` | honest claim, signature byte changed after signing | — | FAIL, `signature_invalid` |
| `missing-sponsor-field.json` | sponsored, but no sponsor named | — | FAIL, `missing_sponsor_field` |

`vectors/SHA256SUMS` fixes the exact bytes. `vectors/signing-key.json` holds
the Ed25519 key pair these vectors were signed with, written out in the open
on purpose: it is a fixture key, never used for anything that matters, never
meant to be trusted by anyone, and committing it is what makes the vectors
reproducible from `generate-vectors.mjs` alone.

A record claiming `sponsored: true` against a ledger with zero matching
entries (as opposed to one naming a different sponsor) is its own case,
`claimed_sponsored_no_ledger_entry`, covered in `test/verify.test.mjs` rather
than as a numbered vector file.

## Tests

`test/verify.test.mjs` runs every vector file through `verify()` and checks
it against its own documented expected verdict. `test/mutation.test.mjs`
takes one valid signed record and, one at a time, plants: the sponsored flag
flipped, the sponsor name changed, one signature byte changed, a required
field deleted, the timestamp changed, the record reused under a different
`recommendationRef`, and an extra unexpected field added. It asserts
`verify()` returns `FAIL` for every one of those, with no exceptions thrown.
As of this writing, `npm test` runs 18 cases, all passing, covering both
files.

## What this does not show

- **Not that the recommendation was fair or good.** This only checks whether
  a sponsorship claim matches an independent ledger. A recommendation can
  pass this check and still be a bad or biased recommendation for reasons
  that have nothing to do with payment.
- **Not an existing industry standard.** The record schema, the
  `recommendation-disclosure-v0` format, and the verification rules are this
  project's own design, written for this prototype. They are not an
  implementation of the EU Digital Fairness Act (still a draft), any FTC
  rule, or any published interoperability spec.
- **The ledger is a fixture, not a real payment system.** `vectors/ledger.json`
  is a plain JSON file written for these vectors. Nothing here connects it to
  an actual payment processor, ad-exchange log, or on-chain settlement. In a
  real deployment, "the ledger" would need to be a record a verifier can
  actually trust came from the money side, not just another file an
  interested party could edit.
- **Signature verification is not fraud detection.** A party that is willing
  to lie can simply sign a false claim correctly; this verifier catches that
  only when the independent ledger disagrees with it, never from the
  signature alone.
