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

The pattern is the catalog domain, `packages/catalog/domain`, read on 2026-12-09 alongside the vendored tarball
`vendor/alchemy/alchemy.run-domain-bd9d55b.tgz`. Claim ids such as `[opus-7]` are report 07's checked verdicts
([R07], section 8). Code below is a sketch: it follows the repository's Effect 4.2.1 and Alchemy conventions and has
not been compiled or run.

## 1. The package

| Fact | Value | Source |
| --- | --- | --- |
| Name | `@inventory/knowledge-domain` | [D03] |
| Made by | `bun run beep create-package knowledge --family context --layer domain` | [opus-24+opus-25] |
| Starts with | eight files, depending on `@beep/identity` and `effect` | [opus-24+opus-25] |
| Library | `@alchemy.run/domain` 2.0.0-beta.88-bd9d55b, Effect 4.2.1, nothing new vendored | [grok-41+opus-2], [grok-38b] |
| Contract beside it | `@inventory/knowledge-contract`, goal 1 (`create-package ... --layer contract`) | spine, "The packages" |
| Host | `@inventory/knowledge-host`, goal 2 (`create-package ... --layer host`) | spine |

Why a contract package at all: only a contract exports `.id.ts` files ([`Kinds.schema.ts:464`][kinds]), and a domain
may not hold `.catalog.ts` files, the `@beep/locale` words for the cases of a schema ([`docs/map.md:22`][map],
[`RowReason.catalog.ts`][row-reason]). Values and ids in the contract live under `src/values/`
([`Kinds.schema.ts:465,475`][kinds]). The ids and words are shared by the CLI, the MCP route, the domain's sentences
and `apps/knowledge`, so they live in the contract. HTTP payloads and `Knowledge.contract.ts` join the contract in
goal 2 when the routes exist, so fallow finds no unused exports in goal 1.

### The export map

`create-package` initializes `package.json` with `{"./package.json": "./package.json"}`
([`CreatePackage.data.ts:94`][create-pkg-data]). Goal 1 adds the pattern keys for the kinds `knowledge-domain`
declares: `./*.aggregate`, `./*.api`, `./*.command`, `./*.context`, `./*.event`, `./*.memory`, `./*.middleware`,
`./*.model`, `./*.port`, `./*.rejection`, `./*.rules`, `./*.state`, `./*.value`, `./*.view`, and `"./internal/*":
null` (PS-3). Goal 2 adds `./*.handler`, `./*.handlers` and `./*.ports` when HTTP handlers join. It omits unused
catalog keys (`./*.metrics`, `./*.reference`) and has no `./*.query` or `./*.projection`: the kinds registry gives
neither kind an export ([gemini-6+opus-28]; [`Kinds.schema.ts:421,630,633`][kinds]). The captures' tree exported
`./*.query` (`capture/02`), which the check would refuse ([R07], section 2, item 12).

## 2. Every file and its block

