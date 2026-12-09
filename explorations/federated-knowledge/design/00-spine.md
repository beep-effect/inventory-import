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

Three decisions leave a fact not checked, and a goal step checks each:

- [D04]: whether the fourth model keeps its receipts forever, as `modelRetention` does today ([file][retention]).
- [D11]: whether `agent-record` can name the session that wrote a commit. Until it can, such a source is "author
  unknown".
- [D16]: whether the passkey plugin of `packages/access` can sign the ruling digest. Goal 2 proves it first.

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
| Library | `@alchemy.run/domain` 2.0.0-beta.88-bd9d55b on Effect 4.2.1; nothing vendored | Checked |
| Where the model runs | `apps/model`, its fourth model beside Usernames, Usage and Catalog | Decided, [D04] |
| Model routes | `/knowledge/member` and `/knowledge/server`, as catalog's | My choice |
| One work item | one Durable Object | Decided, [D06] |
| Lists across items | D1 tables in the site's database, written by projections | Lane (opus); my choice |
| Receipts | kept forever, if `modelRetention` covers the fourth model | Repository; not checked |
| Caller routes | `Knowledge.http.ts`: the site Worker mounts it in goal 2, `apps/knowledge` later | My choice |
| Screens | `apps/knowledge`, its own Worker, bound to `apps/model` | Decided, [D05] |

- **Why a contract package.** Only a contract exports `.id.ts` files ([kinds]), and a domain may not hold
  `.catalog.ts`, the words for the cases of a schema ([map]). The ids and the words are what the CLI, the MCP route,
  the domain's sentences and `apps/knowledge` share. My choice; [D03] names only the domain.
- **Why the site Worker in goal 2.** `apps/model` has no public address, `apps/knowledge` comes after the CLI and
  MCP surface ([D05]), and the site already serves the read-only MCP route ([`McpItems.http.ts`][mcp-items]).
  Whether a `.http.ts` of a context's host may be mounted there is not checked.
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

