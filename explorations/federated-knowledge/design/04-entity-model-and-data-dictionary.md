---
type: Research
title: "Entity model and data dictionary"
description: "The corrected entity model and every field of the pilot: the work item, proposals, evidence, versions, probes, rulings and their signatures, the envelope, the read rows, and what became of each original entity."
---

# Entity model and data dictionary

This document lists every record of the pilot and every field, with its type, who writes it, how it is checked and
whether a model may read it. It replaces [the original dictionary][C04] and [diagram][C06]. Names come from
[the spine](00-spine.md); the files that hold them are in [the domain design](02-domain-design.md).

"A model may read it" means the field can reach an agent session through `GetWorkItem` or `ListMyProposals`. Fields
marked no reach Benjamin only ([D10]).

## 1. The diagram

Inside the box is one `WorkItem` instance, one Durable Object per goal step ([D06]). Everything in it commits
together ([opus-7]). The rows below it are written by projections into D1 and can be rebuilt; the evidence is
outside and reached only by pointer.

```mermaid
erDiagram
  WORKITEM ||--o{ PROPOSAL : "pending, by ProposalId"
  WORKITEM ||--o{ VERSION : "versions, by revision"
  WORKITEM ||--o| WITHDRAWAL : "terminal"
  PROPOSAL ||--|{ EVIDENCEREF : "support, one or more"
  PROPOSAL ||--o{ PROBERESULT : "probes"
  PROPOSAL ||--o| CORRECTION : "none on a first version"
  PROPOSAL }o--|| PROPOSER : "who proposed"
  VERSION ||--|| PROPOSAL : "made from one accepted proposal"
  VERSION }o--|| RULER : "ruledBy, signedWith"
  VERSION ||--o{ PROBERESULT : "answered at accept"
  CORRECTION }o--o| VERSION : "Refuted names a revision"
  EVIDENCEREF ||--|| POINTER : "points at"
  POINTER }o--|| EXTERNAL : "git, GitHub, PLAN.md, agent-record"
  WORKITEM ||--o{ VERSIONROW : "projected"
  PROPOSAL ||--|| PROPOSALROW : "projected"

  WORKITEM {
    OrganizationId organizationId
    WorkItemRef item
    Revision head
    HashSet ruled
    Option lastRecordedAt
  }
  PROPOSAL {
    ProposalId proposalId
    BlockerState state
    Reason reason
    Instant validFrom
    Revision head
    Digest digest
    Option note
    Instant submittedAt
  }
  VERSION {
    Revision revision
    ProposalId proposalId
    Instant recordedAt
    MemberId ruledBy
    KeyId signedWith
  }
```

## 2. Conventions

- **Instant.** A UTC instant, `S.DateTimeUtcFromString` on wire and stored schemas (encoding ISO 8601 with `Z`,
  SF-2, [`schema-first.md:60`][sf]) and `S.DateTimeUtc` for in-memory `DateTime.Utc` values. Every time in the
  domain is one ([astra-9]). A screen may show days.
- **Ids.** `ProposalId` is a branded id in the contract's `values/ProposalId.id.ts`
  ([`Kinds.schema.ts:465`][kinds]). `OrganizationId` and `MemberId` are the kernel's
  ([`Ids.id.ts:39,71`][kernel-ids]). `KeyId` is the passkey credential's unique `credentialID` string as
  `packages/access` stores it ([`TrialSchema.config.ts:149`][trial-schema]).
- **Collections.** A keyed collection is an `S.HashMap`, a set an `S.HashSet`; never a plain `Map` or `Set`.
- **Absence.** An optional field is an `Option`, decoded in its schema (SF-4, [`schema-first.md:116`][sf]).
- **Closed lists.** A string-literal union is a `LiteralKit`; a list whose cases carry fields is a tagged union
  (SF-6, [`schema-first.md:198`][sf]).

## 3. The work item

The `WorkItem` instance's key is `<organizationId>/<item>` ([D06]); `keyOf` reads both from every command's input
([grok-38a]). Because `initial` is a static `Unpublished` value (`Aggregate.ts:162`), `organizationId` and `item`
start as `O.none()` on `Unpublished` and are set by the first `ProposalSubmitted`.

