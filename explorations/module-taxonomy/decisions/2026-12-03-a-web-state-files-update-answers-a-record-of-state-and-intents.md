---
type: Decision
title: "a web state file's update answers a record of state and intents"
date: 2026-12-03
state: answered
---

Step 12 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) puts catalog-web's three machines (the draft, the
upload, the item editor) in the one shape of a state file, and the goal's `SPEC.md` left open what `update` answers:
"a record `{ state, intents }`, which keeps the draft a rename, or a tuple". Today the draft machine answers
`Stepped { draft, effects }`: `Stepped` is named in 10 files and `.effects` is read 50 times in 9 files, for example
`export class Stepped extends S.Opaque<Stepped, ...>()(` in `packages/catalog/web/src/Draft.state.ts`. The upload and
the item editor get an `update` for the first time in this step. Asked by dialog on 2026-12-03, the recommended
option first; the recommended option was chosen.

- Question: what does a web state file's `update` answer?
- Answer: "Record { state, intents } (Recommended)".
- Rationale: the draft stays a rename (`draft` to `state`, `effects` to `intents`), the constructor's default for the
  list keeps working, and the upload and item-editor machines are written once in the same form. Rejected: "Tuple
  [State, Intents]" (matches beep-effect, but the 50 reads and every `Stepped.make` are rewritten by position and the
  default is lost); "Keep draft's, new ones differ" (one package with two answer shapes, and names that disagree with
  `State` and `Intent`).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 12, the machines' pull requests.
- Reverse: rename the two fields back, or rewrite the reads by position for a tuple. Nothing stored or shown changes.