Beta.88 has no command target, so routing reads the input (Checked). The [catalog's `Item`][item-aggregate] keys by
organization, `/` and SKU, the pattern followed here.

Not built ([D06], [R07]): Journal, CommandReceipt, OutboxEntry, ProjectionCheckpoint, event position, a Scope
entity, a Decision entity, SupportMember, SourceRevision, private and released source classes, `validUntil`.

## The state's fields

`WorkItem/WorkItem.state.ts` is a tagged union of three variants:

| Variant | Means |
| --- | --- |
| `Unpublished` | No version accepted yet; proposals may wait. |
| `Published` | At least one version accepted. |
| `Withdrawn` | Withdrawn, terminal: no later proposal brings it back (Capture 04). |

| Field | Type | Holds | Variants |
| --- | --- | --- | --- |
| `organizationId` | `OrganizationId` | the tenant | all |
| `item` | `WorkItemRef` | the step | all |
| `head` | `Revision` | 0 at first; each accept and the withdrawal add 1 (Capture 04) | all |
| `pending` | `HashMap<ProposalId, Proposal>` | proposals waiting for a ruling | all |
| `ruled` | `HashSet<ProposalId>` | the ids already accepted or rejected | all |
| `versions` | `ReadonlyArray<Version>` | accepted versions, by revision | `Published`, `Withdrawn` |
| `lastRecordedAt` | `Option<instant>` | the latest `recordedAt`, so it never decreases | all |
| `withdrawal` | `Withdrawal` | when, by whom, at which revision | `Withdrawn` |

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
| `support` | non-empty `ReadonlyArray<EvidenceRef>` | the sender; the route adds digests, labels | both |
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
| `ProposalId` | a branded id, in the contract's `ProposalId.id.ts` | My choice |
| `WorkItemRef` | `goals/<slug>#<step>`, a checked string | Decided, [D07] |
| `Revision` | a non-negative integer | Capture 04 |
| `BlockerState` | `LiteralKit(["Blocked", "Cleared"])` | Decided, [D12]; Unknown is open |
| `Correction` | tagged union: `Changed`, or `Refuted` with `refutes: Revision` | Decided, [D09] |
| `Reason` | tagged union, its tag the reason code | Decided, [D10]; codes open |
| `EvidenceRef` | `pointer: Pointer`, `digest: Option<Digest>`, `authorship: Authorship` | Decided, [D11] |
| `Pointer` | tagged union of the five kinds below | Checked; shapes lane (opus) |
| `Span` | `unit` (`Line` or `CodePoint`), `start`, `end` | Checked |
| `Authorship` | `LiteralKit(["Independent", "SelfSourced", "AuthorUnknown"])` | Decided, [D11] |
| `Proposer` | `Agent`, `Person` or `Recheck`, below | My choice |
| `SessionLabel` | `harness` and `session`, as the CLI reports them | My choice |
| `Ruler` | `memberId`, `role`, `agent: Option<AgentRun>`, `signed: Option<Signed>` | My choice |
| `Signed` | `keyId` and the `digest` the verified assertion signed | My choice |
| `Withdrawal` | `revision`, `at`, `ruledBy`, `signedWith` | Capture 04 |
| `Digest` | the digest of the JCS (RFC 8785) form, sets sorted by the profile | Checked |
| `Note` | the sender's free text | Decided, [D10] |

`Proposer` cases:

- `Agent`: `memberId`, `agent` (the `AgentRun` name), `session: Option<SessionLabel>`, `model: Option<string>`.
  The labels feed [D19]'s page and never grant anything.
- `Person`: `memberId`.
- `Recheck`: `probe`; the scheduled recheck raised a challenge.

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

- `Propose` reads each pointer through `EvidenceReader` (its digest, or none, and its author) and each probe through
  `ProbeReader`, and sets `proposer` from the credential.
- `Accept` reads the probes again ([D12]: true at submit and again at accept).
- Each ruling route verifies the passkey assertion and passes `Signed` in the `ruler`.
- The assertion signs the ruling digest, carried in WebAuthn's challenge field: the digest of `{ proposal digest,
  head, ruling, commandId }`, or `{ item, head, ruling, commandId }` for a withdrawal. The command id consumes it
  (Run 08). `Ruling` is `Accept`, `Reject` or `Withdraw`.
- "Benjamin" in code: a person (no `agent`) who is an admin of the item's organization and whose assertion verifies
  against one of his own passkeys. My choice; open below.

Every input carries `organizationId` and `item`, which `keyOf` reads.

| Command | The rest of its input | Emits |
| --- | --- | --- |
| `SubmitProposal` | the proposal's sent fields, `proposer` | `ProposalSubmitted` |
| `AcceptProposal` | `proposalId`, `digest`, `head`, `probes`, `ruler`, `openedAt` | below |
| `RejectProposal` | `proposalId`, `digest`, `head`, `returnReason`, `ruler`, `openedAt` | `ProposalRejected` |
| `WithdrawPublication` | `head`, `ruler`, `openedAt` | `PublicationWithdrawn` |

`AcceptProposal` emits `ProposalAccepted` and `PublicationVersionPublished` in one transaction. `digest` and `head`
are what Benjamin reviewed. `openedAt` is when he opened the proposal on screen, for minutes per ruling ([D18]); my
choice.

Every rejection is in `WorkItem/WorkItem.rejection.ts`:

| Rejection | Refuses | When |
| --- | --- | --- |
| `NotPermitted` | all four | a viewer proposes; an agent, a non-admin or another organization's member rules |
| `NotSigned` | the three rulings | no verified assertion, or it signed another ruling digest |
| `WorkItemWithdrawn` | submit, accept, withdraw | the item is withdrawn |
| `HeadMoved` | submit, accept, withdraw | the `head` named is not the item's head |
| `ProposalNotFound` | accept, reject | no such proposal on this item |
| `NotPending` | accept, reject | the proposal was already ruled on |
| `DigestChanged` | accept, reject | the digest reviewed is not the proposal's |
| `NothingPublished` | withdraw | the item has no version |
| `CorrectionMissing` | submit | the item has a version and the proposal names no correction |
| `NothingToCorrect` | submit | the item has no version and the proposal names a correction |
| `StartsTooEarly` | submit | a Changed starts at or before the start of the version it changes |
| `RefutesUnknownVersion` | submit | `refutes` names no version, or one already refuted |
| `NeedsProbe` | submit | a Cleared or Refuted with no probe, from anyone but Benjamin ([D12], [D13]) |
| `ProbeNotForThisBlocker` | submit | a Cleared's probe is not of the dependency the Blocked version names |
| `ProbeDoesNotHold` | submit, accept | a probe's answer is `Fails` or `NotChecked` |
| `EvidenceNotFound` | submit | the route could not read a pointer |
| `AlreadyChallenged` | submit | the recheck raised this version, probe and answer before |
| `ProposalIdTaken` | submit | another proposal on this item has the id |

The names are my choice; their rules come from the decisions, Capture 03 and Run 08 (`NeedsWitness` and
`WitnessNotForThisBlocker` there). `StartsTooEarly` is my choice of rule: a Changed that starts earlier rewrites the
past, which is a Refuted's work. An end date is no rejection: it fails to decode (Checked).

The library adds `CommandIdReused` (Checked): a resend under the same command id returns the first receipt, other
input under it fails, a rejected command is decided again, and the fingerprint leaves out the actor, so the actor is
in every input (`proposer`, `ruler`). `Client.import` and `Rewrite` are never on an Api (Checked).

The named rules of `WorkItem/WorkItem.transition.ts`, which Prove also states as invariants (my choice):
`OnlyAPersonRules`, `OnlyAnAdminRules`, `EveryRulingIsSigned`, `AcceptedAtTheReviewedHead`, `AWithdrawalIsFinal`,
`RecordedTimeNeverGoesBack`, `AnAgentsClearedCarriesItsProbe`, `AnAgentsRefutedCarriesAProbe`.

## Every event

The five names are Capture 05's.

| Event | Fields | What `evolve` does |
| --- | --- | --- |
| `ProposalSubmitted` | `proposal` (with `digest`) | adds it to `pending`; `submittedAt` is `envelope.at` |
| `ProposalAccepted` | `proposalId`, `ruledBy`, `signedWith`, `openedAt`, `probes` | moves the id to `ruled` |
| `PublicationVersionPublished` | `revision`, `proposalId` | adds the version; sets its `recordedAt` |
| `ProposalRejected` | `proposalId`, `ruledBy`, `signedWith`, `openedAt`, `returnReason` | moves the id to `ruled` |
| `PublicationWithdrawn` | `revision`, `ruledBy`, `signedWith`, `openedAt` | sets `withdrawal`; terminal |

`evolve` sees the envelope (Checked), so `recordedAt` is the larger of `lastRecordedAt` and `envelope.at`; whether
the platform already guarantees that is not checked. A challenge is a `ProposalSubmitted` whose proposer is
`Recheck`; there is no challenge event (Run 08, my choice).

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
- `ListMyProposals` returns `proposalId`, `item`, `state`, `reason`, status, return reason and `submittedAt`; no
  note, no other proposer's row. Agents see their own status and no queue (Checked).
- `GetWorkItemVersions` returns each version with both times, its correction, its refuted and self-accepted marks,
  its proposer and ruler, and the withdrawal. It is read `atLeast` an accept's receipt (Checked).
- `ListReviewQueue` returns one `QueueRow` per item and claimed state: its proposals, counts of sessions, sources
  and independent sources ("3 sessions, 1 source", [D11]), the oldest `submittedAt`, probe answers, the Behind and
  Challenged marks, and the notes ([D10]: his screen only).
- `OpenEvidence` takes `proposalId` and one pointer, and returns the excerpt and whether it still matches its
  digest. Opening it does not make a claim verified (Checked).
- `ListOpenBlockers` takes `validAt` and `knownAt`, and returns each Blocked step once, with its reason, `validFrom`
  and Challenged mark. A goal 1 fixture asks it at a cutoff ([D06]).
- `GetPulse` takes `validAt` and `knownAt`, and counts the steps per word: Blocked, Not blocked, Not known, Not
  checked, Withdrawn ([D07]: each step once; [D19]: items only). Which steps count is open.
- `GetReviewMeasures` takes a period, and returns queue age, minutes per ruling, and per harness and model the
  counts proposed, accepted and rejected ([D18], [D19]).
- No read pages over a scope-wide order ([D06]), and none serves pending text to another session (Checked).

What the reads stand on (my choice):

| Block | Kind | Feeds |
| --- | --- | --- |
| `VersionRows.projection.ts` into `VersionRows.port.ts` | projection, port | the as-of reads and the pulse |
| `ProposalRows.projection.ts` into `ProposalRows.port.ts` | projection, port | queue, own list, measures |
| `EvidenceReader.port.ts` | port | `OpenEvidence`, the `Propose` route |
| `ProbeReader.port.ts` | port | the routes and the recheck |
| `PlanSteps.port.ts` | port | `GetPulse`: the steps of the goals' plans |

[D06] says lists come from a View. In this repository a list across keys is a projection with a query that waits
for it ([`ItemRows.projection.ts`][item-rows]), and such a query takes `atLeast` as a View does. My choice; if the
decision means the `Domain.View` block itself, the lists become Views keyed by organization.

## The probes

| Probe | Fields | Holds when |
| --- | --- | --- |
| `PullRequestState` | `number`; `is`: `Open`, `Merged` or `Closed` | the pull request is in that state |
| `GoalDone` | `goal` | `bun run beep goals done <goal>` prints the goal complete |
| `CheckConclusion` | `check`, `commit`, `is: Conclusion` | that check concluded so on that commit |
| `FileDigestAtHead` | `path`, `digest` | the file at `main`'s head has that digest |
| `DecisionAnswered` | `decision`, its path without `.md` | the decision's `state` is `answered` |

- The set is closed and decided ([D12]); the names and fields are Run 08's.
- `ProbeAnswer`: `Holds`, `Fails` or `NotChecked` (nothing could look). Run 08 says True, False and Unknown;
  renamed so that "Unknown" is not used twice. My choice.
- `ProbeResult`: `probe`, `answer`, `at`.
- `Conclusion`: `Success`, `Failure`, `Cancelled`, `Skipped`; the meaning of `@beep/agent-record-model`'s, not
  imported. My choice.
- A `Fails` raises a challenge and changes no publication ([D12]); a `NotChecked` raises nothing.
- The recheck is `ProbeRecheck.cron.ts` in the host, on the model host's own schedule (Run 08). It is not called a
  sweep: the repository owns that word.
- What a challenge proposes (my choice; Benjamin reviews its start before he accepts):

| The current version | The recheck finds | The challenge proposes |
| --- | --- | --- |
| Blocked, on a dependency | that dependency's probe `Holds` | Cleared, Changed, from the time the probe reports |
| Cleared | its probe `Fails` | Blocked, Changed, the same reason, from the recheck's time |

## The proposed reason codes

Decided: a closed list of about six, no "Other", written with the taxonomy and confirmed by Benjamin ([D10]). The
list below is proposed, not confirmed (open).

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
| self-accepted | Self-accepted | Benjamin proposed and accepted it ([D17]) |
| `Recheck` proposer | By probe | the recheck raised it |
| challenged | Challenged | a pending challenge stands against the current version |
| behind | Behind | a pending proposal was prepared against an older head (report 07's "Stale") |

An example sentence: "goals/forms#7 is blocked from 2 Dec 10:00: waits on pull request 1509."

## The two clocks

| Clock | Field | Read argument | Set by | Screen word | Question it answers |
| --- | --- | --- | --- | --- | --- |
| Valid time | `validFrom` | `validAt` | the proposer, reviewed | From | What do we now know of that day? |
| Recorded time | `recordedAt` | `knownAt` | `envelope.at` of the accept | Learned | What did we know on that day? |

The table is Checked; the screen words are a lane's (muse) and my choice. `submittedAt` (queue age) and `openedAt`
(minutes per ruling) are measures, not clocks.

The fold, `AsOf.rules.ts` (Checked; the refuted step is Run 08's):

1. If the item is withdrawn, the answer is `Withdrawn`, at every time.
2. Keep the versions whose `recordedAt` is at or before `knownAt`.
3. Drop the versions refuted by a kept version.
4. Keep those whose `validFrom` is at or before `validAt`.
5. If none is left, the answer is `NotKnown`; otherwise the highest revision answers.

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
    Knowledge.model.ts            .model.ts     the Domain.Model and the Layer of its blocks
    Knowledge.api.ts              .api.ts       every command and read, for stories
    KnowledgeMember.api.ts        .api.ts       the reads a member or an agent may ask
    KnowledgeServer.api.ts        .api.ts       the four commands, sent only by the routes and the recheck
    Knowledge.handlers.ts         .handlers.ts  every handler
    Knowledge.ports.ts            .ports.ts     the ports, as one type
    Knowledge.memory.ts           .memory.ts    the ports' in-memory twins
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
      GetWorkItem.query.ts        .query.ts
      GetWorkItemVersions.view.ts .view.ts
      VersionRows.projection.ts   .projection.ts
      VersionRows.port.ts         .port.ts
      VersionRows.memory.ts       .memory.ts
      WorkItems.handler.ts        .handler.ts   GetWorkItem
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
      GetReviewMeasures.query.ts                          .query.ts
      ProposalRows.projection.ts                          .projection.ts
      ProposalRows.port.ts, EvidenceReader.port.ts, ProbeReader.port.ts   .port.ts
      ProposalRows.memory.ts, EvidenceReader.memory.ts, ProbeReader.memory.ts   .memory.ts
      Queue.rules.ts              .rules.ts     grouping, source counts, Behind and Challenged
      Review.handler.ts           .handler.ts   the queue, own list, evidence and measures
      values/QueueRow.value.ts, values/ReviewMeasures.value.ts
    Pulse/
      ListOpenBlockers.query.ts, GetPulse.query.ts        .query.ts
      PlanSteps.port.ts           .port.ts
      PlanSteps.memory.ts         .memory.ts
      Pulse.handler.ts            .handler.ts
      values/PulseCounts.value.ts
    Sentence.rules.ts             .rules.ts     each read's sentence, from the contract's catalogs
  test/
    Values.test.ts                round trips; an end date fails; "A\u{1F600}B" counts code points
    Digest.property.test.ts       reordered support gives one digest; NFC and NFD give two
    AsOf.property.test.ts         the fold, T-17 and the wrong-start variant
    WorkItem.story.test.ts        accept, reject, withdraw, resend, head moved, recordedAt
    Separation.story.test.ts      agent, stranger and self-accepted cases, two fixture identities
    Reads.story.test.ts           queue, own status, a note's token in no other read, blockers at a cutoff
    WorkItem.prove.test.ts        the named rules as invariants
    Knowledge.verify.test.ts      Verify's assumptions asserted
```

