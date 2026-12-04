---
type: Decision
title: "annotate's one unsafeAssert is approved at its file, with its reason word for word"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "A new decision"
  - "Exception to the freeze"
  - "Hold step 1"
recommended: "A new decision"
answer: "A new decision"
supersedes:
  - "explorations/identity/decisions/2026-12-03-annotates-one-claim-is-an-unsafe-assert#the reason written as a placeholder, and no file named"
  - "explorations/ideal-architecture/decisions/2026-12-03-an-approvals-decision-names-the-file-and-the-reason#the identity decision gains a line"
superseded_by:
  - "explorations/identity/decisions/2026-12-03-carry-the-composer-approval-to-its-final-path#the path of the staging composer"
---

Raised by step 1 of [goals/identity](../../../goals/identity/SPEC.md). The assertion law lets a new approval in only
when its ledger entry names an answered decision whose text holds the entry's file path and its exact reason
([the decision names the file and the reason](../../ideal-architecture/decisions/2026-12-03-an-approvals-decision-names-the-file-and-the-reason.md)).
Benjamin approved the claim in
[annotate's one claim is an unsafeAssert](2026-12-03-annotates-one-claim-is-an-unsafe-assert.md), which was written
before the package had a place: it names the experiment's file and writes the reason as `"<reason>"`. He first chose
that this decision gains a line, and the decisions freeze, merged the same day, refuses an edit to an answered
decision's body. He was asked by dialog, with the recommended option first, and chose it.

- Question: how is the approval written, now that the first decision is frozen?
- Answer: "A new decision (Recommended)". This file restates the approval he gave. The one `unsafeAssert` of
  `packages/foundation/modeling/identity-next/src/Identity.ts`, in `annotate`, is approved with one entry in the
  package's `ledgers/unsafe-asserts.json`, count 1, and this reason, word for word:

  "annotate copied the source schema's statics onto Effect's rebuilt schema; a copy of property descriptors is not
  visible to the type-checker."

  The entry names this file as its decision. Nothing else of the first decision changes: the claim, its type
  `Annotated<Schema>` and what `annotate` keeps stay as approved there.
- Rationale: the approval is the same one; only its place and its words are now written where the law reads them,
  and no frozen file is edited. Rejected: "Exception to the freeze" (one named exception on the freeze's first day,
  and its law and tests changed in this step's pull request) and "Hold step 1".
- Reverse: delete the claim and its ledger entry, as the first decision's own reversal says.
- Lands with: step 1 of [goals/identity](../../../goals/identity/PLAN.md).
