---
type: History
title: Access host review
description: Recovery of the interrupted host review and the first edits to authentication, storage and test documentation.
---

# Access host review

At `65aae81d05`, the first reader returned an invalid ballot for
`authChecks.ts` after 73 minutes 52 seconds. The runner rejected the ballot.
The 91 saved batches contained paired verdicts for 550 distinct inventory
items. Resuming on the same revision took 49 minutes 32 seconds and 150
reader calls to cover the remaining 355 items.

All 905 block hashes and verdict pairs matched the receipts. The review
covered 287 source and target files. Of 439 findings, the readers agreed
on 353 and split on 86. There were 73 missing companion directions and
no escalations. The local archive of both logs and receipts has SHA-256
`91b44a41ce4fe6bb66becf21f365675649acd41570caed54b06bd2222c761b25`.

## First edits

Nine host files changed before the branch advanced to `75c66a4af5`.
The edits account for the new profile verification plugin and D1 email
tests. The refusal language documentation follows the call to
`ReaderSettings.preferences`. The delivery comments distinguish sending
a code from handling a delivery failure. The schema descriptions retain
their annotation text, with links in the details and companion tags.

The package checks found unresolved targets including the private
`isSamlAssertion` helper. The route now links to the request source
schema and names the private predicate in code text. The full inventory
needs fresh readings on the edited commit.

## First verification

The similar-code review identified two sign-in configurations. The D1
site permits sign-up according to its policy. The trial disables sign-up
and separates browser sessions from the SCIM directory. The recorded
verdict keeps those configurations separate. Restoring two decision
pointers to their own lines cleared the provenance and pointer checks.

The review on `605a9e501c` stopped after 16 paired batches and one
single reading to correct three review comments. The HTTP overview now
includes the request and reader locale, passkey registration requires a
session, and the Dub lead includes the sign-up event name.

All four required checks passed on `69c0cc69ec`. The resumed review
made 291 calls in 1 hour 53 minutes 43 seconds. Verification matched
290 source and target hashes and 910 block hashes with both verdicts.
The new inventory includes the profile verification and D1 email files.
The previously undocumented encoded test failure now has a declaration
block, replacing the earlier export entry.

Of the 439 original findings, 416 closed under the same identifier,
one identifier changed and 22 remained open. Another 72 findings brought
the total to 94, including 55 splits. No required companion direction
was missing. The local receipt archive has SHA-256
`9a471a73172dc6ad549895330ba0e47b59ee05e721e8715dea80e401c96d5568`.

## Second edits

The next pass addressed 92 findings across 52 files. The checker could
resolve neither the vendored email schema nor the local decoder, so
the operator predicate describes trimming, case conversion and the
treatment of invalid addresses. All seven package checks returned zero
findings. The two third-round splits on the identity and people endpoint
summaries were referred for a decision.

## Endpoint decisions after three rounds

Benjamin chose to document all four identity handlers. The session
handler reads the public session state through `Sessions`. The members
and current actor reads remain documented, and `setLanguage` saves the
actor's choice through `ReaderPreferences`.

For the people group, Benjamin chose to name both exceptions to
`accessHandlers`. The write path comes from `PeopleFounding`. The
optional `HeldDirectoryChanges` service lists, confirms and dismisses
pending changes. Both summaries need fresh independent readings.

## Verification after the agent routes merged

Merging `32c9382bec` kept the agent grant routes available on every
PostgreSQL stage. All 150 changed TypeScript files produced the same Bun
output as the merged main branch. All four required checks passed on
`99a3650335`.

The resumed review took 32 minutes 20 seconds and made 44 reader calls.
It covered 914 items, including the new operator session test. All 291
source and target hashes and 914 block hashes and verdict pairs matched.
No required companion direction was missing. Of the previous 94 findings,
87 cleared and seven remained open. Another 26 were new.

Both readers accepted the identity summary. The people summary now names
both exceptions. One reader also requested a link to the result returned
by `writePath`. This was one of six escalations. The local archive of
receipts and the run log has SHA-256
`87ec21981f53f07c6a2b2a8f2c2c559bd8ce12487f0a562495a08a199b3a0dd4`.