The suffixes verified, quoting [the map][map], whose "Layers" column lists `domain` for each: `.value.ts`
("one value object"), `.rules.ts` ("functions that ask for no service"), `.union.ts` ("one tagged union"),
`.command.ts` ("one Domain.Command, its events and its rejections"), `.event.ts` ("one Domain.Event and what it
makes of a state"), `.state.ts`, `.transition.ts` ("the rules of a step, each by its name"), `.aggregate.ts`,
`.context.ts` ("one Domain.RequestContext"), `.middleware.ts` ("one RpcMiddleware.Service"), `.model.ts`, `.api.ts`,
`.view.ts`, `.query.ts`, `.projection.ts`, `.rejection.ts` ("a failure several callers handle"), `.port.ts`,
`.ports.ts`, `.handler.ts`, `.handlers.ts` and `.memory.ts` ("the ports' in-memory twins"). The test suffixes
`.story.test.ts`, `.property.test.ts`, `.prove.test.ts` and `.verify.test.ts` are the catalog domain's.

The export map, as the catalog domain's `package.json` holds it today and goal 1's first test asks:
`./package.json`, `./*.aggregate`, `./*.api`, `./*.command`, `./*.context`, `./*.event`, `./*.handler`,
`./*.memory`, `./*.metrics`, `./*.middleware`, `./*.model`, `./*.port`, `./*.ports`, `./*.reference`,
`./*.rejection`, `./*.rules`, `./*.state`, `./*.value`, `./*.view`, and `"./internal/*": null`. No `./*.query`:
no layer exports a query ([kinds]).

Kinds not used in the pilot: `.decision.ts` (ruled out, [R07] section 4.1), `.policy.ts`, `.saga.ts`, `.stream.ts`,
`.rewrite.ts` (never on an Api), `.compaction.ts`, `.external.ts` (until goal 2 checks it in npm beta.88),
`.reference.ts`, `.sealed.ts`, `.schema.ts`, `.metrics.ts`.

The contract (my choice), `packages/knowledge/contract/src/`: `ProposalId.id.ts`; the values `WorkItemRef`,
`Revision`, `BlockerState`, `Correction`, `Reason`, `ReturnReason`, `EvidenceRef`, `Pointer`, `Span`, `Authorship`,
`Probe`, `ProbeAnswer`, `ProbeResult`, `Conclusion`, `Digest`, `Note`, `ProposalStatus` and `WorkItemAnswer`, each a
`.value.ts`; the catalogs `Reason`, `ReturnReason`, `ProposalStatus`, `WorkItemAnswer`, `Authorship`, `Correction`
and `ProbeAnswer`, each a `.catalog.ts`; `Propose.payload.ts` and `Ruling.payload.ts`; `Knowledge.contract.ts`, the
routes' HTTP groups. The host (goal 2, my choice): an `.adapter.ts` per port, a `.table.ts` per D1 table,
`Knowledge.http.ts`, `Knowledge.cli.ts` (`toCli`, run as `bun run beep knowledge <command>`), `Knowledge.mcp.ts`
(`toMcp`, reads only), `ProbeRecheck.cron.ts` and `Knowledge.host.ts`; and in `packages/access`, the scopes
`knowledge:propose` and `knowledge:read` beside `items:read` ([`McpIssuer.config.ts`][mcp-issuer]).

## The goals, in order

| # | Goal | Builds | Done when |
| --- | --- | --- | --- |
| 1 | `goals/knowledge-domain` | the contract and domain, test first, in [R07]'s 13 steps | hosted CI green |
| 2 | `goals/knowledge-surfaces` | host, scopes, routes, CLI, MCP reads, signing page, recheck | T-17 on staging |
| 3 | `goals/knowledge-app` | `apps/knowledge`: queue, versions, pulse, measures page | seen; paired run |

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

Never: bulk accept ([D18]), per-agent numbers on the pulse ([D19]), injection ([D15]).

## Names this repository already owns

| Owned name | Its meaning here | So this design says |
| --- | --- | --- |
| Decision | one question and its answer in a file ([glossary]) | Ruling, for Accept, Reject, Withdraw |
| Outcome | the import's five row outcomes | Accepted and Rejected are statuses |
| History | a lane's file under `goals/<slug>/history/` | versions: `GetWorkItemVersions` |
| Taken back | undoing a confirmed import ([ui]) | Withdrawn |
| Sweep | a change across files because a rule changed | the recheck |
| Claim | `agent-record`: two witness records are one run | prose only; code says proposal, version |
| Witness | `agent-record`'s layer; the briefings MCP server | prose only; code says probe |
| Source | `agent-record`: one harness's store on one machine | [D11]'s count only; the type is `Authorship` |
| Scope | an OAuth scope in `packages/access` | that meaning only; the tenant is the organization |
| Answer | the catalog domain's `Answer/` (a model's answers) | `WorkItemAnswer` |
| Challenge | WebAuthn's challenge field | only a disagreement; the field carries the ruling digest |
| Step | a plan row, built as one pull request | the same: the work item |
| Proposal | "the app proposes, the person decides" ([standard][proposals]) | the same sense |
| Needs you | the review region's rows waiting for the person | the same: the queue's heading |
| Command | one `*.command.ts` on a CLI, and the map's kind | both, as the repository has them |

