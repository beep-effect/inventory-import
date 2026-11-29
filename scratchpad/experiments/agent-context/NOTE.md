---
status: open
started: 2026-11-29
template: verify
libraries: 
---

# agent-context

Which shape of "an agent may be acting for the person" does the prover read: an optional second request context, one context that holds the agent, or something else?

Asked by the goal `alchemy-domain-uptake`, move 3, items access-05 and catalog-28
([INVENTORY.md](../../../goals/alchemy-domain-uptake/INVENTORY.md)). The result, with the output lines, is
[research 10](../../../explorations/alchemy-domain/research/10-agent-context-under-the-prover.md) of the
alchemy-domain exploration.

## What is here

| Path | What it is |
| --- | --- |
| `Shared.schema.ts` | the run of an agent, the one event (`agent` an optional key), the one rejection, the ledger's state |
| `shapes/NoAgent.aggregate.ts` | the control: the actor alone |
| `shapes/OptionalSecond.aggregate.ts` | (a) a second request context, read with `Effect.serviceOption` |
| `shapes/AlwaysSecond.aggregate.ts` | (a') a second request context always provided, its value an `Option` of the run |
| `shapes/OptionInActor.aggregate.ts` | (b) one context, an `Option` of the run in its value |
| `shapes/OptionalKeyInActor.aggregate.ts` | (b') one context, the run an optional key of its value |
| `shapes/OptionalKeyKernelRun.aggregate.ts` | (b') with the kernel's `AgentRun` as the run's schema |
| `shapes/FlatInActor.aggregate.ts` | (b'') one context, the agent's name ("" for none) and its cap as two fields |
| `AgentContext.test.ts` | for each: the proof, Verify, four stories, three mutants against both |

Each shape is one aggregate, `Ledger`, with one command, `RecordAsk`, whose `decide` reads who acts, refuses a viewer
and an agent capped at viewer, and records `AskRecorded { by, agent? }`. Three rules: `AViewerChangesNothing`,
`AnAgentActsNoHigherThanItsRole`, `TheRecordNamesWhoActed`.

`bun run scratch:test agent-context` runs it (about 25 seconds); every line of a report quoted in research 10 is one
the test expects word for word. The mutants are written to `mutants/` while it runs and removed by its last test.

## What was found

- (a) is not read: `calls Effect.serviceOption, which the prover has no model for`. Every rule is NotTranslated and
  no path is checked. Its four stories pass, so the model is right and nothing of it is proved.
- The other five are Proved on every rule, 9 paths each (10 for a'), against 3 for the control, and each of the three
  mutants is Violated by name and fails a story.
- (b') changes no `Actor` written today: a value with no `agent` still fits.