| Field | Type | Written by | Checked by | Model reads |
| --- | --- | --- | --- | --- |
| `organizationId` | `Option<OrganizationId>` on `Unpublished`; `OrganizationId` else | `evolve` of first `ProposalSubmitted` | `Session` middleware and `decide`: actor's organization | no |
| `item` | `Option<WorkItemRef>` on `Unpublished`; `WorkItemRef` else | `evolve` of first `ProposalSubmitted` | the schema below | yes |
| `head` | `Revision` | `evolve`: +1 per accept and the withdrawal | non-negative integer | no |
| `pending` | `HashMap<ProposalId, Proposal>` | `evolve` of `ProposalSubmitted` (cleared on `PublicationWithdrawn`) | none | own only |
| `ruled` | `HashSet<ProposalId>` | `evolve` of accept and reject | none | no |
| `versions` | `NonEmptyArray<Version>` | `evolve` of `PublicationVersionPublished` | ordered by revision | through the fold |
| `lastRecordedAt` | `Option<Instant>` | `evolve` | never decreases (`RecordedTimeNeverGoesBack`) | no |
| `withdrawal` | `Withdrawal` | `evolve` of `PublicationWithdrawn` | `Withdrawn` variant only | as "Withdrawn" |

**`WorkItemRef`.** A checked string `goals/<slug>#<step>`: the slug is a goal folder's name (lower case, digits and
hyphens), the step a positive integer, the number of a `PLAN.md` row ([D07]). `goals/ui-grammar#12` decodes;
`T-17`, `goals/ui-grammar` and `goals/ui-grammar#0` do not. The fixture is `goals/t-17#1` in a fixture organization.

## 4. The proposal

| Field | Type | Written by | Checked by | In the digest | Model reads |
| --- | --- | --- | --- | --- | --- |
| `proposalId` | `ProposalId` | the sender; a resend keeps it | `ProposalIdTaken` | no | own |
| `item` | `WorkItemRef` | the sender | the key | yes | own |
| `state` | `BlockerState` | the sender | `Blocked` or `Cleared` | yes | own |
| `reason` | `Reason` | the sender | a code of the closed list | yes | own |
| `validFrom` | Instant | the sender | `StartsTooEarly` for a Changed | yes | own |
| `correction` | `Option<Correction>` | the sender | `CorrectionMissing`, `NothingToCorrect`, `RefutesUnknownVersion` | yes | own |
| `support` | `NonEmptyArray<EvidenceRef>` | the sender names pointers; the route adds digests and labels | `EvidenceNotFound` in `Propose` route | pointers and digests | own |
| `probes` | `ReadonlyArray<ProbeResult>` | the sender names probes; the route answers | `NeedsProbe`, `ProbeNotForThisBlocker`, `ProbeDoesNotHold` | probes, not answers | own |
| `head` | `Revision` | the sender | `HeadMoved` | yes | own |
| `note` | `Option<Note>` | the sender | free text | no | no |
| `proposer` | `Proposer` | the route, from the credential | never the sender | no | no (caller's own) |
| `digest` | `Digest` | `decide`, by `Digest.rules.ts` | none | itself | own |
| `submittedAt` | Instant | `envelope.at` of `ProposalSubmitted` | none | no | own |

"Own" means `ListMyProposals` returns `proposalId`, `item`, `state`, `reason`, `validFrom`, `correction`, `support`,
`probes`, `head`, `digest`, `status`, `returnReason`, `submittedAt` and `itemWithdrawn` to the proposer, and to no
other agent. `note` never reaches a model: it is shown on Benjamin's queue only, marked as the agent's words
([D10]).

There is no `statement`, `validUntil` or status field: a version has no end ([D09]), the words are rendered from
fields ([D10]), and a proposal's status is where its id sits (`pending`, `ruled` with a version, or `ruled`
without).

### Values of the proposal

