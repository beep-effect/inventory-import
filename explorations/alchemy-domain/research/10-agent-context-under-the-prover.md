---
type: Research
title: The agent's context under the prover
description: A scratchpad trial, run on 2026-11-29 at the installed pin 449ba5c, of how a decide can know that an agent acts for the person so that Prove and Verify read it. An optional second request context read with Effect.serviceOption is not read at all; an agent held as an optional key of the one Actor context is proved with and without an agent, and is the shape proposed for items access-05 and catalog-28 of the uptake goal.
---

# The agent's context under the prover

Items access-05 and catalog-28 of the uptake goal
([INVENTORY.md](../../../goals/alchemy-domain-uptake/INVENTORY.md)) both wait on "a scratchpad proof that the prover
reads an optional second request context" ([research 09](09-move-3-against-the-code.md), the L1 table and "Design
points that are not his"). This is that trial. It changed nothing under `packages/` or `apps/`. Its code is
`scratchpad/experiments/agent-context/`, and `bun run scratch:test agent-context` runs it in about 25 seconds.

The library is `@alchemy.run/domain` `2.0.0-beta.87-449ba5c` with the repository's five patches
(`packages/patches/alchemy-domain/`). `vendor/alchemy/README.md` names `449ba5c` as the pin since 2026-11-29, so it
is newer than the commit [research 08](08-the-library-at-e1c3e6d.md) was read at.

## The answer

**An optional second request context, read with `Effect.serviceOption`, is not read by the prover.** The model runs
correctly on the memory host, and nothing of it is proved: every rule comes back NotTranslated.

**The shape that works with the least change is one context: the model's `Actor` gains the run as an optional key.**

```ts
export const Actor = S.Struct({
  organizationId: IdText,
  memberId: IdText,
  role: Role,
  agent: S.optionalKey(AgentRun)
})
```

A `decide` reads it from the actor it already yields, as one condition with the role check:

```ts
const actor = yield* CurrentActor
if (actor.role === "viewer" || (actor.agent !== undefined && actor.agent.maxRole === "viewer")) {
  return yield* NotPermitted.make({ required: "editor" })
}
```

The proof then covers the person alone and the agent acting, a mutant that drops the cap is Violated by name, and no
`Actor` value written today has to change.

## What was tried

One aggregate, `Ledger`, with one command, `RecordAsk`. Its `decide` reads who acts, refuses a viewer and an agent
capped at viewer with `NotPermitted`, and records `AskRecorded { by, agent? }`: `agent` is an optional key, left out
when a person acts alone. Three rules, each a transition that reads the context as `decide` does:

- `AViewerChangesNothing`: the actor is not a viewer.
- `AnAgentActsNoHigherThanItsRole`: no agent acts, or its cap is not viewer.
- `TheRecordNamesWhoActed`: every event names the member, and names the agent exactly when one acts.

The same model was written seven times, the files of `shapes/`:

