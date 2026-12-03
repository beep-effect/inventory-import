---
type: Decision
title: "a new unsafeAssert approval comes in only when its ledger entry names an answered decision"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts
---

Raised by step 1 of [goals/identity](../../../goals/identity/SPEC.md). Benjamin approved one `unsafeAssert` for the
new identity package by dialog
([annotate's one claim is an unsafeAssert](../../identity/decisions/2026-12-03-annotates-one-claim-is-an-unsafe-assert.md)),
and `assertions:check` refused its ledger entry: "adds an approval or raises its count against base: approvals only
decrease". The law takes a ledger whole as a first proposal only when no `unsafe-asserts.json` exists anywhere at the
base, and since the ledgers were split into one file a package that is never so. Its header and
[docs/laws.md](../../../docs/laws.md) still said a first ledger comes in as a proposal. So no approval he gives
could reach `main` with the check green. He was asked by dialog, with the recommended option first, and chose it.

- Question: how does an `unsafeAssert` entry he has approved get into a ledger?
- Answer: "Law: a decision lets it in (Recommended)". An entry that is new against the base, or whose count is
  raised, passes only when the ledger names for it a decision file that exists with `state: answered`. Every other
  change still only decreases. The fix to the law is its own pull request; step 1 of the identity goal is rebased
  onto it. He merges both.
- Rationale: his recorded answer is the only way in, which is how this approval was given, and the cap on the
  number of calls stays. Rejected: "a new package's first ledger" (what the header said: smaller, but any new
  package could add claims with no decision behind them, in a pull request that merges through the gate); "merge
  step 1 over the red check" (the law stays unable to take any approved entry); "drop the claim" (takes back the
  identity decision).
- Reverse: take the decision reference out of the law, and let a package's first ledger in whole.
- Lands with: the pull request that fixes the assertion law.

Superseded in part, the same day:
[the decision names the file and the reason](2026-12-03-an-approvals-decision-names-the-file-and-the-reason.md): an
answered decision lets an entry in only when its text holds the entry's path and its exact reason.