Each ending is one [the map][map] allows in the `domain` layer. The tree is in
[the spine](00-spine.md#the-files-of-packagesknowledgedomain); this table says which Alchemy block each goal 1 file
is and what it exports.

| File | Kind | Block | Exports |
| --- | --- | --- | --- |
| `Knowledge.model.ts` | `.model.ts` | `Domain.Model` | `Knowledge`, `KnowledgeModelPorts`, `KnowledgeHandlers` ([`Catalog.model.ts:209`][catalog-model]) |
| `Knowledge.api.ts` | `.api.ts` | `Domain.Api` | every command and read, for stories and Verify |
| `KnowledgeMember.api.ts` | `.api.ts` | `Domain.Api` | the reads a member or an agent may ask |
| `KnowledgeServer.api.ts` | `.api.ts` | `Domain.Api` | the four commands, sent only by routes and the recheck |
| `Knowledge.memory.ts` | `.memory.ts` | `Layer` | the five ports' in-memory twins merged |
| `internal/identity.ts` | internal | identity | `$KnowledgeDomainId` (package identity) |
| `Actor/Actor.context.ts` | `.context.ts` | `Domain.RequestContext` | `CurrentActor` |
| `Actor/Session.middleware.ts` | `.middleware.ts` | `RpcMiddleware.Service` | `Session` |
| `WorkItem/WorkItem.aggregate.ts` | `.aggregate.ts` | `Domain.Aggregate` | `WorkItem` |
| `WorkItem/WorkItem.state.ts` | `.state.ts` | tagged union | `Unpublished`, `Published`, `Withdrawn`, `WorkItemState` |
| `WorkItem/WorkItem.transition.ts` | `.transition.ts` | named predicates | the eight rules below |
| `WorkItem/WorkItem.rejection.ts` | `.rejection.ts` | tagged errors | the eighteen rejections (each with `[ErrorReporter.severity]`, [`Item.rejection.ts:44`][item-rejection]) |
| `WorkItem/AsOf.rules.ts` | `.rules.ts` | pure functions | `answerAt(state, validAt, knownAt)` |
| `WorkItem/Correction.rules.ts` | `.rules.ts` | pure functions | Changed and Refuted checks |
| `WorkItem/Digest.rules.ts` | `.rules.ts` | pure functions | `proposalDigest`, `rulingDigest` |
| `WorkItem/Separation.rules.ts` | `.rules.ts` | pure functions | `mayPropose`, `mayRule`, `isSelfAccepted` |
| `WorkItem/GetWorkItem.query.ts` | `.query.ts` | `Domain.Query` | `GetWorkItem` and `GetWorkItemLive` |
| `WorkItem/GetWorkItemVersions.view.ts` | `.view.ts` | `Domain.View` | `GetWorkItemVersions` and `GetWorkItemVersionsLive` |
| `WorkItem/VersionRows.projection.ts` | `.projection.ts` | `Domain.Projection` | `VersionRows` and `VersionRowsLive` |
| `WorkItem/VersionRows.port.ts` | `.port.ts` | `Context.Service` | the store of version rows |
| `WorkItem/VersionRows.memory.ts` | `.memory.ts` | `Layer` | in-memory `VersionRows` |
| `WorkItem/commands/*.command.ts` | `.command.ts` | `Domain.Command` | four commands, each with `decide` |
| `WorkItem/commands/WorkItemCommand.union.ts` | `.union.ts` | tagged union | the four |
| `WorkItem/events/*.event.ts` | `.event.ts` | `Domain.Event` | five events, each with `evolve` |
| `WorkItem/events/WorkItemEvent.union.ts` | `.union.ts` | tagged union | the five |
| `WorkItem/values/*.value.ts` | `.value.ts` | schema class | `Proposal`, `Version`, `Proposer`, `SessionLabel`, `Ruler`, `Signed`, `Withdrawal` |
| `Review/*.query.ts` | `.query.ts` | `Domain.Query` | queue, own list, evidence, measures, each with its `*Live` Layer |
| `Review/ProposalRows.projection.ts` | `.projection.ts` | `Domain.Projection` | `ProposalRows` and `ProposalRowsLive` |
| `Review/*.port.ts` | `.port.ts` | `Context.Service` | `ProposalRows`, `EvidenceReader`, `ProbeReader` |
| `Review/*.memory.ts` | `.memory.ts` | `Layer` | in-memory `ProposalRows`, `EvidenceReader`, `ProbeReader` |
| `Review/Queue.rules.ts` | `.rules.ts` | pure functions | grouping, counts, Behind and Challenged |
| `Review/values/*.value.ts` | `.value.ts` | schema class | `QueueRow`, `ReviewMeasures` |
| `Pulse/*.query.ts` | `.query.ts` | `Domain.Query` | `ListOpenBlockers`, `GetPulse`, each with its `*Live` Layer |
| `Pulse/PlanSteps.port.ts` | `.port.ts` | `Context.Service` | the steps of the goals' plans |
| `Pulse/PlanSteps.memory.ts` | `.memory.ts` | `Layer` | in-memory `PlanSteps` |
| `Pulse/values/PulseCounts.value.ts` | `.value.ts` | schema class | `PulseCounts` |
| `Sentence.rules.ts` | `.rules.ts` | pure functions | `...Sentence` helpers from the contract's catalogs |

As in the catalog domain ([`ImportOutcomes.query.ts:71`][import-outcomes], [`Catalog.model.ts:209`][catalog-model]),
every `.query.ts`, `.view.ts` and `.projection.ts` exports its own `*Live` Layer and `Knowledge.model.ts` merges
them as `KnowledgeHandlers`. In this repository `.handler.ts` and `.handlers.ts` are for HTTP endpoints only
([`docs/map.md:50`][map]), so `.handler.ts`, `Knowledge.handlers.ts` and `Knowledge.ports.ts` join in goal 2 beside
`Knowledge.contract.ts`.

The actor files mirror the catalog's: its `Actor` holds `memberId`, `role` and an optional kernel `AgentRun`, and
its `Session` middleware provides `CurrentActor` ([opus-19+opus-20];
[`Actor.context.ts:17,39-51,76`][catalog-actor], [`Session.middleware.ts:24`][catalog-session]). The kernel keeps
`CurrentActor` and `CurrentAgent` apart and caps an agent by `maxRole` ([gemini-12+astra-19]). Copying the catalog's
pattern and reusing the kernel's contexts are the same move.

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
// WorkItem/WorkItem.aggregate.ts (sketch; mirrors Item.aggregate.ts:62-105)
export class WorkItem extends Domain.Aggregate(
  "WorkItem",
  {
    id: S.String, // `${organizationId}/${item}`, from workItemKeyOf
    state: WorkItemState,
    initial: Unpublished.make({}),
    keyOf: (input) => workItemKeyOf(input.organizationId, input.item),
    commands: [SubmitProposal, AcceptProposal, RejectProposal, WithdrawPublication],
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
    decide: (state, command, ctx) =>
      WorkItemCommand.match(command, { /* dispatch to each command's decide */ }),
    evolve: (state, event, envelope) =>
      WorkItemEvent.match(event, { /* dispatch to each event's evolve with envelope */ }),
    reply: (command, events, state) =>
      WorkItemCommand.match(command, { /* build each command's reply */ })
  },
  $I.named("WorkItem", { description: "One goal step of one organization: its proposals and its publication" })
) {}
```

`Domain.Aggregate` at beta.88 (`Aggregate.ts:162-239`) takes `state`, static `initial`, `commands`, `keyOf`,
`transitions`, `decide`, `evolve` and `reply`, as [`Item.aggregate.ts:62-105`][item-aggregate] passes. `events` is
omitted because it is only for events emitted by a `Domain.Decision` (`Aggregate.ts:196-199`). Because `initial` is
a static value (not a function of the key), `Unpublished` starts with `organizationId: O.none()` and
`item: O.none()`, which `ProposalSubmitted` fills on the first submit.

### The state

The state is a tagged union of `Unpublished`, `Published` and `Withdrawn`, closed by `S.toTaggedUnion("status")`
(SF-6, [`schema-first.md:198,241`][sf]). `pending` is an `S.HashMap(ProposalId, Proposal)` and `ruled` an
`S.HashSet(ProposalId)`, as `packages/review` already uses those schemas
([`UndoStep.value.ts:44`][undo-step]; [`ReviewRegion.runtime.ts:134`][review-region]). Neither is a plain `Map` or
`Set`. Each instant uses `S.DateTimeUtcFromString` on wire schemas (SF-2, [`schema-first.md:60`][sf]).

```ts
// WorkItem/WorkItem.state.ts (sketch; mirrors Item.state.ts)
const sharedFields = {
  head: Revision.pipe(S.withConstructorDefault(() => Revision.zero)),
  pending: S.HashMap(ProposalId, Proposal).pipe(S.withConstructorDefault(() => HashMap.empty())),
  ruled: S.HashSet(ProposalId).pipe(S.withConstructorDefault(() => HashSet.empty())),
  lastRecordedAt: S.Option(S.DateTimeUtcFromString).pipe(S.withConstructorDefault(() => O.none()))
}
export class Unpublished extends S.Opaque<Unpublished>()(
  S.Struct({
    status: S.tag("Unpublished"),
    organizationId: S.Option(OrganizationId).pipe(S.withConstructorDefault(() => O.none())),
    item: S.Option(WorkItemRef).pipe(S.withConstructorDefault(() => O.none())),
    ...sharedFields
  }).annotate($I.annotate("Unpublished", { description: "No version accepted yet; proposals may wait." }))
) {}
export class Published extends S.Opaque<Published>()(
  S.Struct({
    status: S.tag("Published"),
    organizationId: OrganizationId,
    item: WorkItemRef,
    ...sharedFields,
    versions: S.NonEmptyArray(Version)
  }).annotate($I.annotate("Published", { description: "At least one version accepted." }))
) {}
export class Withdrawn extends S.Opaque<Withdrawn>()(
  S.Struct({
    status: S.tag("Withdrawn"),
    organizationId: OrganizationId,
    item: WorkItemRef,
    ...sharedFields,
    versions: S.NonEmptyArray(Version),
    withdrawal: Withdrawal
  }).annotate($I.annotate("Withdrawn", { description: "Withdrawn and terminal." }))
) {}
export const WorkItemState = S.Union([Unpublished, Published, Withdrawn]).pipe(
  S.toTaggedUnion("status"),
  $I.annotate("WorkItemState", { description: "State of one WorkItem aggregate instance." })
)
```

Each variant follows SF-1 and SF-9 ([`schema-first.md:326`][sf]) with `S.annotateKey` on fields, an `Encoded`
namespace, and `WorkItemState.guards`, `WorkItemState.cases` and `WorkItemState.isAnyOf` helpers as `Item.state.ts`
exports them.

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
| 1 | `CurrentActor.organizationId === cmd.organizationId`, `cmd.proposer` matches `CurrentActor`, and `mayPropose(CurrentActor)` holds (member role and any `AgentRun.maxRole` are at least `editor`) | `NotPermitted` |
| 2 | the item is not withdrawn | `WorkItemWithdrawn` |
| 3 | `head` is the item's head | `HeadMoved` |
| 4 | `proposalId` is not in `pending` or `ruled` | `ProposalIdTaken` |
| 5 | a first version names no correction; a later one names one | `NothingToCorrect`, `CorrectionMissing` |
| 6 | a Changed starts strictly after `validFrom` of the current unrefuted version | `StartsTooEarly` |
| 7 | a Refuted names a version that exists and is not already refuted | `RefutesUnknownVersion` |
| 8 | an agent's Cleared or Refuted carries a probe ([D12], [D13]) | `NeedsProbe` |
| 9 | when the current unrefuted version is Blocked, a Cleared's probe matches its named dependency | `ProbeNotForThisBlocker` |
| 10 | every probe in `probes` answers `Holds`; a `Recheck` proposer's failed probe sits in `Recheck.result`, not here | `ProbeDoesNotHold` |
| 11 | a `Recheck` proposer has not raised this version, probe and answer before | `AlreadyChallenged` |

`EvidenceNotFound` is checked before `SubmitProposal` in the `Propose` route (and in `OpenEvidence`), not in pure
`decide`, because `decide` cannot call `EvidenceReader` and `EvidenceRef.digest` is `Option<Digest>`. Emits
`ProposalSubmitted` with the proposal and its `digest`, computed by `Digest.rules.ts`. Reply: `proposalId` and
`digest`.

### `AcceptProposal`

Input: `proposalId`, `digest`, `head`, `probes` (answered again by the route), `ruler`, `openedAt`.

| Order | Check | Rejection |
| --- | --- | --- |
| 1 | `CurrentActor.organizationId === cmd.organizationId`, `cmd.ruler` matches `CurrentActor`, and `mayRule(CurrentActor)` holds (admin person, no `agent`) | `NotPermitted` |
| 2 | `ruler.signed` is present and `signed.digest` equals `rulingDigest` recomputed over `{ organizationId, proposalId, proposalDigest, head, ruling: "Accept", commandId: ctx.commandId }` | `NotSigned` |
| 3 | the item is not withdrawn | `WorkItemWithdrawn` |
| 4 | the proposal is on this item | `ProposalNotFound` |
| 5 | it is still pending | `NotPending` |
| 6 | `digest` is the proposal's | `DigestChanged` |
| 7 | `head` is the item's head | `HeadMoved` |
| 8 | `cmd.probes` re-answers every probe on the pending proposal and every probe still answers `Holds` | `ProbeDoesNotHold` |

`decide` computes `recordedAt = max(lastRecordedAt, ctx.now)` (`Aggregate.ts:40-51`, [own-2]) and emits
`ProposalAccepted` then `PublicationVersionPublished` (carrying all version fields, including `recordedAt`) in the
one commit ([opus-7]). Reply: the new revision.

### `RejectProposal` and `WithdrawPublication`

`RejectProposal` takes `proposalId`, `digest`, `head`, `returnReason`, `ruler`, `openedAt` and runs checks 1 to 7 of
`AcceptProposal` (with `ruling: "Reject"`); it emits `ProposalRejected`. `WithdrawPublication` takes `head`,
`ruler`, `openedAt`; it runs checks 1 to 3 (with `ruling: "Withdraw"` over `{ organizationId, item, head, ruling,
commandId }`), then `NothingPublished` if the state is `Unpublished`, then `HeadMoved`; it emits
`PublicationWithdrawn`.

### Retries

A resend under the same command id returns the first receipt; other input under it fails `CommandIdReused`; a
rejected command is decided again ([opus-4+opus-5]). The fingerprint leaves out the actor ([opus-6]), which is why
`proposer` and `ruler` are inputs. A rejection is not stored, so a resubmit after fixing its cause is an ordinary
new attempt under the same id.

## 5. The events

| Event | `evolve` |
| --- | --- |
| `ProposalSubmitted` | sets `organizationId` and `item` if unset; adds the proposal to `pending`; `submittedAt` is `envelope.at` |
| `ProposalAccepted` | moves the id from `pending` to `ruled` |
| `PublicationVersionPublished` | appends the version from the event's full version fields; guards `recordedAt` with max(`lastRecordedAt`, `envelope.at`); head + 1; state becomes `Published` |
| `ProposalRejected` | moves the id from `pending` to `ruled` |
| `PublicationWithdrawn` | clears `pending`; sets `withdrawal` (`at` is `envelope.at`, carries `openedAt`); head + 1; state becomes `Withdrawn` |

`PublicationVersionPublished` carries the full version fields so `WorkItem`, `GetWorkItemVersions` and `VersionRows`
all read one self-contained event even after `ProposalAccepted` deletes the proposal from `pending`. `evolve`
receives the envelope as its third argument ([own-1]; `Aggregate.ts:222-227`), which is how `submittedAt`,
`withdrawal.at` and the `lastRecordedAt` guard read `envelope.at`. Do not copy the catalog's `evolveBy` verbatim
([`evolveBy.ts:15-30`][evolve-by], [`ItemCreated.event.ts:63-71`][item-created]): it uses `dual(2, ...)` and drops
the third argument; goal 1 writes a three-argument `(state, event, envelope)` helper, and
`GetWorkItemVersions.view.ts` reads `ctx.envelope` (`View.ts:190-194`). A challenge is a `ProposalSubmitted` whose
proposer is `Recheck`; there is no challenge event.

## 6. The named rules

`WorkItem.transition.ts` holds each rule over `{ before, after, command, events }` (`Aggregate.ts:133-141`),
mirroring [`Item.transition.ts:18-27,141-158`][item-transition] (`OnlyAPersonRules` and `OnlyAnAdminRules` are
`Effect.fn` rules reading `CurrentActor`). Prove states all eight as invariants.

| Rule | Holds when |
| --- | --- |
| `OnlyAPersonRules` | a ruling command's events are emitted only when `CurrentActor.agent` and `ruler.agent` are none |
| `OnlyAnAdminRules` | a ruling's events are emitted only for an admin of the key's organization |
| `EveryRulingIsSigned` | a ruling's events are emitted only when `ruler.signed` is `Some` and `signedWith` equals `keyId` (`decide` verifies SHA-256 `rulingDigest` over `ctx.commandId`, which `Transition` does not receive) |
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
  architecture](01-architecture.md#the-query) (step 3 drops every revision named by `refutes` of any version kept in
  step 2; step 5 picks latest `validFrom`, breaking ties by highest revision). It is the only place the fold exists;
  the query, the projection's reads and the pulse call it.
- **`Correction.rules.ts`.** Whether a Changed starts strictly after `validFrom` of the current unrefuted version,
  and whether a Refuted's target exists and is not already refuted.
- **`Digest.rules.ts`.** `proposalDigest` over the JCS form of `item`, `state`, `reason`, `validFrom`, `correction`,
  `support` pointers and digests (sorted, authorship excluded) and `probes` without their answers (sorted);
  `rulingDigest` covers `organizationId`, `head`, `ruling` and `commandId`. Accept and reject also cover
  `proposalId` and `proposalDigest`. Withdrawal covers `item` instead. JCS keeps
  Unicode as it is and has no sets ([astra-30]), so the profile sorts and does not normalise: NFC and NFD give two
  digests.
- **`Separation.rules.ts`.** `mayPropose(actor)` (member role and any `AgentRun.maxRole` are at least `editor`),
  `mayRule(actor)` (admin person, no `agent`), `isSelfAccepted(version)`: a version is self-accepted when its
  proposer is a `Person` whose `memberId` is `ruledBy` ([D17]).
- **`Queue.rules.ts`.** Groups pending proposals by item and claimed state; counts sessions (distinct
  `SessionLabel`), sources (distinct pointer targets, span left out) and independent sources; marks Behind (prepared
  against an older head) and Challenged (a pending `Recheck` proposal stands against the current version).
- **`Sentence.rules.ts`.** `...Sentence` helpers (`laws words`) rendering each read's sentence from the contract's
  `@beep/locale` catalogs. No read carries a sentence an agent wrote ([D10]).

## 8. The reads

| Read | Block | Stands on | Who may ask |
| --- | --- | --- | --- |
| `GetWorkItem` | `Domain.Query` | the instance's state, through `AsOf.rules.ts` | a member; an agent with `knowledge:read` |
| `GetWorkItemVersions` | `Domain.View`, by key | the instance's events (`ctx.envelope`) | Benjamin |
| `ListMyProposals` | `Domain.Query`, paged | `ProposalRows` | the proposer: same member and agent name |
| `ListReviewQueue` | `Domain.Query`, paged | `ProposalRows`, `Queue.rules.ts` | Benjamin |
| `OpenEvidence` | `Domain.Query` | `EvidenceReader` | Benjamin |
| `ListOpenBlockers` | `Domain.Query`, paged | `VersionRows`, `ProposalRows` (for `Challenged`), `AsOf.rules.ts` | Benjamin |
| `GetPulse` | `Domain.Query` | `VersionRows`, `PlanSteps` | Benjamin |
| `GetReviewMeasures` | `Domain.Query` | `ProposalRows`, `VersionRows` (for withdrawal `openedAt`) | Benjamin, on the private page |

The captures had three reads and none for pending work ([astra-2+astra-3]). The queue and own-status reads close
that gap. In this repository a list across keys is a projection with a query that waits for it
([`ItemRows.projection.ts:55`][item-rows], [`ImportOutcomes.query.ts:55`][import-outcomes]), and such a query takes
`atLeast` as a View does (`Query.ts:24-45,134,250`, [opus-11+opus-12]). `ProposalRows.projection.ts` also handles
`PublicationWithdrawn`, setting `withdrawnAt` on pending rows of that item so `ListReviewQueue` drops them and
`ListMyProposals` marks `itemWithdrawn`. That is how [D06]'s "lists come from a View" is built.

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
| `Identity.test.ts` | unit | package identity smoke test from `create-package` |
| `Exports.test.ts` | unit | export map matches `Kinds.schema.ts`; no `./*.query` or `./*.projection`; internal `null` |
| `Values.property.test.ts` | property | `TestSchema.Asserts` generation and round trips; `validUntil` and empty `support` fail; code-point spans |
| `packages/knowledge/contract/test/Catalogs.test.ts` | unit | every case of every `@beep/locale` catalog has words; `NotChecked` renders `"Could not check"` |
| `Digest.test.ts` | unit | `rulingDigest` changes on `organizationId`, `proposalId`, `proposalDigest`, `head`, `ruling` or `commandId` |
| `Digest.property.test.ts` | property | reordered support/probes give one digest; NFC and NFD give two |
| `AsOf.property.test.ts` | property | the fold, T-17 at its 10:00 edge both sides, wrong-start, correction of a correction |
| `WorkItem.story.test.ts` | story | submit, accept, reject, withdraw, probes, corrections, resend, `recordedAt`, recheck |
| `Separation.story.test.ts` | story | agent, viewer, non-admin, stranger, stale-digest and self-accepted cases on two identities ([D02]) |
| `Reads.story.test.ts` | story | queue, own status, `OpenEvidence`, versions, a note's token in no other read, blockers, pulse, measures |
| `Api.test.ts` | unit | `KnowledgeServer` lists 4 commands, `KnowledgeMember` reads only, no `Client.import` or `Rewrite` |
| `WorkItem.prove.test.ts` | Prove | the eight named rules as invariants |
| `Knowledge.verify.test.ts` | Verify | Verify's assumptions asserted against `Knowledge.lock.json`, as the catalog's |

Verify bounds an external system's answers by its schema, assumes decisions atomic and middleware open, and leaves
projections and queries unchecked; the catalog's Verify test is under `test/` ([gemini-4+gemini-5]). So the reads
are proved by stories, and the host's behaviour by hosted tests in goal 2. The order of goal 1's fifty-four tests is
in [the plan](06-build-vendor-and-phased-plan.md).

## 11. Not checked

- Whether `decide` receives a parsed instance key beyond `ctx.id`, `ctx.commandId`, `ctx.stream`, `ctx.version` and
  `ctx.now` (`Aggregate.ts:40-51`); this design reads `organizationId` and `item` from the input.
- Nothing here was compiled or run; hosted CI proves type-checking and every test in goal 1 ([D03]).

## Open, for Benjamin

None remain for the domain model: both earlier questions were settled on 2026-12-09 under Benjamin's overnight
delegation:

- Accepting a proposal closes other pending proposals on the same item with the same `state` and full dependency
  `reason` (including target) as `ProposalRejected` with `AlreadyPublished` in the same commit; proposals with a
  different state, reason code or target stay pending and are marked Behind ([D23]).
- A proposal with `validFrom > ctx.now` is refused at submit with `StartsInTheFuture` ([D26]).

[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D03]: ../decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D12]: ../decisions/2026-12-09-every-cleared-carries-a-witness.md
[D13]: ../decisions/2026-12-09-a-refuted-correction-needs-a-witness-or-is-benjamins-own.md
[D23]: ../decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md
[D26]: ../decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[R07]: ../research/07-the-lanes-merged-and-checked.md
[map]: ../../../docs/map.md
[kinds]: ../../../packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
[create-pkg-data]: ../../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts
[sf]: ../../../docs/standards/schema-first.md
[row-reason]: ../../../packages/catalog/contract/src/Import/RowReason.catalog.ts
[catalog-model]: ../../../packages/catalog/domain/src/Catalog.model.ts
[catalog-actor]: ../../../packages/catalog/domain/src/Actor/Actor.context.ts
[catalog-session]: ../../../packages/catalog/domain/src/Actor/Session.middleware.ts
[item-aggregate]: ../../../packages/catalog/domain/src/Item/Item.aggregate.ts
[item-rejection]: ../../../packages/catalog/domain/src/Item/Item.rejection.ts
[item-transition]: ../../../packages/catalog/domain/src/Item/Item.transition.ts
[item-created]: ../../../packages/catalog/domain/src/Item/events/ItemCreated.event.ts
[evolve-by]: ../../../packages/catalog/domain/src/internal/evolveBy.ts
[item-rows]: ../../../packages/catalog/domain/src/Item/ItemRows.projection.ts
[import-outcomes]: ../../../packages/catalog/domain/src/Draft/ImportOutcomes.query.ts
[undo-step]: ../../../packages/review/src/Draft/values/UndoStep.value.ts
[review-region]: ../../../packages/review/src/Region/ReviewRegion.runtime.ts
