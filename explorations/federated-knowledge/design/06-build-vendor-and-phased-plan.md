---
type: Research
title: "Build, vendor and the phased plan"
description: "What is used, checked, driven or left before the core; the goals in order with their work and definition of done; and goal 1's fifty-four tests in the order they are written."
---

# Build, vendor and the phased plan

This document says what the pilot takes from elsewhere and what it writes, then the goals in order, then goal 1's
tests in the order they are written. No check runs on a workstation; hosted CI proves each step ([D03]). Names come
from [the spine](00-spine.md); files from [the domain design](02-domain-design.md).

## 1. Before the core: use, check, drive, write or leave

The aim is a small core: the domain package holds the pilot's rules and nothing that another package already gives.

| What | Verdict | Source and licence | Why | When |
| --- | --- | --- | --- | --- |
| `@alchemy.run/domain` 2.0.0-beta.88-bd9d55b | use as pinned | the vendored tarball, already in `vendor/alchemy/` | gives the transaction, receipts, outbox, projections, Prove and Verify ([opus-7], [gemini-3]) | goal 1 |
| Effect 4.2.1 | use as pinned | root catalog | Domain peers on `~4.2.0` ([grok-38b]) | goal 1 |
| `@beep/schema` `LiteralKit` | use | already a dependency of the catalog ([`package.json:53`][catalog-pkg]) | string-literal unions | goal 1 |
| Kernel `CurrentActor`, `CurrentAgent`, `AgentRun` | drive | `packages/kernel` | the actor model, agents capped by `maxRole` ([gemini-12+astra-19]) | goal 1 |
| The catalog's `Actor` and `Session` | mirror | `packages/catalog/domain/src/Actor` | the same pattern, its own copy ([opus-19+opus-20]) | goal 1 |
| A JCS digest profile | write, pure | RFC 8785 | JCS has no sets and keeps Unicode ([astra-30]); the profile sorts | goal 1 |
| The as-of fold | write, pure | this design | the pilot's rule ([D09]) | goal 1 |
| `toCli`, `toMcp` | check, then use | `src/Cli.ts:486,501`, `src/Ai.ts:224` in the pin ([opus-13+opus-14+opus-15]) | `toCli` serves reads (`propose` is an explicit route command in `bin.main.ts`); nothing on main imports them ([opus-16]) | goal 2 |
| `ExternalSystem` | check before use | `src/ExternalSystem.ts` in the pin | not imported on main ([opus-16]) | goal 2, if a probe needs it |
| Better Auth passkey plugin | prove first | `@better-auth/passkey`, as [`Passkey.config.ts:18-31`][passkey] uses ([own-6]) | must verify an assertion over the ruling digest ([D16]); currently PostgreSQL-only (`Passkey.config.ts:28`, [`AuthComposition.config.ts:88-89`][auth-composition]) | goal 2, first |
| `agent-record` session segments | drive by pointer | `goals/agent-record` ([kimi-30+muse-12]) | evidence without copying sessions | goal 2 |
| D1 for read rows | drive | existing `apps/model` database layer | lists across items ([astra-21], [astra-22]) | goal 2 |
| `@alchemy.run/ai` | leave | none | not needed ([grok-41+opus-2], [grok-38b]) | never in the pilot |
| The ontology pull request's builds | leave | none | no dependency ([grok-40+opus-39]) | never in the pilot |
| `knowledge-substrate-ports` | leave; do not wait | a branch, 36 packages planned ([opus-33+opus-34+gemini-13+kimi-32]) | goal 1 would stall | later |
| A repin of Alchemy | leave | none | beta.88 is npm's latest ([opus-38]) | not needed |
| Graphiti, Zep, Mem0, CRDTs, sync engines, vectors, DuckDB | leave | none | none serves a pilot read ([R07], section 6) | later, each with its gate |

Nothing new is vendored. The only code written outside the domain package before goal 2 is the contract package.

## 2. The goals in order

```mermaid
flowchart LR
  G1[goal 1: knowledge-domain] --> G2[goal 2: knowledge-surfaces] --> M[one month on the CLI]
  M --> G3[goal 3: knowledge-app] --> L[later goals, each at its gate]
```