| File | Shape |
| --- | --- |
| `NoAgent` | The control: the actor alone, no agent anywhere |
| `OptionalSecond` | (a) A second context `CurrentAgent`, provided only when an agent acts, read with `Effect.serviceOption` |
| `AlwaysSecond` | (a') A second context always provided, its value `S.Option(Run)`; the session's middleware provides both |
| `OptionInActor` | (b) One context; `Actor` holds `agent: S.Option(Run)` |
| `OptionalKeyInActor` | (b') One context; `Actor` holds `agent: S.optionalKey(Run)` |
| `OptionalKeyKernelRun` | (b') with the kernel's own `AgentRun` (`packages/kernel/src/AgentRun.schema.ts`) as the schema |
| `FlatInActor` | (b'') One context; `Actor` holds `agent: IdText` ("" for none) and `agentMaxRole: Role`: catalog-28's (b) |

For each shape the test runs `Prove.report`, `Verify.aggregate`, four stories on the memory host (a person alone, an
agent for them, an agent capped at viewer, a viewer) and three mutants, each held against the proof and against a
story:

- **the cap removed**: the agent's half of the condition taken out of `decide`;
- **the agent never named**: the event records `by` alone, whoever acts;
- **an agent named when alone**: the event names an agent when none acts.

A mutant is the shape's own file with one expression replaced, written beside the shapes while the test runs and
removed after. They are hand-made: the repository's mutant runner (`beep-cli mutants`) was not used.

## What ran

Every line below is one the test expects word for word (`AgentContext.test.ts`). A rule's word is the verdict's own
tag.

### All seven type-check

`bun run scratch:check`: "the scratchpad's configuration and 4 experiments pass the type-checker and the Effect
diagnostics". Shape (a) type-checks because `Effect.serviceOption` asks for no service; a `decide` that yielded an
optional `CurrentAgent` directly would not, since a `decide` may only require what its command's middleware provides
(`node_modules/@alchemy.run/domain/src/Aggregate.ts:110-122`).

### The control

```
Proved  AViewerChangesNothing  (3 paths)
Proved  TheRecordNamesWhoActed  (3 paths)
RecordAsk: 3 paths, accepted true
compared with the real code on 3 paths, 0 differ
```

### (a) An optional second context: not read

```
NotTranslated  AViewerChangesNothing  (1 paths)
NotTranslated  AnAgentActsNoHigherThanItsRole  (1 paths)
NotTranslated  TheRecordNamesWhoActed  (1 paths)
RecordAsk: 1 paths, accepted undefined
compared with the real code on 0 paths, 0 differ
```

The rendered report says why, at the line of `decide` that asks:

```
✗ RecordAsk: not supported
    calls Effect.serviceOption, which the prover has no model for
```

`Verify.aggregate` fails. The four stories pass, with and without an agent, so the library does capture a second
context only when it is present (`node_modules/@alchemy.run/domain/src/RequestContext.ts:93-100`) and restore it for
`decide`. All three mutants leave the proof's lines exactly as above: the proof sees none of them. Each fails its
story.

The reason is in the source. The prover reads `yield*` on a request context's tag as an input of the command, made
once for the run from the tag's schema (`node_modules/@alchemy.run/domain/src/Prove/internal/Interpreter.ts:1526-1544`).
It has no notion of a context that is absent: the functions of `effect/Effect` it models are listed in
`node_modules/@alchemy.run/domain/src/Prove/internal/Library.ts:989-1061`, and `serviceOption` is not among them, so
the call ends at `Library.ts:1675`.

### The five shapes that are read

Each is Proved on all three rules, `Verify.aggregate` succeeds, the four stories pass, and each mutant is both
Violated by the rule that names it and failed by a story.

| Shape | Paths | The cap removed | The agent never named | An agent named when alone |
| --- | --- | --- | --- | --- |
| (a') `AlwaysSecond` | 10 | Violated `AnAgentActsNoHigherThanItsRole` | Violated `TheRecordNamesWhoActed` | Violated `TheRecordNamesWhoActed` |
| (b) `OptionInActor` | 9 | the same | the same | the same |
| (b') `OptionalKeyInActor` | 9 | the same | the same | the same |
| (b') `OptionalKeyKernelRun` | 9 | the same | the same | the same |
| (b'') `FlatInActor` | 9 | the same | the same | the same |

For (b'), as the test expects it:

```
Proved  AViewerChangesNothing  (9 paths)
Proved  AnAgentActsNoHigherThanItsRole  (9 paths)
Proved  TheRecordNamesWhoActed  (9 paths)
RecordAsk: 9 paths, accepted true
compared with the real code on 9 paths, 0 differ
```

and with the cap removed: `Violated  AnAgentActsNoHigherThanItsRole  (9 paths)`.

That the proof covers both the path with an agent and the path without rests on three things: the third mutant
breaks only the path without an agent and is Violated; the first two break only the path with one and are Violated;
and the prover's reading agreed with the real `decide` on inputs picked for all 9 paths.

With the kernel's `AgentRun` as the schema the result is the same, and `report.unread` is empty, although the run's
name is a `DisplayName` with a pattern. The prover took the schema from another package inside a context declared
in the model's own file.

## Which shape access-05 should take, and why

**(b'): `agent: S.optionalKey(AgentRun)` on the model's `Actor`, in `Actor/Actor.context.ts`.** No
`Actor/Agent.context.ts` and no `CurrentAgent` request context in the model.

- **It is proved.** (a), the shape access-05 describes today, is the one shape of the six that is not.
- **Nothing written today changes.** An `Actor` with no `agent` still fits the schema, so every `Actor` in the
  model's stories, its Api tests and `test/session.ts` type-checks as it stands. (b) and (b'') add a field to each of
  them: about 40 lines write an `Actor` today.
- **A story needs no second step.** `Story.when` is refused by the type-checker until every service its command's
  middleware provides has a `Story.provide` before it (`node_modules/@alchemy.run/domain/src/Story.ts:269-271`).
  Under (a') that is a second `provide` before every `when` of every story, and a policy, a saga and a scheduled
  command would each have to provide "no agent" too.
- **The agent cannot be provided without the person.** It is part of the one value the session gives, captured once.
- **It is the form decision 35 asks of a new field**: an optional key.
- **Nothing meaningless can be written.** (b'') holds a cap when no agent acts.

It costs paths. The control has 3 and every shape that reads an agent has 9 or 10, with the condition written as
one `if`. Catalog-28 expected a doubling; on this `decide` it is three times. Catalog-28 counts 15 places where the
catalog's `decide`s ask the role, so `Prove.report(Import)` and `Prove.decision` on each of the four decisions have
to be run, and their path counts stated, before the check is merged there.

### What this changes in the two items

Not edited here; for whoever builds them.

- **access-05**, "Becomes": `class CurrentAgent extends Domain.RequestContext…` and
  `Effect.serviceOption(CurrentAgent)` go. `Actor` gains `agent`; `RecordSuggestion`'s `decide` reads `actor.agent`;
  the code that sends the command provides `CurrentActor` with the run in it. Its "Fails without it" story becomes
  one `Story.provide(CurrentActor, { …dana, agent: suggester })`. Its "Blocked by" line "whether the prover reads
  `Effect.serviceOption` of a request context is not known" is answered: it does not.
- **catalog-28**, "Becomes": of its three shapes, (a) as written is not read; (b) is read and (b') is the lighter
  form of it; (c), the provider lowering `role`, was not run, since it gives the prover nothing to read.
- A rule named for the agent (`AnAgentActsNoHigherThanItsRole`) was added beside `AViewerChangesNothing`, not folded
  into it, so a counterexample names which of the two broke.

## What was not tried

- **A Decision.** Only an aggregate's command was proved. The catalog's four decisions each ask the role too, and
  are proved by `Prove.decision`.
- **The catalog's own model.** No path count for `Import` or a decision with the agent read; no lock.
- **`Verify.report` on a model** with `apis`, a lock and the search: only `Verify.aggregate`.
- **A served call.** No Api in process, no middleware, so not whether an `Actor` with the key travels through
  `clientInProcess`, and nothing on Durable Objects. The stories show capture and restore on the memory host only.
- **Who sets the key.** The kernel's `asAgent` provides the kernel's `CurrentAgent`, which the model does not read.
  A wrapper in the model that provides `CurrentActor` with the run in it was not written.
- **A missing context under (a').** What a command sent with no `CurrentAgent` does at run time was not run.
- **`predict`**, a view's `validate`, a policy or a saga reading the agent.
- **`toToolkit` inside `asAgent`** (catalog-28's last "Blocked by" line).
- **The repository's mutant runner.**
- **A whole request context declared in another package** (research 09 reports the limit lifted, tests-42): here
  only the context's schema came from another package.

## For Benjamin

Nothing in this trial is his to decide: the shape is a design point ([research 09](09-move-3-against-the-code.md),
"Design points that are not his"). One thing he may want to know: shape (a) could be made provable only by teaching
the prover `Effect.serviceOption`, which would be a sixth patch to the library. None was written, and (b') makes it
unnecessary.
