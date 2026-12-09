---
type: Research
title: "Domain design"
description: "The design of packages/knowledge/domain: every file by its module kind, the WorkItem aggregate, its commands, events, rejections and named rules, the reads, ports, schema sketches and the proofs."
---

# Domain design

This document designs `@inventory/knowledge-domain` in `packages/knowledge/domain`, the package goal 1 builds test
first ([D03]). It uses the names of [the spine](00-spine.md) and does not restate its tables: the fields of each
record are in [the entity model](04-entity-model-and-data-dictionary.md), the words in
[the taxonomy](05-taxonomy-and-words.md), the order of the tests in [the plan](06-build-vendor-and-phased-plan.md),
and where it runs in [the architecture](01-architecture.md).

The pattern is the catalog domain, `packages/catalog/domain`, read on 2026-12-09. Claim ids such as `[opus-7]` are
report 07's checked verdicts ([R07], section 8). Code below is a sketch: it shows the shape and the block, and was
not type-checked.

## 1. The package

| Fact | Value | Source |
| --- | --- | --- |
| Name | `@inventory/knowledge-domain` | [D03] |
| Made by | `bun run beep create-package knowledge --family context --layer domain` | [opus-24+opus-25] |
| Starts with | eight files, depending on `@beep/identity` and `effect` | [opus-24+opus-25] |
| Library | `@alchemy.run/domain` 2.0.0-beta.88-bd9d55b, Effect 4.2.1, nothing new vendored | [grok-41+opus-2], [grok-38b] |
| Contract beside it | `@inventory/knowledge-contract`, goal 1 | spine, "The packages" |
| Host | `@inventory/knowledge-host`, goal 2 | spine |

Why a contract package at all: only a contract exports `.id.ts` files, and a domain may not hold `.catalog.ts`
files, the words for the cases of a schema ([`docs/map.md:17,22`][map]). The ids and the words are shared by the
CLI, the MCP route, the domain's sentences and `apps/knowledge`, so they live in the contract.

### The export map

Goal 1's first test asserts the export map. It is the catalog domain's, as held in
[`packages/catalog/domain/package.json`][catalog-pkg]: `./package.json`, `./*.aggregate`, `./*.api`, `./*.command`,
`./*.context`, `./*.event`, `./*.handler`, `./*.memory`, `./*.metrics`, `./*.middleware`, `./*.model`, `./*.port`,
`./*.ports`, `./*.reference`, `./*.rejection`, `./*.rules`, `./*.state`, `./*.value`, `./*.view`, and
`"./internal/*": null`. There is no `./*.query`: the kinds registry gives the query and projection kinds no export
([gemini-6+opus-28]; `Kinds.schema.ts:421,630,633`). The captures' tree exported one (`capture/02`), which the check
would refuse ([R07], section 2, item 12).

## 2. Every file and its block

