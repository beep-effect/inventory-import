---
type: Research
title: "Build, vendor and the phased plan"
description: "What is used, checked, driven or left before the core; the goals in order with their scope and definition of done; and goal 1's first forty tests in the order they are written."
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
| `@beep/schema` `LiteralKit` | use | already a dependency of the catalog | string-literal unions | goal 1 |
| Kernel `CurrentActor`, `CurrentAgent`, `AgentRun` | drive | `packages/kernel` | the actor model, agents capped by `maxRole` ([gemini-12+astra-19]) | goal 1 |
| The catalog's `Actor` and `Session` | mirror | `packages/catalog/domain/src/Actor` | the same pattern, its own copy ([opus-19+opus-20]) | goal 1 |
| A JCS digest profile | write, pure | RFC 8785 | JCS has no sets and keeps Unicode ([astra-30]); the profile sorts | goal 1 |
| The as-of fold | write, pure | this design | the pilot's rule ([D09]) | goal 1 |
| `toCli`, `toMcp` | check, then use | `src/Cli.ts:486`, `src/Ai.ts:224` in the pin ([opus-13+opus-14+opus-15]) | nothing on main imports them ([opus-16]) | goal 2 |
| `ExternalSystem` | check before use | the pin | not imported on main ([opus-16]) | goal 2, if a probe needs it |
| Better Auth passkey plugin | prove first | `@better-auth/passkey`, as `Passkey.config.ts` uses ([own-6]) | must verify an assertion over the ruling digest ([D16]) | goal 2, first |
| `agent-record` session segments | drive by pointer | `goals/agent-record` ([kimi-30+muse-12]) | evidence without copying sessions | goal 2 |
| D1 for read rows | drive | existing `apps/model` database layer | lists across items ([astra-21], [astra-22]) | goal 2 |
| `@alchemy.run/ai` | leave | none | not needed ([opus-38]) | never in the pilot |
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

- **Scope.** `packages/knowledge/contract` and `packages/knowledge/domain`: values, catalogs, digest, fold, the
  `WorkItem` aggregate, its commands, events, rejections and rules, the reads, the ports and their memory twins, the
  stories and the proofs. All in memory.
- **Not in it.** No host, no D1, no route, no CLI, no `apps/` change, no passkey code beyond the `Signed` value.
- **Pull requests.** One per step of section 3's groups: package and values; digest and fold; aggregate and
  commands; reads; proofs. About five.
- **Done when.** `bun run beep goals done knowledge-domain` prints it complete, and each pull request's hosted CI is
  green.
- **Before it starts.** The open questions marked "before goal 1" below are answered: reason codes, Unknown, the
  other proposals of a row, a start in the future.

### Goal 2: `goals/knowledge-surfaces`

- **Scope.** First, the passkey proof: a hosted test that the plugin verifies an assertion over a given challenge.
  Then `packages/knowledge/host` in `apps/model` as the fourth model; the D1 tables and projections; the scopes
  `knowledge:propose` and `knowledge:read` in `packages/access`; the routes `Propose`, `Accept`, `Reject`,
  `Withdraw`; `bun run beep knowledge` through `toCli`; read-only MCP tools through `toMcp`; the signing page;
  `ProbeRecheck.cron.ts`; staging.
- **Not in it.** `apps/knowledge`; a write MCP tool; any injection at session start; any offline store.
- **Done when.** T-17 and one real goal step pass end to end on staging, and `bun run beep goals done
  knowledge-surfaces` prints it complete.
- **Before it starts.** Each new Alchemy block (`toCli`, `toMcp`, any `ExternalSystem`) is checked against npm
  beta.88 in a history note like `alchemy-off-the-pin`'s step 1 ([opus-37]).

### The month

Benjamin and his agents use the CLI on real steps. Queue age and minutes per ruling are recorded from the first day
([D18]). At its end the measures decide whether a cap is needed, and the paired run's tasks are drawn.

### Goal 3: `goals/knowledge-app`

- **Scope.** `apps/knowledge`, its own Worker bound to `apps/model` ([D05]): the queue, a step's versions, the
  pulse, opening evidence, the private measures page; the signing page moves in. The paired run against memory-off.
- **Not in it.** Teams, roles beyond admin, exports, retrieval.
- **Done when.** Each screen is seen in the browser with its empty and error states, the paired run is recorded, and
  `bun run beep goals done knowledge-app` prints it complete.

### Later goals