"Publication" is no glossary term; `docs/publication.md` means pushing a branch. The decisions use it, so it stays.

## Open, for Benjamin

Most consequential first. Each has two to four options; the first is the recommendation.

1. **The first reason codes** ([D10] leaves the list to him).
   - Recommended: the six above. Each names its dependency, and two need his own proposal to clear.
   - Run 08's five, without `WaitsOnStep`: a step-on-step wait is then `WaitsOnBenjamin`.
   - The six plus a `StepDone` probe: amends [D12]'s closed set of five.
2. **The other proposals of a queue row when one is accepted.**
   - Recommended: those with the same state and reason close as "Already published" in the same commit; the rest
     stay, marked Behind. Fewer touches, and nothing is accepted in bulk.
   - All stay, marked Behind, and each needs its own ruling.
   - All close in the same commit.
3. **What raises a plan's challenge** ([D08]).
   - Recommended: only probes on cited evidence (`FileDigestAtHead` on the plan rows a version cites).
   - A recheck that also reads every plan's blocker headings (44 of 96 plans, three spellings) and Waits-on columns.
4. **Unknown as a claimed state.**
   - Recommended: no; only Blocked and Cleared, and "Not known" where no version applies.
   - Yes: a third state, "Unknown", that Benjamin accepts when nobody knows.