Each ending is one [the map][map] allows in the `domain` layer. The tree is in
[the spine](00-spine.md#the-files-of-packagesknowledgedomain); this table says which Alchemy block each file is and
what it exports.

| File | Kind | Block | Exports |
| --- | --- | --- | --- |
| `Knowledge.model.ts` | `.model.ts` | `Domain.Model` | `Knowledge`, the model and the Layer of its blocks |
| `Knowledge.api.ts` | `.api.ts` | `Domain.Api` | every command and read, for stories |
| `KnowledgeMember.api.ts` | `.api.ts` | `Domain.Api` | the reads a member or an agent may ask |
| `KnowledgeServer.api.ts` | `.api.ts` | `Domain.Api` | the four commands, sent only by routes and the recheck |
| `Knowledge.handlers.ts` | `.handlers.ts` | handlers | every handler joined |
| `Knowledge.ports.ts` | `.ports.ts` | type | the ports as one type |
| `Knowledge.memory.ts` | `.memory.ts` | Layer | the ports' in-memory twins |
| `Actor/Actor.context.ts` | `.context.ts` | `Domain.RequestContext` | `CurrentActor` |
| `Actor/Session.middleware.ts` | `.middleware.ts` | `RpcMiddleware.Service` | `Session` |
| `WorkItem/WorkItem.aggregate.ts` | `.aggregate.ts` | `Domain.Aggregate` | `WorkItem` |
| `WorkItem/WorkItem.state.ts` | `.state.ts` | tagged union | `Unpublished`, `Published`, `Withdrawn` |
| `WorkItem/WorkItem.transition.ts` | `.transition.ts` | named predicates | the eight rules below |
| `WorkItem/WorkItem.rejection.ts` | `.rejection.ts` | tagged errors | the eighteen rejections |
| `WorkItem/AsOf.rules.ts` | `.rules.ts` | pure functions | `answerAt(state, validAt, knownAt)` |
| `WorkItem/Correction.rules.ts` | `.rules.ts` | pure functions | Changed and Refuted checks |
| `WorkItem/Digest.rules.ts` | `.rules.ts` | pure functions | `proposalDigest`, `rulingDigest` |
| `WorkItem/Separation.rules.ts` | `.rules.ts` | pure functions | who may propose and rule; `isSelfAccepted` |
| `WorkItem/GetWorkItem.query.ts` | `.query.ts` | `Domain.Query` | one item at two times |
| `WorkItem/GetWorkItemVersions.view.ts` | `.view.ts` | `Domain.View` | every version, by key |
| `WorkItem/VersionRows.projection.ts` | `.projection.ts` | `Domain.Projection` | rows per version |
| `WorkItem/VersionRows.port.ts` | `.port.ts` | `Context.Service` | the store of those rows |
| `WorkItem/WorkItems.handler.ts` | `.handler.ts` | handler | `GetWorkItem` |
| `WorkItem/commands/*.command.ts` | `.command.ts` | `Domain.Command` | four commands, each with `decide` |
| `WorkItem/commands/WorkItemCommand.union.ts` | `.union.ts` | tagged union | the four |
| `WorkItem/events/*.event.ts` | `.event.ts` | `Domain.Event` | five events, each with `evolve` |
| `WorkItem/events/WorkItemEvent.union.ts` | `.union.ts` | tagged union | the five |
| `WorkItem/values/*.value.ts` | `.value.ts` | schema class | `Proposal`, `Version`, `Proposer`, ... |
| `Review/*.query.ts` | `.query.ts` | `Domain.Query` | queue, own list, evidence, measures |
| `Review/ProposalRows.projection.ts` | `.projection.ts` | `Domain.Projection` | rows per proposal |
| `Review/*.port.ts` | `.port.ts` | `Context.Service` | `ProposalRows`, `EvidenceReader`, `ProbeReader` |
| `Review/Queue.rules.ts` | `.rules.ts` | pure functions | grouping, counts, Behind and Challenged |
| `Pulse/*.query.ts` | `.query.ts` | `Domain.Query` | `ListOpenBlockers`, `GetPulse` |
| `Pulse/PlanSteps.port.ts` | `.port.ts` | `Context.Service` | the steps of the goals' plans |
| `Sentence.rules.ts` | `.rules.ts` | pure functions | each read's sentence from the contract's catalogs |

The actor files copy the catalog's: its `Actor` holds `memberId`, `role` and an optional kernel `AgentRun`, and its
`Session` middleware provides `CurrentActor` ([opus-19+opus-20]; [`Actor.context.ts:17,39-51,76`][catalog-actor]).
The kernel keeps `CurrentActor` and `CurrentAgent` apart and caps an agent by `maxRole` ([gemini-12+astra-19]).
Copying the catalog's pattern and reusing the kernel's contexts are the same move.

Kinds not used: `.decision.ts` ([D06]), `.policy.ts`, `.saga.ts`, `.stream.ts`, `.rewrite.ts` (never on an Api,
[own-4]), `.compaction.ts`, `.external.ts` (until goal 2 checks it in npm beta.88, [opus-16]), `.reference.ts`,
`.sealed.ts`, `.schema.ts`, `.metrics.ts`.

### Laws the captures' tree would have broken

| The captures' tree | Law or rule | This design |
| --- | --- | --- |
| A `Journal` module beside the aggregates | the library is the commit authority ([opus-7]) | no journal file |
| `./*.query` in the export map | the kinds registry ([gemini-6+opus-28]) | no query export |
| Ports named `Access`, `Text`, `Epistemics` from unmerged packages | not on main ([opus-33+opus-34+gemini-13+kimi-32]) | kernel contexts; own ports |
| A `Decision` entity file | `docs/terms/decision.md:4` owns the word ([muse-9+muse-10+muse-11]) | Ruling, as events |
| Words inside the domain | `.catalog.ts` is contract-only ([map]) | catalogs in the contract |
| Several tagged unions per file | `unions`, `block-files` laws in [the map][map] | one union per `.union.ts` |

## 3. The aggregate

```ts
// WorkItem/WorkItem.aggregate.ts (sketch)
export class WorkItem extends Domain.Aggregate(
  "WorkItem",
  {
    id: S.String, // `${organizationId}/${item}`, from workItemKeyOf
    state: WorkItemState.State,
    initial: WorkItemState.Unpublished.make({ /* organizationId and item from the key */ }),
    transitions: {
      OnlyAPersonRules,
      OnlyAnAdminRules,
      EveryRulingIsSigned,
      AcceptedAtTheReviewedHead,
      AWithdrawalIsFinal,
      RecordedTimeNeverGoesBack,
      AnAgentsClearedCarriesItsProbe,
      AnAgentsRefutedCarriesAProbe
    },
    commands: [SubmitProposal.Command, AcceptProposal.Command, RejectProposal.Command, WithdrawPublication.Command],
    events: [ProposalSubmitted.Event, ProposalAccepted.Event, PublicationVersionPublished.Event,
      ProposalRejected.Event, PublicationWithdrawn.Event],
    keyOf: (input) => workItemKeyOf(input.organizationId, input.item)
  },
  $I.named("WorkItem", { description: "One goal step of one organization: its proposals and its publication" })
) {}
```

The option names `commands`, `events` and `keyOf` follow the catalog's `Item`
([`Item.aggregate.ts`][item-aggregate], first 80 lines read) and the checked routing by `keyOf` over the input
([grok-38a]; `Aggregate.ts:190-194`). The exact option set of `Domain.Aggregate` beyond `id`, `state`, `initial` and
`transitions` was not opened; goal 1 copies whatever `Item.aggregate.ts` passes.

### The state

The state is a tagged union of `Unpublished`, `Published` and `Withdrawn` (SF-6, every finite set of cases is a
tagged union, [`schema-first.md:198`][sf]). `pending` is an `S.HashMap(ProposalId, Proposal)` and `ruled` an
`S.HashSet(ProposalId)`, as `packages/review` and `apps/model`'s tests already use those schemas
([`UndoStep.value.ts:44`][undo-step]; [`ReviewRegion.runtime.ts:134`][review-region]). Neither is a plain `Map` or
`Set`.

```ts
// WorkItem/WorkItem.state.ts (sketch)
const common = {
  organizationId: OrganizationId,
  item: WorkItemRef,
  head: Revision,
  pending: S.HashMap(ProposalId, Proposal).pipe(S.withConstructorDefault(Effect.sync(() => HashMap.empty()))),
  ruled: S.HashSet(ProposalId).pipe(S.withConstructorDefault(Effect.sync(() => HashSet.empty()))),
  lastRecordedAt: S.Option(S.DateTimeUtc)
}
export class Unpublished extends S.TaggedClass<Unpublished>()("Unpublished", common) {}
export class Published extends S.TaggedClass<Published>()("Published", {
  ...common,
  versions: S.NonEmptyArray(Version)
}) {}
export class Withdrawn extends S.TaggedClass<Withdrawn>()("Withdrawn", {
  ...common,
  versions: S.NonEmptyArray(Version),
  withdrawal: Withdrawal
}) {}
export const State = S.Union([Unpublished, Published, Withdrawn])
```

`S.TaggedClass`, `S.withConstructorDefault` and `S.DateTimeUtc` are written from the repository's usage pattern and
not checked against Effect 4.2.1's `Schema` here. Per the user's schema style the classes may be written with
`.extend<X>()` and an `Encoded` namespace; goal 1 follows whichever form `Item.state.ts` uses (SF-9,
[`schema-first.md:326`][sf]).

## 4. The commands

Each command has `middleware: [Session]`, an input that carries `organizationId` and `item` for `keyOf`, its events,
its rejections and a reply. `decide` is pure over the state and `CurrentActor`; it receives the instance id, command
id, stream, version and `now` ([own-2]; `Aggregate.ts:40-51,200-207`). The checks run in the order listed, and the
first that fails is the rejection, as the catalog's commands document theirs.

### `SubmitProposal`

Input: the proposal's sent fields (`proposalId`, `state`, `reason`, `validFrom`, `correction`, `support`, `probes`,
`head`, `note`) and `proposer`. The route has already filled each pointer's digest and authorship and each probe's
answer ([01, section 4](01-architecture.md#4-the-routes)).

| Order | Check | Rejection |
| --- | --- | --- |
| 1 | the actor's organization is the key's; a viewer may not propose | `NotPermitted` |
| 2 | the item is not withdrawn | `WorkItemWithdrawn` |
| 3 | `head` is the item's head | `HeadMoved` |
| 4 | `proposalId` is not in `pending` or `ruled` with other content | `ProposalIdTaken` |
| 5 | a first version names no correction; a later one names one | `NothingToCorrect`, `CorrectionMissing` |
| 6 | a Changed starts after the start of the version it changes | `StartsTooEarly` |
| 7 | a Refuted names a version that exists and is not already refuted | `RefutesUnknownVersion` |
| 8 | an agent's Cleared or Refuted carries a probe | `NeedsProbe` |
| 9 | a Cleared's probe is of the dependency the Blocked version names | `ProbeNotForThisBlocker` |
| 10 | every probe in `probes` answers `Holds`; a `Recheck` proposer's failed probe is in the proposer, not here | `ProbeDoesNotHold` |
| 11 | every pointer was read | `EvidenceNotFound` |
| 12 | a `Recheck` proposer has not raised this version, probe and answer before | `AlreadyChallenged` |

Emits `ProposalSubmitted` with the proposal and its `digest`, computed by `Digest.rules.ts`. Reply: `proposalId` and
`digest`.

### `AcceptProposal`

Input: `proposalId`, `digest`, `head`, `probes` (answered again by the route), `ruler`, `openedAt`.

| Order | Check | Rejection |
| --- | --- | --- |
| 1 | the ruler is a person, an admin of the key's organization | `NotPermitted` |
| 2 | `ruler.signed` is present and its digest is the ruling digest recomputed here | `NotSigned` |
| 3 | the item is not withdrawn | `WorkItemWithdrawn` |
| 4 | the proposal is on this item | `ProposalNotFound` |
| 5 | it is still pending | `NotPending` |
| 6 | `digest` is the proposal's | `DigestChanged` |
| 7 | `head` is the item's head | `HeadMoved` |
| 8 | every probe still answers `Holds` | `ProbeDoesNotHold` |

Emits `ProposalAccepted` then `PublicationVersionPublished` in the one commit ([opus-7]). Reply: the new revision.

### `RejectProposal` and `WithdrawPublication`

`RejectProposal` takes `proposalId`, `digest`, `head`, `returnReason`, `ruler`, `openedAt` and runs checks 1 to 7 of
`AcceptProposal`; it emits `ProposalRejected`. `WithdrawPublication` takes `head`, `ruler`, `openedAt`; it runs
checks 1 to 3, then `NothingPublished` if the state is `Unpublished`, then `HeadMoved`; it emits
`PublicationWithdrawn`.

### Retries

A resend under the same command id returns the first receipt; other input under it fails `CommandIdReused`; a
rejected command is decided again ([opus-4+opus-5]). The fingerprint leaves out the actor ([opus-6]), which is why
`proposer` and `ruler` are inputs. A rejection is not stored, so a resubmit after fixing its cause is an ordinary
new attempt under the same id.

## 5. The events

| Event | `evolve` |
| --- | --- |
| `ProposalSubmitted` | adds the proposal to `pending`; `submittedAt` is `envelope.at` |
| `ProposalAccepted` | moves the id from `pending` to `ruled` |
| `PublicationVersionPublished` | appends the version; `recordedAt` = max(`lastRecordedAt`, `envelope.at`); head + 1; state becomes `Published` |
| `ProposalRejected` | moves the id from `pending` to `ruled` |
| `PublicationWithdrawn` | sets `withdrawal`; head + 1; state becomes `Withdrawn` |

`evolve` receives the envelope ([own-1]; `Aggregate.ts:222-227`), which is how `recordedAt` and `submittedAt` are
set without the proposer naming them. The catalog's events use an internal `evolveBy` helper
([`ItemCreated.event.ts`][item-created]); goal 1 copies it. A challenge is a `ProposalSubmitted` whose proposer is
`Recheck`; there is no challenge event.

## 6. The named rules

`WorkItem.transition.ts` holds each rule as a predicate over `{ before, after, command, events }`, the shape the
catalog's rules take ([`Item.transition.ts`][item-transition]). Prove states them as invariants.

| Rule | Holds when |
| --- | --- |
| `OnlyAPersonRules` | a ruling command's events are emitted only when `ruler.agent` is none |
| `OnlyAnAdminRules` | a ruling's events are emitted only for an admin of the key's organization |
| `EveryRulingIsSigned` | a ruling's events are emitted only with a `Signed` whose digest is the ruling digest |
| `AcceptedAtTheReviewedHead` | `PublicationVersionPublished` is emitted only when the command's head was `before.head` |
| `AWithdrawalIsFinal` | from `Withdrawn`, no command emits an event |
| `RecordedTimeNeverGoesBack` | `after.lastRecordedAt` is at or after `before.lastRecordedAt` |
| `AnAgentsClearedCarriesItsProbe` | a submitted Cleared from an `Agent` carries a holding probe on the named dependency |
| `AnAgentsRefutedCarriesAProbe` | a submitted Refuted from an `Agent` carries a holding probe |

Prove returns Unknown past 4096 paths, 256 for lock checks ([gemini-3]). One instance per step keeps each state
small, which is one reason for [D06]. If a rule proves Unknown, goal 1 narrows the generator of the state rather
than dropping the rule.

## 7. The pure rules

- **`AsOf.rules.ts`.** `answerAt(state, validAt, knownAt): WorkItemAnswer`, the five-step fold in [the
  architecture](01-architecture.md#the-query). It is the only place the fold exists; the query, the projection's
  reads and the pulse call it.
- **`Correction.rules.ts`.** Whether a Changed starts after the version it changes, and whether a Refuted's target
  exists and is not refuted.
- **`Digest.rules.ts`.** `proposalDigest` over the JCS form of `item`, `state`, `reason`, `validFrom`, `correction`,
  `support` (sorted) and `probes` without their answers (sorted); `rulingDigest` over the proposal digest or the
  item, the head, the ruling and the command id. JCS keeps Unicode as it is and has no sets ([astra-30]), so the
  profile sorts and does not normalise: NFC and NFD give two digests.
- **`Separation.rules.ts`.** `mayPropose(actor)`, `mayRule(actor)`, `isSelfAccepted(version)`: a version is
  self-accepted when its proposer is a `Person` whose `memberId` is `ruledBy` ([D17]).
- **`Queue.rules.ts`.** Groups pending proposals by item and claimed state; counts sessions (distinct
  `SessionLabel`), sources (distinct pointer targets, span left out) and independent sources; marks Behind (prepared
  against an older head) and Challenged (a pending `Recheck` proposal stands against the current version).
- **`Sentence.rules.ts`.** Renders each read's sentence from the contract's catalogs. No read carries a sentence an
  agent wrote ([D10]).

## 8. The reads

| Read | Block | Stands on | Who may ask |
| --- | --- | --- | --- |
| `GetWorkItem` | `Domain.Query` | the instance's state, through `AsOf.rules.ts` | a member; an agent with `knowledge:read` |
| `GetWorkItemVersions` | `Domain.View`, by key | the instance's events | Benjamin |
| `ListMyProposals` | `Domain.Query`, paged | `ProposalRows` | the proposer: same member and agent name |
| `ListReviewQueue` | `Domain.Query`, paged | `ProposalRows`, `Queue.rules.ts` | Benjamin |
| `OpenEvidence` | `Domain.Query` | `EvidenceReader` | Benjamin |
| `ListOpenBlockers` | `Domain.Query`, paged | `VersionRows`, `AsOf.rules.ts` | Benjamin |
| `GetPulse` | `Domain.Query` | `VersionRows`, `PlanSteps` | Benjamin |
| `GetReviewMeasures` | `Domain.Query` | `ProposalRows` | Benjamin, on the private page |

The captures had three reads and none for pending work ([astra-2+astra-3]). The queue and own-status reads close
that gap. In this repository a list across keys is a projection with a query that waits for it
([`ItemRows.projection.ts:55`][item-rows]), and such a query takes `atLeast` as a View does ([opus-11+opus-12]).
That is how [D06]'s "lists come from a View" is built.

`GetWorkItem` reads one instance and does not wait on a projection. Lists read D1 rows written by projections; each
projection applies an event once by its id ([astra-25]), and a guard fails as a constraint ([astra-21]).

## 9. The ports

| Port | Asks | In memory | The host, goal 2 |
| --- | --- | --- | --- |
| `VersionRows` | write and read rows per version | a `HashMap` by key | a D1 table |
| `ProposalRows` | write and read rows per proposal | a `HashMap` by id | a D1 table |
| `EvidenceReader` | a pointer's excerpt, digest and author | fixtures | git, GitHub, `agent-record` |
| `ProbeReader` | a probe's answer now | a scripted answer per probe | GitHub, git, `beep goals done`, decision files |
| `PlanSteps` | the steps of goals not yet complete | fixtures | the goals' `PLAN.md` rows at main's head |

Each port is a `Context.Service` in a `.port.ts` with its twin in a `.memory.ts`, as the catalog's
`ItemRowStore.port.ts` and `ItemRowStore.memory.ts`. `EvidenceReader` returns an author only when it can tell; until
`agent-record` can name the session that wrote a commit, a commit's author is `AuthorUnknown` ([D11]).

## 10. Proofs and tests

| Test file | Kind | It proves |
| --- | --- | --- |
| `Values.test.ts` | unit | round trips; an end date fails to decode; `"A\u{1F600}B"` spans count three |
| `Digest.property.test.ts` | property | reordered support gives one digest; NFC and NFD give two |
| `AsOf.property.test.ts` | property | the fold, T-17 at its 10:00 edge both sides, the wrong-start variant |
| `WorkItem.story.test.ts` | story | accept, reject, withdraw, resend, head moved, `recordedAt` with the clock stepped back |
| `Separation.story.test.ts` | story | agent, stranger and self-accepted cases on two fixture identities ([D02]) |
| `Reads.story.test.ts` | story | queue, own status, a note's token in no other read, blockers at a cutoff |
| `WorkItem.prove.test.ts` | Prove | the eight named rules as invariants |
| `Knowledge.verify.test.ts` | Verify | Verify's assumptions asserted, as the catalog's |

Verify bounds an external system's answers by its schema, assumes decisions atomic and middleware open, and leaves
projections and queries unchecked; the catalog's Verify test is under `test/` ([gemini-4+gemini-5]). So the reads
are proved by stories, and the host's behaviour by hosted tests in goal 2. The order of the first forty tests is in
[the plan](06-build-vendor-and-phased-plan.md).

## 11. Not checked

- The full option set of `Domain.Aggregate`, `Domain.Command`, `Domain.Query` and `Domain.View` at beta.88, beyond
  what the catalog's files pass.
- `S.TaggedClass` and `S.DateTimeUtc` as written, against Effect 4.2.1.
- Whether `decide` can read the instance's key, or only the input; this design reads the input.
- Nothing here was compiled or run.

## Open, for Benjamin

1. **The other proposals of a queue row when one is accepted** (spine, question 2).
   - Recommended: those with the same state and reason close as "Already published" in the same commit; the rest
     stay, marked Behind. This adds an event case to the accept and is decided before step 5 of goal 1.
   - All stay, marked Behind, each ruled on its own.
2. **A start later than the submit time** (spine, question 10).
   - Recommended: refused at submit, a new rejection `StartsInTheFuture`.
   - Allowed, and shown with its start.

[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D03]: ../decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[R07]: ../research/07-the-lanes-merged-and-checked.md
[map]: ../../../docs/map.md
[sf]: ../../../docs/standards/schema-first.md
[catalog-pkg]: ../../../packages/catalog/domain/package.json
[catalog-actor]: ../../../packages/catalog/domain/src/Actor/Actor.context.ts
[item-aggregate]: ../../../packages/catalog/domain/src/Item/Item.aggregate.ts
[item-transition]: ../../../packages/catalog/domain/src/Item/Item.transition.ts
[item-created]: ../../../packages/catalog/domain/src/Item/events/ItemCreated.event.ts
[item-rows]: ../../../packages/catalog/domain/src/Item/ItemRows.projection.ts
[undo-step]: ../../../packages/review/src/Draft/values/UndoStep.value.ts
[review-region]: ../../../packages/review/src/Region/ReviewRegion.runtime.ts
