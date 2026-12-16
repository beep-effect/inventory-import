---
type: History
title: Sparse fields in saved review decisions
description: Duplicate codecs in the review package and the hosted checks of draft compatibility.
---

# Saved decision fields

On merged main at `f5b83a78f`, Fallow reported two repeated spans in
`packages/review/src/Draft/values/DecisionFlags.value.ts`. The boolean fields `out` and `kept` repeated
66 tokens. The column lists `accepted` and `reverted` repeated 72 tokens. Each pair shares the same
constructor default, decoding default and rule for leaving an empty field out of a saved draft.
Each field has its own key description. [Workspace scan](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/artifacts/15932081471)

The test-only revision `9d0349078` exercises a saved decision with explicit false, true, empty and
populated fields. It checks the decoded decision, the sparse form written back and a newly constructed
decision. Revision `a7d1198da` shares the two field codecs and supplies each description before the optional-key
transform. Both revisions run the draft format, decision property and stored-key suites, including the
saved draft fixture from before the review package move. [Hosted comparison](https://github.com/beep-effect/inventory-import/actions/runs/47520396967)