### Goal 1: `goals/knowledge-domain`

- **Builds.** `packages/knowledge/contract` (`create-package knowledge --family context --layer contract`: values,
  ids and `@beep/locale` catalogs) and `packages/knowledge/domain` (`create-package knowledge --family context
  --layer domain`: digest, fold, the `WorkItem` aggregate, its commands, events, rejections and rules, the reads
  with their `*Live` handlers merged in `Knowledge.model.ts`, the ports and their memory twins, the stories and the
  proofs). All in memory.
- **Not in it.** No host, no D1, no HTTP contract or endpoint handlers (`Propose.payload.ts`, `Ruling.payload.ts`,
  `Knowledge.contract.ts`, `.handler.ts`, `Knowledge.handlers.ts`, `Knowledge.ports.ts`), no CLI, no `apps/` change,
  no passkey code beyond the `Signed` value.
- **Pull requests.** One per group of section 3: package and values; digest; fold; aggregate; reads; proofs and Api
  surface. About six.
- **Done when.** Every goal 1 pull request's hosted CI is green (including `bun run check` and all fifty-four tests
  of section 3), and `bun run beep goals done knowledge-domain` prints it complete.
- **Before it starts.** All six open questions marked "before goal 1" below are answered: reason codes, Cleared
  reason, the other proposals of a row, Unknown, return reasons, and a start in the future.

### Goal 2: `goals/knowledge-surfaces`

