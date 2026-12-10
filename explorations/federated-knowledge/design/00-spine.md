---
type: Research
title: "The design's spine"
description: "The one set of names every design document of this packet uses, from the package to the words."
---

# The design's spine

Every design document in this folder uses the names below and no others. A document that needs a new name adds it
here first. Each entry carries one mark:

| Mark | Means |
| --- | --- |
| Decided | A decision of this packet holds it; the link names the file. |
| Checked | [Report 07][R07] confirmed it against code or a source, in its corrected form. |
| Run 08 | A survivor of [the divergent run][R08]; not checked. |
| Lane | One lane report's opinion; not checked. |
| Capture | Benjamin's first design ([03][C03], [04][C04], [05][C05]), where the research did not overturn it. |
| Repository | Read in this repository's files on 2026-12-09. |
| My choice | Chosen here: the simplest name or rule that fits the above. A design document may question it. |
| Open | A product question, listed under [Open, for Benjamin](#open-for-benjamin). |

## The decided facts

| Ref | Decided |
| --- | --- |
| [D01] | The packet covers the whole design: the pilot is goal 1, each wider part is "later, when `<gate>`". |
| [D02] | The pilot's people are Benjamin and his agents; two-person cases run on two fixture identities. |
| [D03] | Goal 1 generates `packages/knowledge/domain`: schemas, then events, commands and queries, test first. |
| [D04] | The model runs in `apps/model` as its fourth model; `apps/knowledge` reaches it over a service binding. |
| [D05] | `apps/knowledge` is a new app with its own Worker: a review queue and a pulse, after the CLI and MCP. |
| [D06] | One aggregate instance per work item holds its proposals and publication; lists come from a View. |
| [D07] | A work item is `goals/<slug>#<step>` and nothing else; pull requests, checks and decisions are evidence. |
| [D08] | The accepted publication is the state; a plan or pull request that disagrees raises a challenge. |
| [D09] | A version has a start and no end; a correction is Changed or Refuted; else the answer is "Not known". |
| [D10] | A publication holds fields and a reason from a closed list of about six; a note reaches Benjamin only. |
| [D11] | One support set of pointers, each labelled independent, self-sourced or author unknown. |
| [D12] | An agent's Cleared carries a probe holding at submit and accept; Benjamin's word is his own proposal. |
| [D13] | An agent's Refuted needs a passing probe; without one only Benjamin may propose it. |
| [D14] | Agents propose through a CLI command under a new propose scope; the MCP server stays read-only. |
| [D15] | Agents read by work item when they ask, through the CLI or read-only MCP; nothing is injected. |
| [D16] | Each Accept, Reject or Withdraw carries a passkey assertion over digest, head and outcome; no batch. |
| [D17] | Benjamin's own claim takes two steps, submit then a signed accept, and says "self-accepted". |
| [D18] | Queue age and minutes per decision are recorded from day one; a cap waits a month; no bulk accept. |
| [D19] | The pulse shows work items only; rates per harness and model are on Benjamin's private page. |
| [D20] | The pilot has no offline queue: a call that fails says so. |

Three decisions leave a fact to prove in goal 2, and one is now checked in source:

- [D04]: source confirms `apps/model` builds one platform with `modelRetention = { receipts: "forever" }`
  ([`ModelRuntime.host.ts:26-29`][model-runtime], `DurableObjects.ts:3792,4090`), so a fourth model inherits it;
  goal 2's 31-day resend test proves it at runtime.
- [D11]: whether `agent-record` can name the session that wrote a commit. Until it can, such a source is "author
  unknown".
- [D16]: whether the passkey plugin of `packages/access` can sign the ruling digest, and where passkeys are stored
  since [`Passkey.config.ts:28`][passkey] enables them on PostgreSQL only. Goal 2 proves it first.

[D12] reads "My own word goes through my own proposal". This spine takes it to mean that Benjamin's own Cleared may
carry no probe, as [D13] says outright for a Refuted. My choice of reading.

## The packages and where the model runs

| Part | Name | Mark |
| --- | --- | --- |
| Domain package | `@inventory/knowledge-domain` in `packages/knowledge/domain` | Decided, [D03] |
| Family and layer | family `context`, layer `domain` | Repository, [new-packages] |
| Made by | `bun run beep create-package knowledge --family context --layer domain` | Repository |
| `beep` key | `{ family: "context", context: "knowledge", layer: "domain" }` | Repository, [catalog][catalog-pkg] |
| Contract package | `@inventory/knowledge-contract` in `packages/knowledge/contract`, made in goal 1 | My choice |
| Host package | `@inventory/knowledge-host` in `packages/knowledge/host`, made in goal 2 | My choice |
| Library | `@alchemy.run/domain` 2.0.0-beta.88-bd9d55b on Effect 4.2.1; nothing new vendored | Checked, [grok-41+opus-2], [grok-38b] |
| Where the model runs | `apps/model`, its fourth model beside Usernames, Usage and Catalog (`HostedModel.schema.ts:35`) | Decided, [D04] |
| Model routes | `/knowledge/member` and `/knowledge/server`, as catalog's | My choice |
| One work item | one Durable Object | Decided, [D06] |
| Lists across items | D1 tables in the site's database, written by projections | Lane (opus); my choice |
| Receipts | kept forever, inherited from `modelRetention` (`ModelRuntime.host.ts:26-29`, `DurableObjects.ts:3792,4090`) | Repository; runtime test goal 2 |
| Caller routes | `Knowledge.http.ts`: the site Worker mounts it in goal 2, `apps/knowledge` later | My choice |
| Screens | `apps/knowledge`, its own Worker, bound to `apps/model` | Decided, [D05] |

- **Why a contract package.** Only a contract exports `.id.ts` files (`Kinds.schema.ts:464`, [kinds]), and a domain
  may not hold `.catalog.ts`, the words for the cases of a schema ([`docs/map.md:22`][map]). The ids and words are
  what the CLI, the MCP route, the domain's sentences and `apps/knowledge` share. My choice; [D03] names only the
  domain.
- **Why the site Worker in goal 2.** `apps/model` has no public address ([`Model.route.ts:2-9`][model-route]),
  `apps/knowledge` comes after the CLI and MCP surface ([D05]), and the site already serves the read-only MCP route
  ([`McpItems.http.ts:275-290`][mcp-items]). `Kinds.schema.ts:679` lets an `app` import a context host's `.http.ts`.
- **Not taken.** `@alchemy.run/ai`, the ontology pull request's builds and the substrate ports (Checked, [R07]
  section 6).

## The aggregate and its key