| Value | Shape | Rule |
| --- | --- | --- |
| `BlockerState` | `LiteralKit(["Blocked", "Cleared"])` | [D12]; Unknown is open |
| `Reason` | tagged union; the tag is the code | six proposed codes in [the taxonomy](05-taxonomy-and-words.md); Cleared reason open |
| `Correction` | `Changed`, or `Refuted { refutes: Revision }` | [D09] |
| `Note` | string, at most 2,000 characters | length is my choice |
| `Digest` | lowercase hex SHA-256 of the JCS form | [astra-30]; the hash function is my choice |

## 5. Evidence

| Field of `EvidenceRef` | Type | Written by | Model reads |
| --- | --- | --- | --- |
| `pointer` | `Pointer` | the sender | yes |
| `digest` | `Option<Digest>` | the route, from `EvidenceReader`; none when the target has no fixed bytes | yes |
| `authorship` | `Authorship` | the route, never the sender | yes |

| `Pointer` case | Fields | Digest of |
| --- | --- | --- |
| `GitRange` | `commit`, `path`, `span` | the spanned text at that commit |
| `PullRequest` | `number`, `head` | the pull request's head SHA and state at reading |
| `CheckRun` | `runId`, `commit` | the run's conclusion |
| `PlanRow` | `goal`, `step`, `commit` | the row's text at that commit |
| `SessionSegment` | `session`, `span` | the scrubbed segment in `agent-record`; never copied here ([kimi-30+muse-12]) |

`Span` is `unit` (`Line` or `CodePoint`), `start`, `end`, with `end` after `start`. Web Annotation counts code
points and JavaScript counts UTF-16 units ([gemini-23+kimi-41]), so the unit is always named and `"A\u{1F600}B"` is
three code points long.

`Authorship` is `Independent`, `SelfSourced` or `AuthorUnknown` ([D11]). The route compares the pointer's author
with the proposer's `SessionLabel`. A record written outside the proposing session (for example a pull request
opened or merged before the session started) is `Independent`; one written by the proposing session is
`SelfSourced`. Git shows one author for Benjamin and every agent ([own-10]), so a commit is `AuthorUnknown` until
`agent-record` can name the session that wrote it.

No pointer case names a model's output ([astra-28+astra-29]).

## 6. Probes

| Field of `ProbeResult` | Type | Written by |
| --- | --- | --- |
| `probe` | `Probe` | the sender names it |
| `answer` | `ProbeAnswer`: `Holds`, `Fails`, `NotChecked` (screen: "Could not check") | the route, from `ProbeReader` |
| `at` | Instant | the route |

| `Probe` case | Fields | Holds when |
| --- | --- | --- |
| `PullRequestState` | `number`, `is`: `Open`, `Merged`, `Closed` | the pull request is in that state |
| `GoalDone` | `goal` | `bun run beep goals done <goal>` prints the goal complete |
| `CheckConclusion` | `check`, `commit`, `is: Conclusion` | that check concluded so on that commit |
| `FileDigestAtHead` | `path`, `digest` | the file at main's head has that digest |
| `DecisionAnswered` | `decision` | the decision file's `state` is `answered` |

The set is closed ([D12]). A proposal's probes are answered at submit; an accept's are answered again and stored on
the version.

## 7. The version

| Field | Type | Written by | Model reads |
| --- | --- | --- | --- |
| `revision` | `Revision` | `evolve`: the new head | no |
| `proposalId` | `ProposalId` | the accept | no |
| `state`, `reason`, `validFrom` | as the proposal's | copied at accept | yes, as fields and words |
| `correction` | as the proposal's | copied | yes, as a mark |
| `support` | as the proposal's | copied | pointers only |
| `probes` | `ReadonlyArray<ProbeResult>` | the accept's answers | no |
| `recordedAt` | Instant | `decide`: max(`lastRecordedAt`, `ctx.now`), guarded in `evolve` by `envelope.at` ([own-1], [own-2]) | yes, as "Learned" |
| `proposer` | `Proposer` | copied | no |
| `ruledBy` | `MemberId` | the accept's `ruler` | no |
| `signedWith` | `KeyId` | the accept's `ruler.signed` | no |

