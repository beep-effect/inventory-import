---
type: History
title: Optimistic writes in the client
description: Client coverage, complexity and behavior checks for an optimistic write that settles after a session change.
---

# Optimistic writes

The full client package suite on `a4b451531` measured `run` at 24 cyclomatic and 28 cognitive, with 93.2% coverage and a measured CRAP score of 24.2. It was the only function above the complexity limits in the client source report. The optimistic write implementation and its tests were unchanged between that revision and this batch's base, `451752d84`. [Client report and coverage](https://github.com/beep-effect/inventory-import/actions/runs/47506972669/artifacts/15927518128).

The write records the server's answer for each press before reconciling the reads after the last outstanding press. A response that belongs to a previous organization removes that press's change and leaves the current organization's screen alone. The new regression case covers a refusal after a switch when the caller normally handles refusals and asks for a fresh read. Existing cases cover overlapping edits, rollback, server reconciliation and interruption when the registry closes.

The hosted comparison ran the client package suite and collected Istanbul coverage against each source revision.
On `451752d84`, 204 tests passed and `run` measured 24 cyclomatic, 28 cognitive and 24.2 CRAP at 93.2% coverage.
On `dfa5f29c3`, 205 tests passed and `run` measured 5 cyclomatic, 4 cognitive and 5.0 CRAP at 94.1% coverage.
Both extracted decisions reached 100% coverage. `recordAnswer` measured 7 cyclomatic and 7 cognitive, and
`reconcile` measured 7 cyclomatic and 5 cognitive. [Before](https://github.com/beep-effect/inventory-import/actions/runs/47508801711/artifacts/15927639904) and [after](https://github.com/beep-effect/inventory-import/actions/runs/47508801711/artifacts/15927364504).