Each starts only when its gate is met; the gates are in
[the architecture](01-architecture.md#11-the-destination-each-part-with-its-gate).

## 3. Goal 1's first forty tests, in order

Each line is given, when, then. The file is named first. A test is written and seen failing in hosted CI before its
code.

### Package and values

1. `Exports.test.ts`: given the new package, when its `package.json` is read, then the export map is the catalog's
   and has no `./*.query` ([gemini-6+opus-28]).
2. `Values.test.ts`: given `goals/ui-grammar#12`, when decoded as a `WorkItemRef`, then it succeeds.
3. `Values.test.ts`: given `T-17`, `goals/ui-grammar` and `goals/ui-grammar#0`, when decoded, then each fails.
4. `Values.test.ts`: given a proposal with `validUntil`, when decoded, then it fails ([D09]).
5. `Values.test.ts`: given a `Span` over `"A\u{1F600}B"` in `CodePoint` units, when its length is taken, then it is
   3 ([gemini-23+kimi-41]).
6. `Values.test.ts`: given a span whose end is before its start, when decoded, then it fails.
7. `Values.test.ts`: given each `Reason` code, when encoded and decoded, then it round-trips; an unknown code fails.
8. `Values.test.ts`: given each `Pointer` case, when encoded and decoded, then it round-trips.
9. `Values.test.ts`: given a `Proposer` of each case, when encoded and decoded, then it round-trips.
10. `Catalogs.test.ts`: given every case of every facet, when its words are looked up, then each has words.

### Digest

11. `Digest.property.test.ts`: given any proposal, when its support is reordered, then the digest is the same.
12. `Digest.property.test.ts`: given any proposal, when its probes are reordered, then the digest is the same.
13. `Digest.property.test.ts`: given a note changed, when digested, then the digest is the same.
14. `Digest.property.test.ts`: given a `validFrom` changed by one millisecond, when digested, then the digest
    differs.
15. `Digest.property.test.ts`: given one text in NFC and in NFD, when digested, then the digests differ
    ([astra-30]).
16. `Digest.test.ts`: given a proposal digest, head, `Accept` and a command id, when the ruling digest is taken with
    `Reject` in place of `Accept`, then it differs.

### The fold

17. `AsOf.property.test.ts`: given T-17, when asked at 2 Dec 12:00 as known 2 Dec 18:00, then Blocked.
18. `AsOf.property.test.ts`: given T-17, when asked at 2 Dec 12:00 as known 3 Dec 10:00, then Not blocked.
19. `AsOf.property.test.ts`: given T-17, when asked at 2 Dec 09:59 and at 2 Dec 10:00 as known 3 Dec 10:00, then
    Blocked and Not blocked ([astra-9]).
20. `AsOf.property.test.ts`: given T-17 withdrawn, when asked at any two times, then Withdrawn.
21. `AsOf.property.test.ts`: given the wrong-start variant, when asked at 2 Dec as known 2 Dec and as known 5 Dec,
    then Blocked and Not known.
22. `AsOf.property.test.ts`: given any versions, when `knownAt` moves later, then no answer becomes an older
    revision's unless a refutation was recorded between.
23. `AsOf.property.test.ts`: given no versions, when asked, then Not known.

### The aggregate

24. `WorkItem.story.test.ts`: given an unpublished step, when an agent submits Blocked with one pointer, then one
    `ProposalSubmitted` and the proposal is pending.
25. `WorkItem.story.test.ts`: given that proposal, when Benjamin accepts with a valid `Signed`, then
    `ProposalAccepted` and `PublicationVersionPublished` in one reply, head 1 ([opus-7]).
26. `WorkItem.story.test.ts`: given a pending proposal, when accepted with the head one behind, then `HeadMoved`.
27. `WorkItem.story.test.ts`: given a pending proposal, when accepted with another digest, then `DigestChanged`.
28. `Separation.story.test.ts`: given an accept whose ruler carries an `AgentRun`, then `NotPermitted`.
29. `Separation.story.test.ts`: given an accept from the second fixture identity of another organization, then
    `NotPermitted` ([D02]).
30. `Separation.story.test.ts`: given an accept with no `Signed`, or one over another ruling digest, then
    `NotSigned`.
31. `WorkItem.story.test.ts`: given a published Blocked waiting on pull request 704, when an agent submits Cleared
    with no probe, then `NeedsProbe`; with `GoalDone`, then `ProbeNotForThisBlocker`.
32. `WorkItem.story.test.ts`: given a Cleared whose probe holds at submit, when it fails at accept, then
    `ProbeDoesNotHold` and nothing changes.
33. `WorkItem.story.test.ts`: given Benjamin's own Cleared with no probe, when submitted and accepted by him, then
    published and self-accepted ([D17]).
34. `WorkItem.story.test.ts`: given an accept, when resent under the same command id, then the same receipt; with
    another ruler under it, then `CommandIdReused` ([opus-4+opus-5], [opus-6]).
35. `WorkItem.story.test.ts`: given the story clock stepped back before an accept, when it commits, then
    `recordedAt` is not earlier than the last ([own-1]).
36. `WorkItem.story.test.ts`: given a withdrawn step, when anything is submitted, accepted or withdrawn, then
    `WorkItemWithdrawn`.

### The reads

37. `Reads.story.test.ts`: given three sessions citing one plan row, when the queue is listed, then one row reads
    "3 sessions, 1 source".
38. `Reads.story.test.ts`: given a note holding a unique token, when every read but the queue is asked, then the
    token is in none ([D10]).
39. `Reads.story.test.ts`: given two agents' proposals, when agent A lists its own, then none of agent B's.
40. `Reads.story.test.ts`: given three steps across three instances, when `ListOpenBlockers` is asked at a cutoff,
    then it equals the fold of each step at that cutoff, the per-item order check of [D06].

After the forty: `WorkItem.prove.test.ts` states the eight named rules as invariants, and `Knowledge.verify.test.ts`
asserts Verify's assumptions as the catalog's does ([gemini-4+gemini-5]). `Api.test.ts` asserts that
`KnowledgeServer.api.ts` lists exactly the four commands, that `KnowledgeMember.api.ts` lists only reads, and that
no Api lists `Client.import` or a `Rewrite` ([own-3], [own-4]). A recheck story checks that a challenge raised by a
failed Cleared probe proposes Blocked with no probe and is accepted ([D12]).

### Invariants and where each is held

| Invariant | Property test | Prove |
| --- | --- | --- |
| Reordering a set never changes a digest | 11, 12 | none |
| A later `knownAt` never resurrects an unrefuted older version | 22 | none |
| Only a signed person who is an admin rules | 28 to 30 | `OnlyAPersonRules`, `OnlyAnAdminRules`, `EveryRulingIsSigned` |
| An accept lands at the reviewed head | 26 | `AcceptedAtTheReviewedHead` |
| A withdrawal is final | 36 | `AWithdrawalIsFinal` |
| Recorded time never goes back | 35 | `RecordedTimeNeverGoesBack` |
| An agent's Cleared and Refuted carry probes | 31 | `AnAgentsClearedCarriesItsProbe`, `AnAgentsRefutedCarriesAProbe` |

## 4. Goal 2's tests, in order

| # | The test first | It proves |
| --- | --- | --- |
| 1 | the passkey plugin verifies an assertion whose challenge is a given ruling digest | [D16]; stops goal 2 if it fails |
| 2 | each new block's declaration is in npm beta.88 | [opus-16], [opus-37] |
| 3 | two accepts on one step at once: one wins, the other `HeadMoved`; a crash, then a resend | [opus-7], [astra-20+kimi-16] |
| 4 | a resend 31 days later on the test clock gets the first receipt | [opus-18], [astra-16] |
| 5 | a zero-row guard fails the batch; a redelivered event applies once | [astra-21], [astra-25] |
| 6 | an agent credential with `knowledge:propose` proposes and cannot accept; `items:read` still reads items only | [opus-23] |
| 7 | propose, get and own-list stories through `bun run beep knowledge` | [opus-13+opus-14+opus-15] |
| 8 | MCP over HTTP refuses without a grant; it lists no write tool | [kimi-27+kimi-26], [D14] |
| 9 | a merged pull request raises one challenge and changes no answer | [D12] |
| 10 | T-17 and one real goal step end to end on staging | [D03] |

## 5. Checks before each goal

- Before goal 1: `bun run beep create-package knowledge --family context --layer domain` exists as described
  ([opus-24+opus-25]); the open questions marked below are answered.
- Before goal 2: the passkey proof is test 1, the npm check test 2. A failing test 1 stops the goal and goes to
  Benjamin as a new decision.
- Before goal 3: the month's measures exist.

## Open, for Benjamin

1. **Before goal 1: the first reason codes** ([the taxonomy](05-taxonomy-and-words.md#4-the-reason-codes)).
   - Recommended: the six proposed.
   - Five, without `WaitsOnStep`.
2. **Before goal 1: Unknown as a claimed state.**
   - Recommended: no.
   - Yes, a third state.
3. **Before goal 1: the other proposals of a row when one is accepted.**
   - Recommended: same state and reason close as "Already published"; the rest stay, marked Behind.
   - All stay.
4. **Goal 1's pull requests.**
   - Recommended: about five, one per group of section 3, each green on its own.
   - One pull request for the whole goal.

[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D03]: ../decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md
[D05]: ../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D09]: ../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D12]: ../decisions/2026-12-09-every-cleared-carries-a-witness.md
[D14]: ../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md
[D16]: ../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[D18]: ../decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md
[R07]: ../research/07-the-lanes-merged-and-checked.md