Two marks are worked out, never stored: self-accepted when the proposer is a `Person` whose `memberId` is `ruledBy`
([D17]); refuted when a later version's correction refutes its revision.

## 8. Who proposed, who ruled, what was signed

| Value | Cases and fields |
| --- | --- |
| `Proposer` | `Agent { memberId, agent, session: Option<SessionLabel>, model: Option<string> }`, `Person { memberId }`, `Recheck { result: ProbeResult, against: Revision }` |
| `SessionLabel` | `harness` (for example `claude-code`, `codex`), `session` (the harness's session id) |
| `Ruler` | `memberId`, `role`, `agent: Option<AgentRun>`, `signed: Option<Signed>` |
| `Signed` | `keyId`, `digest`: the ruling digest the verified assertion signed |
| `Withdrawal` | `revision`, `at`, `ruledBy`, `signedWith`, `openedAt` |

`agent` on a `Ruler` is the kernel's `AgentRun` ([opus-21]); a ruler with one is refused `NotPermitted`. The labels
of an `Agent` proposer feed the private page ([D19]) and grant nothing.

**What exactly is signed.** The WebAuthn challenge is the ruling digest: the SHA-256 of the JCS form of
`{ organizationId, proposalId, proposalDigest, head, ruling, commandId }` for an accept or reject, and `{ organizationId, item,
head, ruling, commandId }` for a withdrawal, where `ruling` is `Accept`, `Reject` or `Withdraw`. The host verifies
the assertion against Benjamin's registered passkeys and passes `Signed`; `decide` checks `CurrentActor` matches
`organizationId` and `ruler`, then recomputes the ruling digest over `ctx.commandId` and compares. The assertion
itself is not stored; `signedWith` and the digest are.

## 9. Events and their envelope

| Event | Fields |
| --- | --- |
| `ProposalSubmitted` | `organizationId`, `item`, `proposal` (with `digest`) |
| `ProposalAccepted` | `organizationId`, `item`, `proposalId`, `ruledBy`, `signedWith`, `openedAt`, `probes` |
| `PublicationVersionPublished` | `organizationId`, `item`, `revision`, `proposalId`, `state`, `reason`, `validFrom`, `recordedAt`, `correction`, `support`, `probes`, `proposer`, `ruledBy`, `signedWith` |
| `ProposalRejected` | `proposalId`, `origin` (`Reviewed` or `AlreadyPublished`) |
| `PublicationWithdrawn` | `organizationId`, `item`, `revision`, `ruledBy`, `signedWith`, `openedAt` |

A signed rejection stores `ruler`, `openedAt` and `returnReason` in the `Reviewed` case of `origin`. An automatic
closure stores `acceptedProposalId` in the `AlreadyPublished` case, linking the duplicate to the acceptance
in the same commit. A reviewer can also choose the return reason `AlreadyPublished`. Only the origin
distinguishes that review from an automatic closure when counting review time.

**Replay across pilot revisions.** Step 4 wrote `ruler`, `openedAt` and `returnReason` directly on
`ProposalRejected`. Step 5 changed the payload under the same event name. The two formats cannot be
decoded interchangeably. The pilot starts each in-memory host with an empty history. If a future host
imports Step 4 events, it must preserve the envelope and proposal ID and wrap those three fields in
`Reviewed`, even when the return reason was `AlreadyPublished`. The original signature covered the
earlier ruling payload and cannot attest to the newly added proposal ID.

The library's envelope holds the event's id, stream, `seq`, `at`, `commandId` and `correlationId`, and no
organization-wide position ([opus-3]; `Aggregate.ts:57-73`). `at` becomes `submittedAt`, `withdrawal.at` and the
`lastRecordedAt` guard. Receipts are the library's, fingerprinted over the encoded command ([opus-4+opus-5],
[opus-6]) and kept forever in `apps/model` ([`Retention.data.ts:19`][retention], [opus-18]).

## 10. The read rows

Projections write these into D1. They can be rebuilt from the instances; the instances cannot be rebuilt from them.