| Part | Name | Mark |
| --- | --- | --- |
| Aggregate | `WorkItem`, in `WorkItem/WorkItem.aggregate.ts` | Decided, [D06] |
| Key | `<organizationId>/<item>`, for example `<organizationId>/goals/forms#7` | My choice, as catalog's `Item` |
| `item` | a `WorkItemRef`: `goals/<slug>#<step>`, the step being the plan row's number | Decided, [D07] |
| Routing | `keyOf` reads `organizationId` and `item` from every command's input | Checked |
| One commit | events, state, receipt and outbox in one transaction of the instance | Checked |
| Tenant | `organizationId`, never called a scope: "scope" means an OAuth scope only | My choice |
| T-17 | the fixture `goals/t-17#1` in a fixture organization | Decided, [D07]; ref my choice |

Beta.88 has no command target, so routing reads the input (Checked, [grok-38a]; `Aggregate.ts:190-194`). The
[catalog's `Item`][item-aggregate] keys by organization, `/` and SKU (`Item.aggregate.ts:62-83`), the pattern
followed here.

Not built ([D06], [R07]): Journal, CommandReceipt, OutboxEntry, ProjectionCheckpoint, event position, a Scope
entity, a Decision entity, SupportMember, SourceRevision, private and released source classes, `validUntil`.

## The state's fields

`WorkItem/WorkItem.state.ts` is a tagged union of three variants (`status` tag, closed by
`S.toTaggedUnion("status")`):

| Variant | Means |
| --- | --- |
| `Unpublished` | No version accepted yet; proposals may wait. `initial` is an empty `Unpublished`. |
| `Published` | At least one version accepted. |
| `Withdrawn` | Withdrawn, terminal: no later command emits an event (Capture 04). |

| Field | Type | Holds | Variants |
| --- | --- | --- | --- |
| `organizationId` | `Option<OrganizationId>` on `Unpublished`; `OrganizationId` else | the tenant; set on first proposal | all |
| `item` | `Option<WorkItemRef>` on `Unpublished`; `WorkItemRef` else | the step; set on first proposal | all |
| `head` | `Revision` | 0 at first; each accept and the withdrawal add 1 (Capture 04) | all |
| `pending` | `HashMap<ProposalId, Proposal>` | proposals waiting for a ruling (empty on `Withdrawn`) | all |
| `ruled` | `HashSet<ProposalId>` | the ids already accepted or rejected | all |
| `versions` | `NonEmptyArray<Version>` | accepted versions, by revision | `Published`, `Withdrawn` |
| `lastRecordedAt` | `Option<instant>` | the latest `recordedAt`, so it never decreases | all |
| `withdrawal` | `Withdrawal` | when, by whom, at which revision, when opened | `Withdrawn` |

Every time is a UTC instant; a screen may show days (Checked). Field names are my choice; the shape is report 07's
sketch (`ref`, `proposals`, `head`, `versions`, `withdrawn`).

### A proposal

`Proposal.value.ts`:

| Field | Type | Set by | In the digest |
| --- | --- | --- | --- |
| `proposalId` | `ProposalId` | the sender; a resend keeps it | no |
| `item` | `WorkItemRef` | the sender | yes |
| `state` | `BlockerState`: `Blocked` or `Cleared` | the sender | yes |
| `reason` | `Reason` | the sender | yes |
| `validFrom` | instant | the sender | yes |
| `correction` | `Option<Correction>` | the sender; none on a first version | yes |
| `support` | `NonEmptyArray<EvidenceRef>` | the sender; the route adds digests, labels | pointers and digests |
| `probes` | `ReadonlyArray<ProbeResult>` | the sender names them; the route answers | probes, not answers |
| `head` | `Revision` | the sender: the head it was prepared against | yes |
| `note` | `Option<Note>` | the sender; shown on Benjamin's queue only | no |
| `proposer` | `Proposer` | the route, from the credential | no |
| `digest` | `Digest` | `decide`, by `Digest.rules.ts` | itself |
| `submittedAt` | instant | `envelope.at` of `ProposalSubmitted` | no |

`head` is the captures' `basePublicationRevision`. `statement`, `validUntil` and a status field on the proposal are
gone ([D09], [D10]); the status is where its id sits in the state.

### A version

`Version.value.ts`:

| Field | Type | Holds |
| --- | --- | --- |
| `revision` | `Revision` | the head this accept made |
| `proposalId` | `ProposalId` | the accepted proposal |
| `state`, `reason`, `validFrom` | as the proposal's | the claim |
| `correction`, `support` | as the proposal's | the claim's grounds |
| `probes` | `ReadonlyArray<ProbeResult>` | the probes, answered at accept |
| `recordedAt` | instant | the larger of `lastRecordedAt` and `envelope.at` of the accept |
| `proposer` | `Proposer` | who proposed |
| `ruledBy` | `MemberId` | who accepted |
| `signedWith` | `KeyId` | the passkey that signed |

Two marks are worked out, never stored (my choice): a version is self-accepted when its proposer is a `Person` whose
`memberId` is `ruledBy` (`Separation.rules.ts`), and refuted when a later version's correction refutes its revision.

### The values

| Value | Shape | Mark |
| --- | --- | --- |
| `ProposalId` | a branded id, in the contract's `values/ProposalId.id.ts` | My choice |
| `WorkItemRef` | `goals/<slug>#<step>`, a checked string | Decided, [D07] |
| `Revision` | a non-negative integer | Capture 04 |
| `BlockerState` | `LiteralKit(["Blocked", "Cleared"])` | Decided, [D12]; Unknown is open |
| `Correction` | tagged union: `Changed`, or `Refuted` with `refutes: Revision` | Decided, [D09] |
| `Reason` | tagged union, its tag the reason code | Decided, [D10]; codes and Cleared reason open |
| `EvidenceRef` | `pointer: Pointer`, `digest: Option<Digest>`, `authorship: Authorship` | Decided, [D11] |
| `Pointer` | tagged union of the five kinds below | Checked; shapes lane (opus) |
| `Span` | `unit` (`Line` or `CodePoint`), `start`, `end` | Checked, [gemini-23+kimi-41] |
| `Authorship` | `LiteralKit(["Independent", "SelfSourced", "AuthorUnknown"])` | Decided, [D11] |
| `Proposer` | `Agent`, `Person` or `Recheck`, below | My choice |
| `SessionLabel` | `harness` and `session`, as the CLI reports them | My choice |
| `Ruler` | `memberId`, `role`, `agent: Option<AgentRun>`, `signed: Option<Signed>` | My choice |
| `Signed` | `keyId` and the `digest` the verified assertion signed | My choice |
| `Withdrawal` | `revision`, `at`, `ruledBy`, `signedWith`, `openedAt` | Capture 04; `openedAt` my choice |
| `Digest` | lowercase hex SHA-256 of the JCS (RFC 8785) form, sets sorted by the profile | Checked, [astra-30]; SHA-256 my choice |
| `Note` | the sender's free text, at most 2,000 characters | Decided, [D10]; length my choice |

`Proposer` cases:

- `Agent`: `memberId`, `agent` (the `AgentRun` name), `session: Option<SessionLabel>`, `model: Option<string>`.
  The labels feed [D19]'s page and never grant anything.
- `Person`: `memberId`.
- `Recheck`: `result: ProbeResult`, `against: Revision`; the scheduled recheck raised a challenge.

Pointer kinds (report 07 section 4.5):

| Kind | Fields | Points at |
| --- | --- | --- |
| `GitRange` | `commit`, `path`, `span` | lines of a file at a commit |
| `PullRequest` | `number`, `head` | a pull request at a head SHA |
| `CheckRun` | `runId`, `commit` | a check run's conclusion |
| `PlanRow` | `goal`, `step`, `commit` | a row of a `PLAN.md` at a commit |
| `SessionSegment` | `session`, `span` | a scrubbed `agent-record` segment, by pointer only |

`PlanRow` is report 07's "goal step", renamed so that "step" keeps the one meaning of the work item. My choice.

The digest (Checked): JCS, support and probes sorted by the profile itself, no Unicode normalisation, so NFC and NFD
give two digests. A span counts code points: `"A\u{1F600}B"` is three long.

## Every command

Callers never send a command themselves. The four commands are on `KnowledgeServer.api.ts` only, and a route sends
each after reading what only the server may fill, as catalog's confirm does through
[`CatalogServerApi`][catalog-server-api]. So `decide` stays pure, and a crafted request cannot claim a probe answer,
a source label or a signature. My choice.

| Route | Who may call it | Sends |
| --- | --- | --- |
| `Propose` | an agent with `knowledge:propose`, or a member who is an editor or an admin | `SubmitProposal` |
| `Accept` | a person who is an admin and holds a passkey; never an agent credential | `AcceptProposal` |
| `Reject` | as `Accept` | `RejectProposal` |
| `Withdraw` | as `Accept` | `WithdrawPublication` |
| `ProbeRecheck.cron.ts` | the model host's own schedule | `SubmitProposal`, as a challenge |

- `Propose` reads each pointer through `EvidenceReader` (failing `EvidenceNotFound` if a pointer cannot be read;
  else filling its digest, or none, and its authorship label) and each probe through `ProbeReader`, and sets
  `proposer` from the credential.
- `Accept` reads the pending proposal's probes again ([D12]: true at submit and again at accept).
- Each ruling route verifies the passkey assertion and passes `Signed` in the `ruler`.
- The assertion signs the ruling digest, carried in WebAuthn's challenge field: the digest of `{ organizationId,
  proposalDigest, head, ruling, commandId }`, or `{ organizationId, item, head, ruling, commandId }` for a
  withdrawal. The command id consumes it (Run 08). `Ruling` is `Accept`, `Reject` or `Withdraw`.
- "Benjamin" in code: a person (no `agent` on `CurrentActor` or `ruler`) who is an admin of the item's organization
  and whose assertion verifies against one of his own passkeys. `decide` checks `CurrentActor` matches `cmd.ruler`
  (or `cmd.proposer`), and `mayPropose` checks both the member's role and any `AgentRun.maxRole` are at least
  `editor` ([gemini-12+astra-19]). My choice; open below.

Every input carries `organizationId` and `item`, which `keyOf` reads.

| Command | The rest of its input | Emits |
| --- | --- | --- |
| `SubmitProposal` | the proposal's sent fields, `proposer` | `ProposalSubmitted` |
| `AcceptProposal` | `proposalId`, `digest`, `head`, `probes`, `ruler`, `openedAt` | below |
| `RejectProposal` | `proposalId`, `digest`, `head`, `returnReason`, `ruler`, `openedAt` | `ProposalRejected` |
| `WithdrawPublication` | `head`, `ruler`, `openedAt` | `PublicationWithdrawn` |

`AcceptProposal` emits `ProposalAccepted` and `PublicationVersionPublished` in one transaction. `digest` and `head`
are what Benjamin reviewed. `openedAt` is when he opened the proposal or step on screen, for minutes per ruling
([D18]); my choice.

Every rejection is in `WorkItem/WorkItem.rejection.ts`:

| Rejection | Refuses | When |
| --- | --- | --- |
| `NotPermitted` | all four | a viewer or viewer-capped agent proposes; an agent, non-admin or other org's member rules |
| `NotSigned` | the three rulings | no verified assertion, or it signed another ruling digest |
| `WorkItemWithdrawn` | all four | the item is withdrawn |
| `HeadMoved` | submit, accept, reject, withdraw | the `head` named is not the item's head |
| `ProposalNotFound` | accept, reject, open evidence | no such proposal on this item |
| `NotPending` | accept, reject | the proposal was already ruled on |
| `DigestChanged` | accept, reject | the digest reviewed is not the proposal's |
| `NothingPublished` | withdraw | the item has no version |
| `CorrectionMissing` | submit | the item has a version and the proposal names no correction |
| `NothingToCorrect` | submit | the item has no version and the proposal names a correction |
| `StartsTooEarly` | submit | a Changed starts at or before the start of the current unrefuted version |
| `RefutesUnknownVersion` | submit | `refutes` names no version, or one already refuted |
| `NeedsProbe` | submit | a Cleared or Refuted with no probe, from anyone but Benjamin ([D12], [D13]) |
| `ProbeNotForThisBlocker` | submit | when the current version is Blocked, a Cleared's probe misses its named dependency |
| `ProbeDoesNotHold` | submit, accept | a probe's answer is `Fails` or `NotChecked`, or accept omits a proposal probe |
| `EvidenceNotFound` | `Propose` route, `OpenEvidence` | `EvidenceReader` could not read a pointer (checked before `SubmitProposal`) |
| `AlreadyChallenged` | submit | the recheck raised this version, probe and answer before |
| `ProposalIdTaken` | submit | `proposalId` is already in `pending` or `ruled` |

The names are my choice; their rules come from the decisions, Capture 03 and Run 08 (`NeedsWitness` and
`WitnessNotForThisBlocker` there). `StartsTooEarly` is my choice of rule: a Changed that starts earlier rewrites the
past, which is a Refuted's work. An end date is no rejection: it fails to decode (Checked).

The library adds `CommandIdReused` (Checked, [opus-4+opus-5], [opus-6]): a resend under the same command id returns
the first receipt, other input under it fails, a rejected command is decided again, and the fingerprint leaves out
the actor, so the actor is in every input (`proposer`, `ruler`). `Client.import` and `Rewrite` are never on an Api
(Checked, [own-3], [own-4]).

The named rules of `WorkItem/WorkItem.transition.ts`, which Prove also states as invariants (my choice):
`OnlyAPersonRules`, `OnlyAnAdminRules`, `EveryRulingIsSigned` (checks `Signed` is present and `signedWith` matches
`keyId`; `decide` checks the SHA-256 `rulingDigest` over `ctx.commandId`, since `Transition` receives no `commandId`
per `Aggregate.ts:133-141`), `AcceptedAtTheReviewedHead`, `AWithdrawalIsFinal`, `RecordedTimeNeverGoesBack`,
`AnAgentsClearedCarriesItsProbe`, `AnAgentsRefutedCarriesAProbe`.

## Every event

The five names are Capture 05's.

| Event | Fields | What `evolve` does |
| --- | --- | --- |
| `ProposalSubmitted` | `organizationId`, `item`, `proposal` (with `digest`) | sets `organizationId`/`item` if unset; adds to `pending`; `submittedAt` is `envelope.at` |
| `ProposalAccepted` | `organizationId`, `item`, `proposalId`, `ruledBy`, `signedWith`, `openedAt`, `probes` | moves the id from `pending` to `ruled` |
| `PublicationVersionPublished` | `organizationId`, `item`, `revision`, `proposalId`, `state`, `reason`, `validFrom`, `recordedAt`, `correction`, `support`, `probes`, `proposer`, `ruledBy`, `signedWith` | appends the version (`recordedAt` guarded by `max(lastRecordedAt, envelope.at)`); increments `head`; state becomes `Published` |
| `ProposalRejected` | `organizationId`, `item`, `proposalId`, `ruledBy`, `signedWith`, `openedAt`, `returnReason` | moves the id from `pending` to `ruled` |
| `PublicationWithdrawn` | `organizationId`, `item`, `revision`, `ruledBy`, `signedWith`, `openedAt` | clears `pending`; sets `withdrawal` (`at` is `envelope.at`); increments `head`; terminal |

`decide` computes `recordedAt = max(lastRecordedAt, ctx.now)` (`Aggregate.ts:40-51`, [own-2]) and writes the full
version fields onto `PublicationVersionPublished`, so `WorkItem`, `GetWorkItemVersions` and `VersionRows` read one
self-contained event without reading back into `pending`; `evolve` also sees the envelope ([own-1];
`Aggregate.ts:222-227`) and keeps `lastRecordedAt` non-decreasing. A challenge is a `ProposalSubmitted` whose
proposer is `Recheck`; there is no challenge event (Run 08, my choice).

## Every read

The reads keep the captures' verb names, since [D06] names `ListOpenBlockers`; `GetWorkItemHistory` becomes
`GetWorkItemVersions`, because "History" is taken. My choice.

| Read | Block | Who may ask | Returns |
| --- | --- | --- | --- |
| `GetWorkItem` | query | a member; an agent with `knowledge:read` | the item's answer at two times |
| `ListMyProposals` | query, paged | the proposer: same member and agent name | the caller's proposals |
| `GetWorkItemVersions` | view, by key | Benjamin | every version and the withdrawal |
| `ListReviewQueue` | query, paged | Benjamin | the pending rows, grouped |
| `OpenEvidence` | query | Benjamin | one pointer's excerpt |
| `ListOpenBlockers` | query, paged | Benjamin | the steps Blocked at two times |
| `GetPulse` | query | Benjamin | counts of steps per word |
| `GetReviewMeasures` | query | Benjamin, on the private page | the review load and per-agent numbers |

- `GetWorkItem` takes `item`, `validAt` and `knownAt`, both times required (Checked). It returns a `WorkItemAnswer`:
  `Answered` (state, reason, `validFrom`, `recordedAt`, correction, pointers, sentence), `NotKnown` (sentence) or
  `Withdrawn` (sentence). Pointers, never excerpts or notes ([D10]).
- `ListMyProposals` returns `proposalId`, `item`, `state`, `reason`, `validFrom`, `correction`, `support`, `probes`,
  `head`, `digest`, status, return reason, `submittedAt` and whether the item is withdrawn; no note, no other
  proposer's row. Agents see their own status and no queue (Checked, [astra-2+astra-3], [grok-31]).
- `GetWorkItemVersions` returns each version with both times, its correction, its refuted and self-accepted marks,
  its proposer and ruler, and the withdrawal. It is read `atLeast` an accept's receipt (Checked, [opus-11+opus-12]).
- `ListReviewQueue` returns one `QueueRow` per item and claimed state (excluding withdrawn items): its proposals,
  counts of sessions, sources and independent sources ("3 sessions, 1 source", [D11]), the oldest `submittedAt`,
  probe answers, the Behind and Challenged marks, and the notes ([D10]: his screen only).
- `OpenEvidence` takes `proposalId` and one pointer, and returns the excerpt and whether it still matches its
  digest, or `EvidenceNotFound` if unreadable. Opening it does not make a claim verified (Checked,
  [grok-14+gemini-30+kimi-40]).
- `ListOpenBlockers` takes `validAt` and `knownAt`, reads `VersionRows` and `ProposalRows`, and returns each Blocked
  step once, with its reason, `validFrom` and Challenged mark. A goal 1 fixture asks it at a cutoff ([D06]).
- `GetPulse` takes `validAt` and `knownAt`, and counts the steps per word: Blocked, Not blocked, Not known, Not
  checked, Withdrawn ([D07]: each step once; [D19]: items only). Which steps count is open.
- `GetReviewMeasures` takes a period, reads `ProposalRows` and `VersionRows` (for withdrawal durations), and returns
  queue age, minutes per ruling, and per harness and model the counts proposed, accepted and rejected ([D18],
  [D19]).
- No read pages over an organization-wide order ([D06]), and none serves pending text to another session (Checked,
  [grok-31]).

What the reads stand on (my choice):

| Block | Kind | Feeds |
| --- | --- | --- |
| `VersionRows.projection.ts` into `VersionRows.port.ts` | projection, port | as-of lists, pulse, withdrawal measures |
| `ProposalRows.projection.ts` into `ProposalRows.port.ts` | projection, port | queue, own list, blockers' Challenged, measures |
| `EvidenceReader.port.ts` | port | `OpenEvidence`, the `Propose` route |
| `ProbeReader.port.ts` | port | the routes and the recheck |
| `PlanSteps.port.ts` | port | `GetPulse`: the steps of the goals' plans |

[D06] says lists come from a View. In this repository a list across keys is a projection with a query that waits
for it ([`ItemRows.projection.ts:55`][item-rows], [`ImportOutcomes.query.ts:55`][import-outcomes]), and such a query
takes `atLeast` as a View does (`Query.ts:24-45,134,250`, [opus-11+opus-12]). My choice; if the decision means the
`Domain.View` block itself, the lists become Views keyed by organization.

## The probes

| Probe | Fields | Holds when |
| --- | --- | --- |
| `PullRequestState` | `number`; `is`: `Open`, `Merged` or `Closed` | the pull request is in that state |
| `GoalDone` | `goal` | `bun run beep goals done <goal>` prints the goal complete |
| `CheckConclusion` | `check`, `commit`, `is: Conclusion` | that check concluded so on that commit |
| `FileDigestAtHead` | `path`, `digest` | the file at `main`'s head has that digest |
| `DecisionAnswered` | `decision`, its path without `.md` | the decision's `state` is `answered` |

- The set is closed and decided ([D12]); the names and fields are Run 08's.
- `ProbeAnswer`: `Holds`, `Fails` or `NotChecked` (nothing could look; shown on screen as "Could not check" so it
  never collides with the pulse's "Not checked"). Run 08 says True, False and Unknown. My choice.
- `ProbeResult`: `probe`, `answer`, `at`.
- `Conclusion`: `Success`, `Failure`, `Cancelled`, `Skipped`; the four concrete values of
  `@beep/agent-record-model`'s `Conclusion` ([`Outcome.schema.ts:56`][agent-outcome]), not imported (`NotChecked`
  handles unread results). My choice.
- A `Fails` raises a challenge and changes no publication ([D12]); a `NotChecked` raises nothing.
- The recheck is `ProbeRecheck.cron.ts` in the host, on `apps/model`'s schedule (`ConfirmPlanSweep.host.ts:180-184`,
  Run 08). It is not called a sweep: the repository owns that word. It attaches the current version's `support`
  pointers to the challenge it submits.
- What a challenge proposes (my choice; Benjamin reviews its start before he accepts):

| The current version | The recheck finds | The challenge proposes |
| --- | --- | --- |
| Blocked, on a dependency | that dependency's probe `Holds` | Cleared, Changed, same dependency reason (open below), from the time the probe reports, with that holding probe |
| Cleared | its probe `Fails` | Blocked, Changed, the same reason, from the recheck's time, with `Recheck` carrying the failed `ProbeResult` |

A `Blocked` version whose `FileDigestAtHead` probe fails cannot propose `Cleared` without a dependency probe
([D12]); how a plan-file change challenges a Blocked version is part of open question 4 below.

## The proposed reason codes

Decided: a closed list of about six, no "Other", written with the taxonomy and confirmed by Benjamin ([D10]). The
list below is proposed, not confirmed (open). What `reason` a `Cleared` proposal carries (the same dependency code
rendered in cleared tense, or its own codes) is open below.

| Code | Carries | Words | Its Cleared needs |
| --- | --- | --- | --- |
| `WaitsOnPullRequest` | `number` | Waits on pull request {number} | `PullRequestState` Merged |
| `WaitsOnGoal` | `goal` | Waits on goal {goal} | `GoalDone` |
| `WaitsOnStep` | `goal`, `step` | Waits on step {goal}#{step} | Benjamin's own proposal |
| `WaitsOnDecision` | `decision` | Waits on decision {decision} | `DecisionAnswered` |
| `CheckFailing` | `check` | Check {check} fails | `CheckConclusion` Success |
| `WaitsOnBenjamin` | nothing | Waits on Benjamin | Benjamin's own proposal |

Proposed return reasons, for `RejectProposal` (open): `EvidenceDoesNotSay` ("The evidence does not say so"),
`WrongStep`, `WrongStart`, `AlreadyPublished`, `NotABlocker`, `NeedsAnotherReason`.

## The source labels

| Label | Words | Means |
| --- | --- | --- |
| `Independent` | Independent | someone other than the proposing session wrote the evidence |
| `SelfSourced` | Self-sourced | the proposing session wrote it |
| `AuthorUnknown` | Author unknown | nobody can tell; each commit, until `agent-record` names its session |

- Decided ([D11]): the three labels, self-sourced support may be accepted with its label shown, and the queue counts
  sources, not sessions.
- The route sets the label, never the proposer. A source is one pointer target, its span left out; a session is one
  `SessionLabel`. My choice.

## The states of each record and the words a person reads

The words live once, in the contract's catalogs, and `Sentence.rules.ts` renders each read's sentence from them
([D10]: one table of words). They are lane opinions and my choice, except where a decision is linked (open).

A proposal:

| Status | Words | Means |
| --- | --- | --- |
| `Pending` | Waiting | on Benjamin's queue, whose heading is "Needs you" |
| `Accepted` | Published | a version holds it |
| `Rejected` | Returned | with the return reason's words |

A work item's answer at two times:

| Answer | Words | Means |
| --- | --- | --- |
| `Answered`, `Blocked` | Blocked | the version that applies says Blocked |
| `Answered`, `Cleared` | Not blocked | the version that applies says Cleared |
| `NotKnown` | Not known | no version applies at that time ([D09]) |
| `Withdrawn` | Withdrawn | the publication was withdrawn; terminal |
| no publication (the pulse only) | Not checked | nobody has reported on the step |

Marks:

| Mark | Words | Shown when |
| --- | --- | --- |
| `Changed` | It changed | a version whose correction says the state changed |
| `Refuted` | It was wrong | a version whose correction says an earlier one was wrong |
| refuted | Refuted by v{n} | an earlier version refuted by a later version's revision |
| self-accepted | Self-accepted | Benjamin proposed and accepted it ([D17]) |
| `Recheck` proposer | By probe | the recheck raised it |
| challenged | Challenged | a pending challenge stands against the current version |
| behind | Behind | a pending proposal was prepared against an older head (report 07's "Stale") |

An example sentence: "goals/forms#7 is blocked from 2 Dec 10:00: waits on pull request 1509."

## The two clocks

| Clock | Field | Read argument | Set by | Screen words | Question it answers |
| --- | --- | --- | --- | --- | --- |
| Valid time | `validFrom` | `validAt` | the proposer, reviewed | From (column), As of (picker) | What do we now know of that day? |
| Recorded time | `recordedAt` | `knownAt` | `ctx.now` / `envelope.at` of the accept | Learned (column), As known on (picker) | What did we know on that day? |

The table is Checked; the screen words are a lane's (muse) and my choice. `submittedAt` (queue age) and `openedAt`
(minutes per ruling) are measures, not clocks.

The fold, `AsOf.rules.ts` (Checked; the refuted step is Run 08's):

1. If the item is withdrawn, the answer is `Withdrawn`, at every time.
2. Keep the versions whose `recordedAt` is at or before `knownAt`.
3. Drop every version whose revision is named by `refutes` of any version kept in step 2 (so a refutation of a
   refutation does not resurrect the first version).
4. Keep those whose `validFrom` is at or before `validAt`.
5. If none is left, the answer is `NotKnown`; otherwise the version with the latest `validFrom` (breaking ties by
   highest revision) answers. Because `Changed` starts strictly after the current version, a backdated `Refuted` of
   an older version fixes earlier times without clobbering a later `Changed`.

T-17: v1 Blocked from 1 Dec 09:00, recorded 1 Dec 12:00; v2 Cleared from 2 Dec 10:00, Changed, recorded 3 Dec 09:00;
withdrawn 4 Dec 09:00.

| `validAt` | `knownAt` | Answer |
| --- | --- | --- |
| 2 Dec 12:00 | 2 Dec 18:00 | Blocked |
| 2 Dec 12:00 | 3 Dec 10:00 | Not blocked |
| 2 Dec 09:59 | 3 Dec 10:00 | Blocked |
| 1 Dec 15:00 | 3 Dec 10:00 | Blocked |
| any | any, once withdrawn | Withdrawn |

The wrong-start variant: v1 Blocked from 1 Dec, recorded 1 Dec; v2, recorded 4 Dec, refutes v1 and says Blocked from
3 Dec. Then 2 Dec known on 2 Dec reads Blocked, 2 Dec known on 5 Dec reads Not known, 3 Dec known on 5 Dec reads
Blocked.

## The files of `packages/knowledge/domain`

Each kind below is one the [map] allows in a domain, and the layout follows the catalog domain
([`package.json`][catalog-pkg]). The file names are my choice.

```text
packages/knowledge/domain/
  src/
    Knowledge.model.ts            .model.ts     the Domain.Model, KnowledgeModelPorts and KnowledgeHandlers
    Knowledge.api.ts              .api.ts       every command and read, for stories and Verify
    KnowledgeMember.api.ts        .api.ts       the reads a member or an agent may ask
    KnowledgeServer.api.ts        .api.ts       the four commands, sent only by the routes and the recheck
    Knowledge.memory.ts           .memory.ts    the ports' in-memory twins merged as one Layer
    internal/identity.ts                        the package's identity, as catalog's
    Actor/
      Actor.context.ts            .context.ts   CurrentActor
      Session.middleware.ts       .middleware.ts
    WorkItem/
      WorkItem.aggregate.ts       .aggregate.ts
      WorkItem.state.ts           .state.ts
      WorkItem.transition.ts      .transition.ts the named rules
      WorkItem.rejection.ts       .rejection.ts every rejection
      AsOf.rules.ts               .rules.ts     the fold
      Correction.rules.ts         .rules.ts     Changed and Refuted against the versions
      Digest.rules.ts             .rules.ts     the proposal digest and the ruling digest
      Separation.rules.ts         .rules.ts     who may propose and rule; self-accepted
      GetWorkItem.query.ts        .query.ts     GetWorkItem and GetWorkItemLive
      GetWorkItemVersions.view.ts .view.ts      GetWorkItemVersions and GetWorkItemVersionsLive
      VersionRows.projection.ts   .projection.ts VersionRows and VersionRowsLive
      VersionRows.port.ts         .port.ts
      VersionRows.memory.ts       .memory.ts
      commands/
        SubmitProposal.command.ts, AcceptProposal.command.ts, RejectProposal.command.ts,
        WithdrawPublication.command.ts                    .command.ts
        WorkItemCommand.union.ts                          .union.ts
      events/
        ProposalSubmitted.event.ts, ProposalAccepted.event.ts, PublicationVersionPublished.event.ts,
        ProposalRejected.event.ts, PublicationWithdrawn.event.ts   .event.ts
        WorkItemEvent.union.ts                            .union.ts
      values/
        Proposal, Version, Proposer, SessionLabel, Ruler, Signed, Withdrawal   .value.ts
    Review/
      ListReviewQueue.query.ts, ListMyProposals.query.ts, OpenEvidence.query.ts,
      GetReviewMeasures.query.ts                          .query.ts (each with its *Live Layer)
      ProposalRows.projection.ts                          .projection.ts (with ProposalRowsLive)
      ProposalRows.port.ts, EvidenceReader.port.ts, ProbeReader.port.ts   .port.ts
      ProposalRows.memory.ts, EvidenceReader.memory.ts, ProbeReader.memory.ts   .memory.ts
      Queue.rules.ts              .rules.ts     grouping, source counts, Behind and Challenged
      values/QueueRow.value.ts, values/ReviewMeasures.value.ts
    Pulse/
      ListOpenBlockers.query.ts, GetPulse.query.ts        .query.ts (each with its *Live Layer)
      PlanSteps.port.ts           .port.ts
      PlanSteps.memory.ts         .memory.ts
      values/PulseCounts.value.ts
    Sentence.rules.ts             .rules.ts     each read's ...Sentence helper, from the contract's catalogs
  test/
    Identity.test.ts              smoke test from create-package
    Exports.test.ts               pattern keys match Kinds.schema.ts; no ./*.query or ./*.projection; internal null
    Values.property.test.ts       TestSchema.Asserts generation and round trips; an end date fails; code-point spans
    Digest.test.ts                ruling digest changes on ruling, head, org or commandId
    Digest.property.test.ts       reordered support/probes give one digest; NFC and NFD give two
    AsOf.property.test.ts         the fold, T-17 both sides of 10:00, wrong-start, correction of a correction
    WorkItem.story.test.ts        submit, accept, reject, withdraw, probes, corrections, resend, recordedAt, recheck
    Separation.story.test.ts      agent, viewer, non-admin, stranger, stale-digest, self-accepted on two identities
    Reads.story.test.ts           queue, own list, OpenEvidence, versions, blockers at cutoff, pulse, measures, notes
    Api.test.ts                   KnowledgeServer lists 4 commands, KnowledgeMember reads only, no import or Rewrite
    WorkItem.prove.test.ts        the eight named rules as invariants
    Knowledge.verify.test.ts      Verify's assumptions asserted, with Knowledge.lock.json
```

The suffixes verified, quoting [the map][map], whose "Layers" column lists `domain` for each: `.value.ts`
("one value object"), `.rules.ts` ("functions that ask for no service"), `.union.ts` ("one tagged union"),
`.command.ts` ("one Domain.Command, its events and its rejections"), `.event.ts` ("one Domain.Event and what it
makes of a state"), `.state.ts`, `.transition.ts` ("the rules of a step, each by its name"), `.aggregate.ts`,
`.context.ts` ("one Domain.RequestContext"), `.middleware.ts` ("one RpcMiddleware.Service"), `.model.ts` ("the
Domain.Model, and the Layer that merges its blocks' Lives"), `.api.ts`, `.view.ts`, `.query.ts`, `.projection.ts`,
`.rejection.ts` ("a failure several callers handle"), `.port.ts`, `.ports.ts`, `.handler.ts`, `.handlers.ts` and
`.memory.ts` ("the ports' in-memory twins"). As in `packages/catalog/domain` (`ImportOutcomes.query.ts:71`,
`Catalog.model.ts:209`), each `.query.ts`, `.view.ts` and `.projection.ts` exports its own `*Live` Layer, merged as
`KnowledgeHandlers` in `Knowledge.model.ts`; `.handler.ts`, `.handlers.ts` and `Knowledge.ports.ts` join in goal 2
for the HTTP routes of `Knowledge.contract.ts`. The test suffixes `.story.test.ts`, `.property.test.ts`,
`.prove.test.ts` and `.verify.test.ts` are those of `packages/catalog/domain/test/`.

`create-package` starts `package.json` with `{"./package.json": "./package.json"}` (`CreatePackage.data.ts:94`).
Goal 1 adds the pattern keys for the kinds `knowledge-domain` declares (`Kinds.schema.ts`): `./*.aggregate`,
`./*.api`, `./*.command`, `./*.context`, `./*.event`, `./*.memory`, `./*.middleware`, `./*.model`, `./*.port`,
`./*.rejection`, `./*.rules`, `./*.state`, `./*.value`, `./*.view`, and `"./internal/*": null` (PS-3). Goal 2 adds
`./*.handler`, `./*.handlers` and `./*.ports` when HTTP endpoint handlers join. No `./*.query` or `./*.projection`:
neither kind has an export (`Kinds.schema.ts:421,630,633`).

Kinds not used in the pilot: `.decision.ts` (ruled out, [R07] section 4.1), `.policy.ts`, `.saga.ts`, `.stream.ts`,
`.rewrite.ts` (never on an Api), `.compaction.ts`, `.external.ts` (until goal 2 checks it in npm beta.88),
`.reference.ts`, `.sealed.ts`, `.schema.ts`, `.metrics.ts`.

The contract (my choice), `packages/knowledge/contract/src/`: in goal 1, `values/ProposalId.id.ts` and the values
`WorkItemRef`, `Revision`, `BlockerState`, `Correction`, `Reason`, `ReturnReason`, `EvidenceRef`, `Pointer`, `Span`,
`Authorship`, `Probe`, `ProbeAnswer`, `ProbeResult`, `Conclusion`, `Digest`, `Note`, `ProposalStatus` and
`WorkItemAnswer`, each a `.value.ts` under `values/` (`Kinds.schema.ts:465,475`), plus the `@beep/locale` catalogs
`Reason`, `ReturnReason`, `ProposalStatus`, `WorkItemAnswer`, `Authorship`, `Correction` and `ProbeAnswer`, each a
`.catalog.ts` (tested by `packages/knowledge/contract/test/Catalogs.test.ts`); in goal 2, `Propose.payload.ts`,
`Ruling.payload.ts` and `Knowledge.contract.ts` (the routes' HTTP groups, added when routes exist so fallow finds no
unused exports in goal 1). The host (goal 2, my choice): an `.adapter.ts` per port, a `.table.ts` per D1 table,
`Knowledge.http.ts`, `Knowledge.cli.ts` (explicit `propose` command calling the `Propose` HTTP route plus
`toCli(KnowledgeMemberApi)` reads) mounted on `packages/knowledge/host/src/bin.main.ts` and forwarded by
`bun run beep knowledge <command>` (`commands-only.md:28-37`, `Groups.command.ts:119`), `Knowledge.mcp.ts` (`toMcp`,
reads only), `ProbeRecheck.cron.ts` and `Knowledge.host.ts`; and in `packages/access`, the scopes
`knowledge:propose` and `knowledge:read` beside `items:read` in [`McpIssuer.config.ts:32,81,100`][mcp-issuer] and
[`DeviceGrant.config.ts:60,69-72`][device-grant].

## The goals, in order

| # | Goal | Builds | Done when |
| --- | --- | --- | --- |
| 1 | `goals/knowledge-domain` | the contract and domain, test first, in [R07]'s 13 steps | hosted CI green; `beep goals done` |
| 2 | `goals/knowledge-surfaces` | passkey proof, host, scopes, routes, CLI, MCP reads, signing page, recheck | hosted CI green; staging T-17 + real step; `beep goals done` |
| 3 | `goals/knowledge-app` | `apps/knowledge`: queue, versions, pulse, measures page; paired run | hosted CI green; screens verified; paired run recorded; `beep goals done` |

The slugs are my choice; the order and contents are [D03], [D05] and [R07] section 7. Each goal is done only when
`bun run beep goals done <slug>` prints it complete.

Later, each when its gate is met ([D01]):

| Later | When |
| --- | --- |
| An offline submit queue | a machine is shown to work disconnected ([D20]) |
| A second person who rules | Benjamin names one ([D02]) |
| Private and released sources | a second reader exists ([D11]) |
| A write MCP server | the CLI route is proven ([D14]) |
| A list served at session start | the paired run counts more rescues than regressions ([D15], [R07]) |
| A cap on the queue | a month of measures ([D18]) |
| Versions with an end | a new decision ([D09]) |
| Keyword or vector retrieval | a measured miss rate ([R07]) |
| Markdown or JSON-LD exports, PROV-O | a reader that is not a model, or the ontology generator, admits it ([R07]) |
| The epistemics and text ports | the substrate ports merge ([R07]) |

Not in the pilot and not planned: bulk accept ([D18]), per-agent numbers on the pulse ([D19]).

## Names this repository already owns

| Owned name | Its meaning here | So this design says |
| --- | --- | --- |
| Decision | one question and its answer in a file ([`docs/terms/decision.md:4`][term-decision]) | Ruling, for Accept, Reject, Withdraw |
| Outcome | the import's five row outcomes ([`docs/terms/outcome.md:4`][term-outcome]) | Accepted and Rejected are statuses; command receipts |
| History | a lane's file under `goals/<slug>/history/` ([`docs/terms/history.md:4`][term-history]) | versions: `GetWorkItemVersions` |
| Taken back | undoing a confirmed import ([`docs/ui.md:45`][ui]) | Withdrawn |
| Sweep | a change across files because a rule changed ([`docs/terms/sweep.md:4`][term-sweep]) | the recheck |
| Claim | `agent-record`: two witness records are one run ([`closed.md:14`][agent-record-closed]) | prose only; code says proposal, version |
| Witness | `agent-record`'s layer; the briefings MCP server ([`closed.md:14`][agent-record-closed]) | prose only; code says probe |
| Source | `agent-record`: one harness's store (`SourceReader`, [`closed.md:14`][agent-record-closed]) | [D11]'s count only; the type is `Authorship` |
| Scope | an OAuth scope in `packages/access` ([`McpIssuer.config.ts:32,81`][mcp-issuer]) | that meaning only; the tenant is the organization |
| Answer | the catalog domain's `packages/catalog/domain/src/Answer/` | `WorkItemAnswer` |
| Challenge | WebAuthn's challenge field | only a disagreement; the field carries the ruling digest |
| Step | a plan row, built as one pull request ([`docs/terms/step.md:4`][term-step]) | the same: the work item |
| Proposal | "the app proposes, the person decides" ([`proposals.md:1-15`][proposals]) | the same sense |
| Needs you | the review region's rows waiting for the person ([`docs/ui.md:43-44`][ui]) | the same: the queue's heading |
| Command | one `*.command.ts` on a CLI ([`command.md:4`][term-command]), and the map's kind ([`map.md:25`][map]) | both, as the repository has them |

"Publication" is no glossary term; [`docs/publication.md:1-8`][publication] means pushing a branch. The decisions
use it, so it stays.

## Open, for Benjamin

Most consequential first. Each has two to four options; the first is the recommendation.

1. **The first reason codes** ([D10] leaves the list to him; before goal 1).
   - Recommended: the six above. Each names its dependency, and two need his own proposal to clear.
   - Run 08's five, without `WaitsOnStep`: a step-on-step wait is then `WaitsOnBenjamin`.
   - The six plus a `StepDone` probe: amends [D12]'s closed set of five.
2. **What reason a Cleared proposal carries** (before goal 1).
   - Recommended: the same dependency `Reason` code as the `Blocked` version it clears, rendered with a
     cleared-tense catalog entry (such as "Pull request {number} merged", "Goal {goal} is done", "Cleared by
     Benjamin"). Keeps one closed list of six codes and pairs directly with `ProbeNotForThisBlocker`.
   - Separate `ClearedReason` codes (such as `PullRequestMerged`, `GoalCompleted`, `ClearedByBenjamin`).
   - `reason` on `Blocked` only; `Cleared` renders from its probe or "Cleared by Benjamin".
3. **The other proposals of a queue row when one is accepted** (before goal 1).
   - Recommended: those with the same state and reason close as "Already published" in the same commit; the rest
     stay, marked Behind. Fewer touches, and nothing is accepted in bulk.
   - All stay, marked Behind, and each needs its own ruling.
   - All close in the same commit.
4. **What raises a plan's challenge** ([D08]).
   - Recommended: only probes on cited evidence (`FileDigestAtHead` on the plan rows a version cites); on a Blocked
     version, a changed digest flags the row for Benjamin's review without bypassing [D12]'s witness rule for
     Cleared.
   - A recheck that also reads every plan's blocker headings (44 of 96 plans, three spellings) and Waits-on columns.
5. **Unknown as a claimed state** (before goal 1).
   - Recommended: no; only Blocked and Cleared, and "Not known" where no version applies.
   - Yes: a third state, "Unknown", that Benjamin accepts when nobody knows.
6. **Return reasons on a rejection** (before goal 1).
   - Recommended: the closed list above, so a return carries no instruction.
   - The closed list plus one line of his own words.
   - Free text only.
7. **A start later than the submit time** (before goal 1).
   - Recommended: refused, so nothing is published about the future (`StartsInTheFuture`).
   - Allowed, and shown with its start.
8. **Which steps the pulse counts.**
   - Recommended: the steps of goals not yet complete, whose plan status is not `done` or `dropped`.
   - Every step of every plan.
   - Only steps with a publication.
9. **The screen words.**
   - Recommended: the tables above (with `ProbeAnswer.NotChecked` shown as "Could not check").
   - "Cleared" on screen in place of "Not blocked".
   - "Taken back" for a withdrawal, which the import already uses for another act.
10. **Who rules, in code.**
    - Recommended: any admin of the organization with a registered passkey; a second person is then a role, not a
      change of code.
    - Benjamin's member id only.
11. **Where passkeys are stored in goal 2.**
    - Recommended: on the existing PostgreSQL auth store where [`Passkey.config.ts:28`][passkey] already runs
      (`PluginStores.Enum.Postgres`), avoiding a second passkey table.
    - Add a D1 `Passkey.table.ts` and switch `Passkey.config.ts` to `PluginStores.Enum.Both`.
12. **A lost passkey.**
    - Recommended: two passkeys registered from the start.
    - One passkey and a recovery path.
    - One passkey, the risk accepted.

[D01]: ../decisions/2026-12-09-the-packet-covers-the-whole-design-pilot-first.md
[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D03]: ../decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md
[D04]: ../decisions/2026-12-09-the-knowledge-model-is-a-fourth-model-in-apps-model.md
[D05]: ../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D07]: ../decisions/2026-12-09-a-work-item-is-a-goal-step.md
[D08]: ../decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md
[D09]: ../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D12]: ../decisions/2026-12-09-every-cleared-carries-a-witness.md
[D13]: ../decisions/2026-12-09-a-refuted-correction-needs-a-witness-or-is-benjamins-own.md
[D14]: ../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md
[D15]: ../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md
[D16]: ../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[D18]: ../decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md
[D19]: ../decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md
[D20]: ../decisions/2026-12-09-the-pilot-has-no-offline-queue.md
[R07]: ../research/07-the-lanes-merged-and-checked.md
[R08]: ../research/08-a-divergent-run-on-six-frames.md
[C03]: ../capture/03-Module-Design.md
[C04]: ../capture/04-Data-Dictionary.md
[C05]: ../capture/05-Taxonomy.md
[map]: ../../../docs/map.md
[kinds]: ../../../packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
[ui]: ../../../docs/ui.md
[proposals]: ../../../docs/standards/proposals.md
[new-packages]: ../../../docs/standards/new-packages.md
[publication]: ../../../docs/publication.md
[term-decision]: ../../../docs/terms/decision.md
[term-outcome]: ../../../docs/terms/outcome.md
[term-history]: ../../../docs/terms/history.md
[term-sweep]: ../../../docs/terms/sweep.md
[term-step]: ../../../docs/terms/step.md
[term-command]: ../../../docs/terms/command.md
[agent-outcome]: ../../../packages/foundation/modeling/agent-record-model/src/Outcome.schema.ts
[agent-record-closed]: ../../../goals/agent-record/history/2026-12-04-closed.md
[catalog-pkg]: ../../../packages/catalog/domain/package.json
[item-aggregate]: ../../../packages/catalog/domain/src/Item/Item.aggregate.ts
[item-rows]: ../../../packages/catalog/domain/src/Item/ItemRows.projection.ts
[import-outcomes]: ../../../packages/catalog/domain/src/Draft/ImportOutcomes.query.ts
[catalog-server-api]: ../../../packages/catalog/domain/src/CatalogServer.api.ts
[model-runtime]: ../../../apps/model/src/ModelRuntime.host.ts
[model-route]: ../../../apps/model/src/Model.route.ts
[passkey]: ../../../packages/access/host/src/Passkey.config.ts
[mcp-items]: ../../../packages/access/host/src/McpItems.http.ts
[mcp-issuer]: ../../../packages/access/host/src/McpIssuer.config.ts
[device-grant]: ../../../packages/access/host/src/DeviceGrant.config.ts
