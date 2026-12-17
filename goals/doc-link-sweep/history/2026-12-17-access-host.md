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