5. **Return reasons on a rejection.**
   - Recommended: the closed list above, so a return carries no instruction.
   - The closed list plus one line of his own words.
   - Free text only.
6. **Which steps the pulse counts.**
   - Recommended: the steps of goals not yet complete, whose plan status is not `done` or `dropped`.
   - Every step of every plan.
   - Only steps with a publication.
7. **The screen words.**
   - Recommended: the tables above.
   - "Cleared" on screen in place of "Not blocked".
   - "Taken back" for a withdrawal, which the import already uses for another act.
8. **Who rules, in code.**
   - Recommended: any admin of the organization with a registered passkey; a second person is then a role, not a
     change of code.
   - Benjamin's member id only.
9. **A lost passkey.**
   - Recommended: two passkeys registered from the start.
   - One passkey and a recovery path.
   - One passkey, the risk accepted.
10. **A start later than the submit time.**
    - Recommended: refused, so nothing is published about the future.
    - Allowed, and shown with its start.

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
[glossary]: ../../../docs/glossary.md
[ui]: ../../../docs/ui.md
[proposals]: ../../../docs/standards/proposals.md
[new-packages]: ../../../docs/standards/new-packages.md
[catalog-pkg]: ../../../packages/catalog/domain/package.json
[item-aggregate]: ../../../packages/catalog/domain/src/Item/Item.aggregate.ts
[item-rows]: ../../../packages/catalog/domain/src/Item/ItemRows.projection.ts
[catalog-server-api]: ../../../packages/catalog/domain/src/CatalogServer.api.ts
[retention]: ../../../apps/model/src/Retention.data.ts
[mcp-items]: ../../../packages/access/host/src/McpItems.http.ts
[mcp-issuer]: ../../../packages/access/host/src/McpIssuer.config.ts
