---
type: Decision
title: "the UI layers' batch of kinds: no new kind, more holders, the one-off endings renamed, the kit's files take endings"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

Raised by the decision of the same day that `internal/` is no exemption in a UI package: every UI file then needs a
kind its layer may hold. A registry change is Benjamin's, one batch per family (decision 17). Read from
`Kinds.schema.ts` that day: `web` holds `screen`, `atoms`, `runtime`, `form`, `state`, `rules` and `data`; `component`
is held by `review`, `app` and `library`; `value` by the contract and the domain; `browser` by `client` and `app`;
`hook` by `driver` and `review`. Under `internal/` sit six `.adapter.ts` files (a host's kind) and one each of
`.worker.ts`, `.decode.ts` and `.codec.ts` (no kind). Asked by dialog, the recommended option first. He chose the
recommended option.

- Question: which batch of kinds for the UI layers?
- Answer: "The full batch, no new kind (Recommended)":

  | Kind | Joins | What the law reads |
  | --- | --- | --- |
  | `component` | `web` | components only, each named `<Stem>` or starting with it |
  | `value` | `web`, `review`, `library` | one schema, exported under the file's stem, under `values/` |
  | `browser` | `web`, `review`, `library` | a browser API as calls that answer an Option or an Effect |
  | `hook` | `web`, `library` | `use<X>` functions only |
  | `runtime` | `review`, `library` | the atom runtime |
  | `data` | `library` | a table of constants |
  | `main` | `web` | an entry: the spreadsheet reader's worker |

  The one-off endings are renamed to existing kinds (`dataTable.adapter.ts` to `DataTable.rules.ts`,
  `dom.adapter.ts` to a `.browser.ts`, `reader.worker.ts` to `Reader.main.ts`, `Session.decode.ts` and
  `FontFamily.codec.ts` to `.rules.ts`). The kit's seven files named for their module take endings
  (`Dates.rules.ts`, `Json.rules.ts`, `SaveFile.browser.ts`; `Theme.tsx` splits into a component, atoms, a hook and
  a value). Each row gets the sentence a law checks, as decision 25e asks.
- Rationale: a file's ending then says what the file holds in every UI package, and no ending is used once.
  Rejected: "The batch, but decision 29 stands" (the kit stays the one UI package where a file may carry no kind,
  and `Theme.tsx` keeps atoms, a provider and a hook together); "Only the web layer's rows now" (two or three
  batches where decision 17 asks for one).
- Changes: the second half of decision 29 (a kit file named for its module, with no ending) and the holders of
  decision 26's rows. The exact new name of each file is settled by the goal's census, not here.
- Corrected the same day, after the dry run read the files: `Session.decode.ts` and `FontFamily.codec.ts` export
  functions, so they are rules and not values, as he was first shown; the DOM helpers and the kit's `PageRuntime.ts`
  go to the new foundation package and do not stay in the kit. The rows of the table are as he chose them.
- Found by the dry run, and answered on 2026-11-30: the `app` layer held neither `value` nor `hook`;
  [it holds both](2026-11-30-the-app-layer-holds-value-and-hook.md).
- No words kind: a table of words is `data` and a function that builds a sentence is `rules`, as
  module-kinds-everywhere step 7 left it.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: take the layers out of each row and restore decision 29's clause.