- **Builds.** First, test 1 (the passkey proof) and test 2 (the npm beta.88 block check, recorded in a history note
  like `alchemy-off-the-pin`'s step 1, [opus-37]). Then `packages/knowledge/host` (`create-package knowledge
  --family context --layer host`) plus the HTTP contract and endpoint handlers (`Knowledge.contract.ts`,
  `Knowledge.handlers.ts`, `Knowledge.ports.ts`), registered as the fourth model in `apps/model`
  ([`HostedModel.schema.ts:35`][hosted-model]); D1 tables and projections; `knowledge:propose` and `knowledge:read`
  scopes in both [`McpIssuer.config.ts:32,81,100`][mcp-issuer] and [`DeviceGrant.config.ts:60,69-72`][device-grant];
  the routes `Propose`, `Accept`, `Reject`, `Withdraw` on `Knowledge.http.ts`; the CLI in
  `packages/knowledge/host/src/bin.main.ts` forwarded by `bun run beep knowledge`
  ([`commands-only.md:28-37`][commands-only], [`Groups.command.ts:119`][groups-command], combining an explicit
  `propose` route call with `toCli(KnowledgeMemberApi)` reads); read-only MCP tools through `toMcp`; the signing
  page; `ProbeRecheck.cron.ts`; staging.
- **Not in it.** `apps/knowledge`; a write MCP tool; any injection at session start; any offline store.
- **Done when.** Hosted CI is green (including all eleven tests of section 4), staging deploy is green, T-17 and one
  real goal step pass end to end on staging with their run recorded in `goals/knowledge-surfaces/history/`, and
  `bun run beep goals done knowledge-surfaces` prints it complete.
- **Before it starts.** Goal 2's open questions are answered: where the routes are mounted, where passkeys are
  stored, how often the recheck runs, and who rules in code.

### The month

Benjamin and his agents use the CLI on real steps. Queue age and minutes per ruling are recorded from the first day
([D18]). At its end the measures decide whether a cap is needed, and the paired run's tasks are drawn.

### Goal 3: `goals/knowledge-app`

- **Builds.** `apps/knowledge`, its own Worker bound to `apps/model` ([D05]): the queue, a step's versions, the
  pulse, opening evidence, the private measures page; the signing page moves in. The paired run against memory-off.
- **Not in it.** Teams, roles beyond admin, exports, retrieval.
- **Done when.** Hosted CI is green on `apps/knowledge`, staging browser verification records every screen in all
  four states (loading, empty, error, data), the paired run's twenty task outcomes are recorded in
  `goals/knowledge-app/history/`, and `bun run beep goals done knowledge-app` prints it complete.

### Later goals

Each starts only when its gate is met; the gates are in
[the architecture](01-architecture.md#11-the-destination-each-part-with-its-gate).

## 3. Goal 1's fifty-four tests, in order

Each line is given, when, then. The file is named first. A test is written and seen failing in hosted CI before its
code.

### Package and values

1. `Exports.test.ts`: given `@inventory/knowledge-domain`'s `package.json` with goal 1's exports added, when read,
   then every pattern key matches `Kinds.schema.ts` for the kinds declared in `src/`, `"./internal/*"` is `null`,
   and neither `./*.query` nor `./*.projection` is present ([gemini-6+opus-28]).
2. `Values.property.test.ts`: given `goals/ui-grammar#12`, when decoded as `WorkItemRef`, then it succeeds; given
   `T-17`, `goals/ui-grammar` and `goals/ui-grammar#0`, when decoded, then each fails.
3. `Values.property.test.ts`: given a proposal carrying `validUntil` or an empty `support: []`, when decoded, then
   each fails ([D09]).
4. `Values.property.test.ts`: given a `Note` of 2,000 characters and one of 2,001 characters, when decoded, then the
   first succeeds and the second fails ([D10]).
5. `Values.property.test.ts`: given a `Span` over `"A\u{1F600}B"` in `CodePoint` units, when its length is taken,
   then it is 3 ([gemini-23+kimi-41]); given a span whose end is at or before its start, when decoded, then it
   fails.
6. `Values.property.test.ts`: given every exported schema value (`WorkItemRef`, `Reason`, `ReturnReason`, `Pointer`,
   `Proposer`, `Probe`, `ProbeResult`, `Proposal`, `Version`, `WorkItemState`, `WorkItemAnswer`), when checked with
   `TestSchema.Asserts.verifyGeneration()` and `verifyRoundTripEffect()`, then each passes and an unknown `Reason`
   code fails (SF-7).
7. `Values.property.test.ts`: given a `GetWorkItem`, `ListOpenBlockers` or `GetPulse` input omitting `validAt` or
   `knownAt`, when decoded, then it fails.
8. `packages/knowledge/contract/test/Catalogs.test.ts`: given every case of every facet (`Reason`, `ReturnReason`,
   `ProposalStatus`, `WorkItemAnswer`, `Authorship`, `Correction`, `ProbeAnswer`), when looked up in its
   `@beep/locale` catalog, then each has words and `ProbeAnswer.NotChecked` reads `"Could not check"`.

### Digest

9. `Digest.property.test.ts`: given any proposal, when its `support` is reordered, then `proposalDigest` is the
   same.
10. `Digest.property.test.ts`: given any proposal, when its `probes` are reordered or their answers change, then
    `proposalDigest` is the same.
11. `Digest.property.test.ts`: given a proposal whose `note` or `proposer` changes, when digested, then
    `proposalDigest` is the same.
12. `Digest.property.test.ts`: given a `validFrom` changed by one millisecond, when digested, then `proposalDigest`
    differs.
13. `Digest.property.test.ts`: given one text in NFC and in NFD, when digested, then `proposalDigest` differs
    ([astra-30]).
14. `Digest.test.ts`: given an `organizationId`, `proposalDigest`, `head`, `Accept` and `commandId`, when
    `rulingDigest` changes any one of `organizationId`, `proposalDigest`, `head`, `ruling` (`Reject` or `Withdraw`)
    or `commandId`, then each differs.

### The fold

15. `AsOf.property.test.ts`: given T-17, when asked at 2 Dec 12:00 as known 2 Dec 18:00, then Blocked.
16. `AsOf.property.test.ts`: given T-17, when asked at 2 Dec 12:00 as known 3 Dec 10:00, then Not blocked.
17. `AsOf.property.test.ts`: given T-17, when asked at 2 Dec 09:59 and at 2 Dec 10:00 as known 3 Dec 10:00, then
    Blocked and Not blocked ([astra-9]).
18. `AsOf.property.test.ts`: given T-17 withdrawn, when asked before v1, between v1 and v2, and after withdrawal,
    then Withdrawn at every cutoff.
19. `AsOf.property.test.ts`: given the wrong-start variant, when asked at 2 Dec as known 2 Dec, at 2 Dec as known
    5 Dec, and at 3 Dec as known 5 Dec, then Blocked, Not known and Blocked.
20. `AsOf.property.test.ts`: given a correction of a correction, v1 Blocked (1 Dec) to v2 Changed Cleared (3 Dec) to
    v3 Refuted(v1) Blocked (2 Dec, recorded 4 Dec), when asked at 2 Dec and at 4 Dec as known 5 Dec, then Blocked
    (v3) and Not blocked (v2); and given v3 Refuted(v2) where v2 Refuted(v1), v1 is not resurrected.
21. `AsOf.property.test.ts`: given a chain of two Changed versions (v1 Blocked 1 Dec to v2 Cleared 2 Dec to v3
    Blocked 3 Dec), when asked at 1 Dec, 2 Dec and 3 Dec, then Blocked, Not blocked and Blocked.
22. `AsOf.property.test.ts`: given any generated version history, when `knownAt` moves later, then no answer becomes
    an older version unless a refutation was recorded between.
23. `AsOf.property.test.ts`: given no versions, when asked at any two times, then Not known.

### The aggregate

24. `WorkItem.story.test.ts`: given an unpublished step, when an editor-capped agent submits Blocked with one
    pointer, then `ProposalSubmitted` is emitted and the proposal is pending; resending `SubmitProposal` under the
    same command id returns the first receipt, and different input under it fails `CommandIdReused`
    ([opus-4+opus-5]).
25. `WorkItem.story.test.ts`: given a pending or already-ruled `proposalId`, when another `SubmitProposal` uses that
    `proposalId` under a new command id, then `ProposalIdTaken`.
26. `WorkItem.story.test.ts`: given that pending proposal, when Benjamin accepts with a valid `Signed`, then
    `ProposalAccepted` and `PublicationVersionPublished` commit together, head becomes 1, versions holds v1 and
    `pending` drops the proposal ([opus-7]).
27. `WorkItem.story.test.ts`: given a pending proposal, when Benjamin rejects with a valid `Signed` and
    `returnReason`, then `ProposalRejected` moves the id from `pending` to `ruled`, and head and versions stay
    unchanged.
28. `WorkItem.story.test.ts`: given a published step, when Benjamin withdraws with a valid `Signed` at the current
    head, then `PublicationWithdrawn` records `withdrawal` (including `openedAt`), clears `pending`, increments head
    and transitions to `Withdrawn`.
29. `WorkItem.story.test.ts`: given an unpublished step, when Benjamin sends `WithdrawPublication`, then
    `NothingPublished`.
30. `WorkItem.story.test.ts`: given an unpublished step with a proposal naming a `correction`, when submitted, then
    `NothingToCorrect`; given a published step with a proposal naming no `correction`, when submitted, then
    `CorrectionMissing`.
31. `WorkItem.story.test.ts`: given a published version starting 2 Dec 10:00, when a Changed proposal starts at or
    before 2 Dec 10:00, then `StartsTooEarly`; given a Refuted naming a missing revision or one already refuted,
    then `RefutesUnknownVersion`.
32. `WorkItem.story.test.ts`: given a pending proposal or published step, when `SubmitProposal`, `AcceptProposal`,
    `RejectProposal` or `WithdrawPublication` names a stale `head`, then `HeadMoved`.
33. `WorkItem.story.test.ts`: given a missing `proposalId` on `AcceptProposal` or `RejectProposal`, then
    `ProposalNotFound`; given a proposal already accepted or rejected, then `NotPending`; given a mismatched
    `digest` on `AcceptProposal` or `RejectProposal`, then `DigestChanged`.
34. `WorkItem.story.test.ts`: given a published Blocked waiting on pull request 704, when an agent submits Cleared
    with no probe, then `NeedsProbe`; with `GoalDone`, then `ProbeNotForThisBlocker`; with `PullRequestState` 704
    `Merged` answering `Fails` or `NotChecked`, then `ProbeDoesNotHold`; with `Holds` at submit and at accept, then
    accepted ([D12]).
35. `WorkItem.story.test.ts`: given a Cleared whose probe answers `Holds` at submit, when it answers `Fails` (or is
    omitted from `cmd.probes`) at accept, then `ProbeDoesNotHold` and nothing changes ([D12]).
36. `WorkItem.story.test.ts`: given a published version, when an agent submits Refuted with no probe, then
    `NeedsProbe`; with a passing probe, then accepted; when Benjamin submits Refuted with no probe and accepts it,
    then published and self-accepted ([D13], [D17]).
37. `WorkItem.story.test.ts`: given Benjamin's own Cleared with no probe, when submitted and accepted by him, then
    published and self-accepted ([D12], [D17]).
38. `WorkItem.story.test.ts`: given a published Cleared whose probe fails on recheck, when `Recheck` submits a
    challenge (Blocked, Changed, current version's `support`, `Recheck { result, against }`), then
    `ProposalSubmitted` succeeds and can be accepted; sending the same version, probe and answer again fails
    `AlreadyChallenged` ([D12]).
39. `WorkItem.story.test.ts`: given an accept, when resent under the same command id, then the same receipt returns;
    with another `ruler` under it, then `CommandIdReused` ([opus-4+opus-5], [opus-6]); given a rejected command,
    when its cause is fixed and resent under the same command id, then it is decided again and succeeds.
40. `WorkItem.story.test.ts`: given the story clock stepped back before an accept, when it commits, then
    `recordedAt` is not earlier than `lastRecordedAt` ([own-1]).
41. `WorkItem.story.test.ts`: given a withdrawn step, when `SubmitProposal`, `AcceptProposal`, `RejectProposal` or
    `WithdrawPublication` is sent, then `WorkItemWithdrawn`.
42. `Separation.story.test.ts`: given `SubmitProposal` from a viewer or a `viewer`-capped `AgentRun`, then
    `NotPermitted`; given `AcceptProposal`, `RejectProposal` or `WithdrawPublication` from an `AgentRun`, a
    non-admin member, the second fixture identity of another organization ([D02]), or a `cmd.ruler` not matching
    `CurrentActor`, then `NotPermitted`.
43. `Separation.story.test.ts`: given `AcceptProposal`, `RejectProposal` or `WithdrawPublication` with no `Signed`,
    or with a `Signed` whose digest was computed over a stale `head`, another `proposalDigest`, another
    `organizationId`, another `ruling` or another `commandId`, then `NotSigned`.

### The reads

44. `Reads.story.test.ts`: given three sessions citing one plan row and one session citing an independent pull
    request, when `ListReviewQueue` is asked, then one row per step and state shows session, source and
    independent-source counts ("3 sessions, 1 source" on the plan-only row), oldest `submittedAt`, probe answers,
    `Behind` after a head move, and `Challenged` when a `Recheck` proposal is pending; withdrawing the step removes
    its pending rows from the queue ([D11]).
45. `Reads.story.test.ts`: given a note holding a unique token, when `GetWorkItem`, `ListMyProposals`,
    `GetWorkItemVersions`, `ListOpenBlockers`, `GetPulse` and `GetReviewMeasures` are asked, then the token appears
    in none, and only `ListReviewQueue` carries it ([D10]).
46. `Reads.story.test.ts`: given proposals from agent A and agent B, when agent A asks `ListMyProposals`, then only
    agent A's rows return (with status, return reason, `itemWithdrawn` and no `note`) and none of agent B's.
47. `Reads.story.test.ts`: given a pointer matching its cited digest, one whose content changed, and one
    `EvidenceReader` cannot read, when Benjamin asks `OpenEvidence`, then they return the matching excerpt,
    `"Changed since it was cited"` and `EvidenceNotFound`; when an agent asks `OpenEvidence`, then `NotPermitted`.
48. `Reads.story.test.ts`: given a step with v1, v2 Refuted(v1) (self-accepted) and a withdrawal, when Benjamin asks
    `GetWorkItemVersions` `atLeast` the last accept receipt, then all versions and the withdrawal return with both
    dates, `"Refuted by v2"`, `"It was wrong"`, `"Self-accepted"`, proposer and ruler; and `GetWorkItem` on the
    withdrawn step at three cutoffs returns `"Withdrawn"`.
49. `Reads.story.test.ts`: given three steps across three instances (one Blocked with a pending recheck challenge,
    one Cleared, one Blocked later), when `ListOpenBlockers` is asked at a cutoff, then it equals the fold of each
    step at that cutoff with the `Challenged` mark, the per-item order check of [D06].
50. `Reads.story.test.ts`: given open goal steps spanning all five words (Blocked, Not blocked, Not known, Not
    checked, Withdrawn) with five sessions reporting on one step, when `GetPulse` is asked, then each step counts
    once and the reply has no per-agent field ([D19]).
51. `Reads.story.test.ts`: given an accept, a reject and a withdrawal with known `submittedAt` and `openedAt` from
    two harnesses and models, when `GetReviewMeasures` is asked for that period, then it returns oldest and median
    queue age, minutes per ruling across all three rulings, and proposed, accepted and rejected counts per harness
    and model ([D18], [D19]).

### Proofs and Api surface

52. `Api.test.ts`: given `KnowledgeServer.api.ts` and `KnowledgeMember.api.ts`, when inspected, then
    `KnowledgeServer` lists exactly the four commands, `KnowledgeMember` lists only reads, and no Api exposes
    `Client.import` or `Rewrite` ([own-3], [own-4]).
53. `WorkItem.prove.test.ts`: given the `WorkItem` aggregate, when Prove checks its eight named transition rules,
    then every invariant holds.
54. `Knowledge.verify.test.ts`: given the `Knowledge` model, when Verify checks it against `Knowledge.lock.json`,
    then its assumptions are explicitly asserted as the catalog's does ([gemini-4+gemini-5]).

### Invariants and where each is held

| Invariant | Unit, property or story test | Prove |
| --- | --- | --- |
| Reordering a set never changes a digest | 9, 10 | none |
| A later `knownAt` never resurrects an unrefuted older version | 20, 22 | none |
| Only a signed person who is an admin rules | 14, 42, 43 (SHA-256 `rulingDigest` in `decide`) | `OnlyAPersonRules`, `OnlyAnAdminRules`, `EveryRulingIsSigned` (`Signed` presence and `keyId`) |
| An accept lands at the reviewed head | 32 | `AcceptedAtTheReviewedHead` |
| A withdrawal is final | 41 | `AWithdrawalIsFinal` |
| Recorded time never goes back | 40 | `RecordedTimeNeverGoesBack` |
| An agent's Cleared and Refuted carry probes | 34, 35, 36 | `AnAgentsClearedCarriesItsProbe`, `AnAgentsRefutedCarriesAProbe` |

## 4. Goal 2's tests, in order

| # | The test first | It proves |
| --- | --- | --- |
| 1 | the passkey plugin verifies an assertion whose challenge is a given ruling digest on the settled passkey store | [D16]; stops goal 2 if it fails |
| 2 | each new Alchemy block's declaration (`toCli`, `toMcp`, any `ExternalSystem`) is in npm beta.88 | [opus-16], [opus-37] |
| 3 | two concurrent accepts on one step: one wins, the other `HeadMoved`; a crash after commit, then a resend returns the first receipt | [opus-7], [astra-20+kimi-16] |
| 4 | a resend 31 days later on the test clock gets the first receipt | [opus-18], [astra-16] |
| 5 | a zero-row D1 guard fails the batch; a redelivered event applies once | [astra-21], [astra-25] |
| 6 | scopes across `McpIssuer.config.ts` and `DeviceGrant.config.ts`: `knowledge:propose` proposes and cannot accept; `knowledge:read` reads only; `items:read` reads items only | [opus-23], [D14] |
| 7 | `Propose` route ignores crafted authorship labels, attaches digests and `Independent`/`SelfSourced`/`AuthorUnknown`, and refuses unreadable pointers `EvidenceNotFound` before `SubmitProposal` | [D11] |
| 8 | CLI (`packages/knowledge/host/src/bin.main.ts`, forwarded by `bun run beep knowledge`): `propose`, `get-work-item` and `list-my-proposals` pass; no hook, memory file or start-up list is written; offline call fails `"Not sent: no connection."` and writes no local file | [D14], [D15], [D20], [opus-13+opus-14+opus-15] |
| 9 | MCP over HTTP refuses without a grant; it exposes read tools (`GetWorkItem`, `ListMyProposals`) only and no write tool | [kimi-27+kimi-26], [D14], [D15] |
| 10 | `ProbeRecheck.cron.ts`: a merged pull request raises one `Recheck` challenge with the current version's `support`, changes no answer, and a second run hits `AlreadyChallenged` | [D12] |
| 11 | T-17 and one real goal step pass end to end on staging | [D03] |

## 5. Checks before each goal

- Before goal 1: `bun run beep create-package knowledge --family context --layer contract` and `--layer domain`
  exist as described ([`new-packages.md:28`][new-packages], [opus-24+opus-25]); all six "before goal 1" open
  questions below are answered.
- Before goal 2: goal 2's open questions (routes mount, passkey storage, recheck interval, who rules) are answered.
  Inside goal 2, the passkey proof is test 1 and the npm beta.88 block check is test 2; a failing test 1 stops the
  goal and goes to Benjamin as a new decision.
- Before goal 3: the month's measures exist.

## Open, for Benjamin

1. **Before goal 1: the first reason codes** (spine, question 1;
   [the taxonomy](05-taxonomy-and-words.md#4-the-reason-codes)).
   - Recommended: the six proposed.
   - Five, without `WaitsOnStep`.
   - The six plus a `StepDone` probe, amending [D12].
2. **Before goal 1: what reason a Cleared proposal carries** (spine, question 2).
   - Recommended: the same dependency `Reason` code as the `Blocked` version it clears, rendered with cleared-tense
     catalog wording.
   - Separate `ClearedReason` codes.
   - `reason` on `Blocked` only; `Cleared` renders from its probe or "Cleared by Benjamin".
3. **Before goal 1: the other proposals of a row when one is accepted** (spine, question 3).
   - Recommended: same state and reason close as "Already published"; the rest stay, marked Behind.
   - All stay, marked Behind, each ruled on its own.
   - All close in the same commit.
4. **Before goal 1: Unknown as a claimed state** (spine, question 5).
   - Recommended: no; only Blocked and Cleared, and "Not known" where no version applies.
   - Yes, a third state.
5. **Before goal 1: return reasons on a rejection** (spine, question 6).
   - Recommended: the closed list only, so a return carries no instruction.
   - The closed list plus one line of his own words.
   - Free text only.
6. **Before goal 1: a start later than the submit time** (spine, question 7).
   - Recommended: refused at submit (`StartsInTheFuture`).
   - Allowed, and shown with its start.
7. **Goal 1's pull requests.**
   - Recommended: about six, one per group of section 3, each green on its own.
   - One pull request for the whole goal.
8. **Before goal 2: where passkeys are stored** (spine, question 11).
   - Recommended: on the existing PostgreSQL auth store where [`Passkey.config.ts:28`][passkey] already runs
     (`PluginStores.Enum.Postgres`), avoiding a second passkey table.
   - Add a D1 `Passkey.table.ts` and switch `Passkey.config.ts` to `PluginStores.Enum.Both`.

[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D03]: ../decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md
[D05]: ../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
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
[new-packages]: ../../../docs/standards/new-packages.md
[commands-only]: ../../../docs/standards/commands-only.md
[groups-command]: ../../../packages/tooling/tool/cli/src/Groups.command.ts
[catalog-pkg]: ../../../packages/catalog/domain/package.json
[passkey]: ../../../packages/access/host/src/Passkey.config.ts
[auth-composition]: ../../../packages/access/host/src/AuthComposition.config.ts
[mcp-issuer]: ../../../packages/access/host/src/McpIssuer.config.ts
[device-grant]: ../../../packages/access/host/src/DeviceGrant.config.ts
[hosted-model]: ../../../apps/model/src/HostedModel.schema.ts
