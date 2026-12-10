---
status: open
started: 2026-12-09
template: probe
libraries:
---

# protocol-replay

Does a Quint model of the confirm writer and the take-back walk across requests, replayed on the real sagas, catch a break Verify cannot see?

Trial 1 of the verification ladder. The report is
`explorations/verification-ladder/research/02-trial-1-a-quint-model-replayed-on-the-writer.md`.

## What was tried

- `model/confirmWalk.qnt`: the writer (`CreateItems`, started by `WriteOnConfirm`) and the walk (`TakeBackItems`,
  started by `TakeBackItemsOnTakenBack`) of one import of two items, across requests: two presses, `ItemRows` held
  behind the items, an edit, a take-back, and each saga run again. Four rules; six instances with planted breaks.
- Checked with `quint verify --backend=tlc --main=<instance> --invariant=<rule> model/confirmWalk.qnt`. Quint 0.35.0
  from npm, outside the repository; TLC and Apalache need a JVM (Temurin 21.0.13 through `mise`).
- `traces/`: 80 traces of `asCoded`, written by
  `quint run --main=asCoded --mbt --max-samples=80 --n-traces=80 --max-steps=12 --seed=0x7472696131 --invariant=allRules --out-itf='traces/trace{seq}.itf.json' model/confirmWalk.qnt`,
  then `bun run format -- scratchpad/experiments/protocol-replay` (the formatter rewrites the JSON).
- `ProtocolReplay.ts` and its test: each trace replayed on `Catalog.layer(CatalogHandlers)` on the memory host, what
  is stored compared with the model after each step.

## What was found

- The model as coded holds all four rules over 229 states. Each targeted break fails; the writer's guard and the
  item's command id each hold the rules alone.
- The replay found a mistake in the model on its first full run (the writer's wait), not in the code.
- With the piece's wait on `ItemRows` taken out of `CreateItems`, 39 of 80 traces fail; out of `TakeBackItems`, 19 of
  80. With the code as it is, all 80 pass in about 6 seconds.