The next edits cover 27 blocks outside the escalations. A separate
package check on this revision reproduced `NotFound` for all three
proposed targets `KnowledgeCredentials`, `scopeFor` and `EmailString`.
Those trial links were removed before committing.

## Six reader decisions

Keep the four identity handlers and both exceptions to the people handler
delegation. Link the write result to `PeopleWritePath`, the test session
header to `actingAsHeader`, the role-bearing operation to
`MembershipAction.CreateMembership.Encoded` and the directory adapter to
`trialDirectoryDatabase`. The package findings check accepted all four
links. The package model alone has no records for the two imported targets.

Explain the read and proposal scopes, the restriction on rulings and the
email comparison directly. Leave out the three links that failed lookup.
The six edits changed only JSDoc and the package reported zero findings.

## Reread at `a042a313a6`

The second run resumed after the first subscription reached its limit.
Both readers covered 917 items, including three new IDs. Verification
matched every verdict pair, every block hash and all 291 source and target
hashes. No required companion direction was missing. Thirty of the 33
previous findings cleared. Three remained open and 13 were new.
The local archive of receipts and both logs has SHA-256
`30addcdbe234a1098a091fb2f2c643c28bde701bae6e413cfd42fb2ec7c2f6a7`.

Both escalations repeated the earlier requests to link `KnowledgeCredentials`
and `EmailString`. The package checker again returned `NotFound` for both.
The next edits apply the existing decision to describe the behavior directly.
They also name the issuer stub in code formatting because the private test
helper has no documentation entry. The other 13 blocks link their collaborators.

## Reread at `fb64cedcaf`

The readers covered the same 917 items. All 291 source and target hashes,
917 block hashes and verdict pairs matched. No required direction was
missing. Thirteen of the previous 16 findings cleared. Three remained
open and the readers raised two more. The local archive of receipts and
the run log has SHA-256
`53a0a5689be66ab5591985e266f751c0eb887530ca136bc586be00272643471d`.

The two escalations again requested the links rejected by the package
checker. The existing decision still applies. The descriptions now explain
what the two credential methods return and how an invalid operator address
compares with identical invalid text. The SSO header describes the stubbed
endpoints and links the plugin configuration because the private issuer
helper has no documentation entry.

The new findings connect the table map to its joins and the configuration
inputs to the constructor. The schema tools and tests supply different
databases. The comment now distinguishes those callers from the Worker.

## Reread at `1cd30b02ec`

Both readers covered the same 917 items. Verification matched 291 source
and target hashes and all 917 block hashes and verdict pairs. No required
direction was missing. Three of the five previous findings cleared.
The two escalations remained and one reader asked for the browser adapter
in the sign-in summary. The local archive of receipts and the run log has
SHA-256 `07be5a6e02756f046ecf7cc51ecfe900bdb27feb327c4684e41327675f4527eb`.

The earlier knowledge link failures came from a stale local index.
Rebuilding the knowledge contract model exposed both `KnowledgeCredentials`
and `scopeFor`. The access host package check then accepted both links.
The rebuilt schema model still excludes the vendored `EmailString`.
The operator comparison therefore gives the import path in code and
explains normalization and rejection directly. The sign-in summary now
links the browser adapter and distinguishes its D1 roster from the other
models on PostgreSQL.

## Reread at `470d3929ef`

Both readers covered the same 917 items. All 291 source and target hashes,
917 block hashes and verdict pairs matched. No required direction was
missing. The credential and browser adapter findings cleared. The local
archive of receipts and the run log has SHA-256
`28627d7462fce42456506d0544f70435e77fd20b8cb867f8332a0045bbfa2e71`.

The readers again requested `EmailString`. A trial link against the refreshed
index still returned `NotFound`. The existing decision to describe the
comparison directly applies. Six calls to the predicate verified whitespace
and case normalization, invalid list entries, a bare domain, a one-letter
suffix and the 254 and 255 character cases.

The new findings concern the private binding's issuer and the directory
write response. The session layer links its binding counterpart. The write
comment gives the method and status test directly and links the capture
operation. The private predicate has no entry in the package target index.