| `VersionRow` | Type |
| --- | --- |
| key: `organizationId`, `item`, `revision` | composite primary key |
| `state`, `reason`, `validFrom`, `recordedAt`, `correction` | as the version's |
| `withdrawnAt`, `withdrawnOpenedAt` | `Option<Instant>`, set on rows of the item by `PublicationWithdrawn` (for as-of reads and withdrawal duration) |
| `eventId` | unique; a redelivered event applies once ([astra-25]) |

| `ProposalRow` | Type |
| --- | --- |
| key: `organizationId`, `proposalId` | composite primary key |
| `item`, `state`, `reason`, `head`, `digest`, `note`, `proposer`, `support`, `probes` | as the proposal's |
| `status` | `Pending`, `Accepted`, `Rejected` |
| `submittedAt`, `ruledAt`, `openedAt`, `returnReason`, `withdrawnAt` | for queue age, minutes per ruling, own status and dropping pending rows of withdrawn items |
| `eventId` of the last applied event | unique per event; guards fail as constraints ([astra-21]) |

## 11. What became of the original entities

| Original (`capture/04`, `capture/06`) | Fate | Now |
| --- | --- | --- |
| Scope | changed | the `organizationId`; "scope" means an OAuth scope only |
| Actor | changed | the kernel's actor and agent contexts; `Proposer` and `Ruler` values ([gemini-12+astra-19]) |
| WorkItem | changed | a `WorkItemRef` and one instance per step ([D06], [D07]) |
| SourceRevision | removed | a pointer names its commit or head; no private and released classes ([D11]) |
| EvidenceSpan | changed | `Pointer` with a `Span` and its unit |
| Proposal | changed | no `statement`, `validUntil`, `replacesProposalId` or status; `correction` and `head` |
| SupportSet | changed | one set per proposal, the `support` array ([D11]) |
| SupportMember | removed | each member is an `EvidenceRef` |
| Decision | removed | the accept and reject events; "Decision" is the repository's word ([muse-9+muse-10+muse-11]) |
| Publication | changed | the instance's `Published` and `Withdrawn` states and `head` |
| PublicationVersion | kept | `Version` |
| CommandReceipt | removed | the library's receipts ([opus-4+opus-5]) |
| DomainEvent | removed | the library's events and envelope ([opus-3]) |
| OutboxEntry | removed | the library's outbox in the same transaction ([opus-7]) |
| ProjectionCheckpoint | removed | the projection's version and `atLeast` waits ([opus-11+opus-12]) |

## 12. Not checked

- The hash function: the captures name none; SHA-256 is my choice.
- Whether `PullRequest`'s digest should cover only the head SHA; a pull request's body can change at one head.

## Open, for Benjamin

1. **What reason a Cleared proposal carries** (spine, question 2; before goal 1).
   - Recommended: the same dependency `Reason` code as the `Blocked` version it clears, rendered with cleared-tense
     catalog wording.
   - Separate `ClearedReason` codes.
   - `reason` on `Blocked` only; `Cleared` renders from its probe or "Cleared by Benjamin".
2. **Unknown as a claimed state** (spine, question 5; before goal 1).
   - Recommended: no; only Blocked and Cleared, and "Not known" where no version applies.
   - Yes: a third state, "Unknown", that he accepts when nobody knows.
3. **A lost passkey** (spine, question 12).
   - Recommended: two passkeys registered from the start; `signedWith` records which.
   - One passkey and a recovery path through `packages/access`.
   - One passkey, the risk accepted.

[C04]: ../capture/04-Data-Dictionary.md
[C06]: ../capture/06-Entity-Relationship-Diagram.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D07]: ../decisions/2026-12-09-a-work-item-is-a-goal-step.md
[D09]: ../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D12]: ../decisions/2026-12-09-every-cleared-carries-a-witness.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[D19]: ../decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md
[sf]: ../../../docs/standards/schema-first.md
[kinds]: ../../../packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
[kernel-ids]: ../../../packages/kernel/src/Ids.id.ts
[trial-schema]: ../../../packages/access/host/src/TrialSchema.config.ts
[retention]: ../../../apps/model/src/Retention.data.ts
