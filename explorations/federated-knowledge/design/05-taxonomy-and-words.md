---
type: Research
title: "Taxonomy and words"
description: "The pilot's vocabulary: its record classes and facets, the states of each record, the closed reason codes and probes, the source labels, every word a person reads, the words this repository already owns, and how the vocabulary changes."
---

# Taxonomy and words

This document is the vocabulary of the pilot: what kinds of record exist, which closed lists of cases they draw on,
and the words a person reads for each. It replaces [the original taxonomy][C05] for the pilot and keeps its wider
classes as the destination. Names come from [the spine](00-spine.md). The words live once, in the contract's
`@beep/locale` `.catalog.ts` files (following [`RowReason.catalog.ts`][row-reason]), and `Sentence.rules.ts` renders
every read's sentence from them ([domain design](02-domain-design.md#7-the-pure-rules)).

## 1. The record classes of the pilot

| Class | One of it is | Identity | Changes by |
| --- | --- | --- | --- |
| Work item | one goal step, `goals/<slug>#<step>` | its organization and its `WorkItemRef` | proposals accepted on it; a withdrawal |
| Proposal | one claim an agent or Benjamin made about one step | `ProposalId` | ruled once: accepted or returned |
| Version | one accepted claim, with its two dates | the step and its revision | never; a later version corrects it |
| Evidence pointer | one record the repository already keeps, at a fixed revision | its `Pointer` | never; a new commit is a new pointer |
| Probe | one machine-checked fact from a closed set | its case and fields | its answer is asked again, never stored on the probe |
| Challenge | a proposal the recheck raised | `ProposalId`, proposer `Recheck` | as a proposal |

The captures' Scope, Actor, SourceRevision, SupportSet, SupportMember, Decision and CommandReceipt classes are gone
or folded in; [the entity model](04-entity-model-and-data-dictionary.md#11-what-became-of-the-original-entities)
says what became of each.

## 2. Facets

Each proposal and version is classified along these facets, and only these. Each is a closed list.

| Facet | Cases | Where it is used |
| --- | --- | --- |
| Claimed state | `Blocked`, `Cleared` | every proposal and version ([D12]) |
| Reason | the six codes of section 4 | every proposal and version ([D10]) |
| Correction | `Changed`, `Refuted` | every proposal after the first version ([D09]) |
| Source label | `Independent`, `SelfSourced`, `AuthorUnknown` | every evidence pointer ([D11]) |
| Proposer | `Agent`, `Person`, `Recheck` | every proposal |
| Pointer kind | `GitRange`, `PullRequest`, `CheckRun`, `PlanRow`, `SessionSegment` | every evidence pointer |
| Probe | `PullRequestState`, `GoalDone`, `CheckConclusion`, `FileDigestAtHead`, `DecisionAnswered` | Cleared and Refuted |
| Ruling | `Accept`, `Reject`, `Withdraw` | the signed digest |

No facet has an "Other" case. A claim that fits none is not made; Benjamin adds a case by a decision (section 9).

## 3. The states of each record

**A work item** is in one of three states, the state union of the aggregate:

| State | Means | Leaves by |
| --- | --- | --- |
| `Unpublished` | nobody's claim accepted yet | an accept |
| `Published` | at least one version | a withdrawal |
| `Withdrawn` | withdrawn; terminal (`capture/04:46`, [own-8]) | never |

**A proposal** is `Pending`, then `Accepted` or `Rejected`, once.

```mermaid
stateDiagram-v2
  [*] --> Pending: SubmitProposal
  Pending --> Accepted: AcceptProposal at the reviewed head and digest
  Pending --> Rejected: RejectProposal with a return reason
  Accepted --> [*]
  Rejected --> [*]
```

Behind is a mark on a pending proposal, never a state: it was prepared against an older head, and accepting it is
refused `HeadMoved` until it is sent again at the new head.

**A challenge** is a proposal; its states are a proposal's.

**An answer at two times** is one of `Answered` (with `Blocked` or `Cleared`), `NotKnown`, `Withdrawn`. The pulse
adds "Not checked" for a step with no publication.

## 4. The reason codes

Decided: a closed list of about six, no "Other", confirmed by Benjamin ([D10]). The list below is proposed and not
yet confirmed; what `reason` a `Cleared` proposal carries (the same dependency code rendered in cleared tense,
separate codes, or `Blocked` only) is open below. Each example is a real record of this repository, read on
2026-12-09.

| Code | Carries | Means | Example | Its Cleared needs |
| --- | --- | --- | --- | --- |
| `WaitsOnPullRequest` | `number` | the step cannot proceed until that pull request merges | `goals/ui-grammar#12` waited on pull request 704 ([`PLAN.md:69`][ui-grammar]) | `PullRequestState` Merged |
| `WaitsOnGoal` | `goal` | the step needs another goal complete | `knowledge-substrate-ports` waits on `modeling-ports` ([opus-33+opus-34+gemini-13+kimi-32]) | `GoalDone` |
| `WaitsOnStep` | `goal`, `step` | the step needs another step done | `goals/commands-only#3` waited on `goals/commands-only#2` ([`commands-only/PLAN.md:30-31`][commands-only]) | Benjamin's own proposal |
| `WaitsOnDecision` | `decision` | a question in a decision file is unanswered | alchemy-domain's decisions 50 and 51 are open ([opus-42]) | `DecisionAnswered` |
| `CheckFailing` | `check` | a required check fails on the step's pull request | required check "Not held" fails while a PR holds the `hold` label ([`publication.md:62-65`][publication]) | `CheckConclusion` Success |
| `WaitsOnBenjamin` | nothing | the step needs something only Benjamin can give: a sign-in, an approval, a choice | a step needing a screen check asks Benjamin for a dev server ([`ui-grammar/PLAN.md:70-71`][ui-grammar]) | Benjamin's own proposal |

`WaitsOnStep` and `WaitsOnBenjamin` have no probe, so an agent cannot clear them; Benjamin's own Cleared may carry
no probe ([D12]). That is deliberate: the probes cover what a machine can see.

**Return reasons**, for `RejectProposal`, also proposed and closed: `EvidenceDoesNotSay` ("The evidence does not say
so"), `WrongStep` ("Wrong step"), `WrongStart` ("Wrong start"), `AlreadyPublished` ("Already published"),
`NotABlocker` ("Not a blocker"), `NeedsAnotherReason` ("Needs another reason").

## 5. The probes and the source labels

The probe set is closed and decided ([D12]); its fields are in
[the entity model](04-entity-model-and-data-dictionary.md#6-probes). Each probe answers `Holds`, `Fails` or
`NotChecked`. Run 08 called these True, False and Unknown; they are renamed so that "Unknown" is not used twice, and
`NotChecked` renders on screen as "Could not check" so it never collides with the pulse's "Not checked".

| Source label | Words | Means |
| --- | --- | --- |
| `Independent` | Independent | someone other than the proposing session wrote it |
| `SelfSourced` | Self-sourced | the proposing session wrote it |
| `AuthorUnknown` | Author unknown | nobody can tell; every commit, until `agent-record` names its session |

The queue counts sources, not sessions: "3 sessions, 1 source" ([D11]). A source is one pointer target with its span
left out; a session is one `SessionLabel`.

## 6. The words a person reads

One table, every word, where it is shown. Screen words are lane opinions and my choice unless a decision is linked;
Benjamin settles them (open question 3).

| Case | Words | Shown on |
| --- | --- | --- |
| proposal `Pending` | Waiting | own list, queue |
| proposal `Accepted` | Published | own list, versions |
| proposal `Rejected` | Returned, with the return reason's words | own list |
| answer `Blocked` | Blocked | every read, pulse |
| answer `Cleared` | Not blocked | every read, pulse |
| answer `NotKnown` | Not known | every read, pulse |
| answer `Withdrawn` | Withdrawn | every read, pulse |
| no publication | Not checked | pulse only |
| correction `Changed` | It changed | versions |
| correction `Refuted` | It was wrong | versions |
| refuted version | Refuted by v{n} | versions (on the overturned earlier version) |
| self-accepted | Self-accepted | versions ([D17]) |
| proposer `Recheck` | By probe | queue, versions |
| a pending challenge | Challenged | queue, pulse lists |
| prepared at an older head | Behind | queue, own list |
| probe `Holds`, `Fails`, `NotChecked` | Holds, Fails, Could not check | queue, signing page |
| valid time | From (column), As of (picker) | versions, sentences |
| recorded time | Learned (column), As known on (picker) | versions |
| the queue | Needs you | queue heading ([`docs/ui.md:43-44`][ui]) |

A sentence joins them: "goals/ui-grammar#12 is blocked from 2 Dec 10:00: waits on pull request 704."

## 7. Words this repository already owns

The repository's [glossary][glossary] and `docs/terms/` define these; the pilot uses each only in its owned meaning.

| Owned word | Its meaning here | So this design says |
| --- | --- | --- |
| Decision | one question and its answer in a file ([`docs/terms/decision.md:4`][term-decision]) | Ruling |
| Outcome | the import's five row outcomes ([`docs/terms/outcome.md:4`][term-outcome]) | status; command receipts |
| Command | one CLI command ([`docs/terms/command.md:4`][term-command]), and a `.command.ts` kind ([`docs/map.md:25`][map]) | both, as owned |
| History | a lane's file under `goals/<slug>/history/` ([`docs/terms/history.md:4`][term-history]) | versions |
| Taken back | undoing a confirmed import ([`docs/ui.md:45`][ui]) | Withdrawn |
| Sweep | a change across files because a rule changed ([`docs/terms/sweep.md:4`][term-sweep]) | the recheck |
| Step | a plan row, built as one pull request ([`docs/terms/step.md:4`][term-step]) | the same: the work item |
| Scope | an OAuth scope in `packages/access` ([`McpIssuer.config.ts:32,81`][mcp-issuer]) | that meaning only; the tenant is the organization |
| Claim, Witness, Source | `agent-record`'s layers ([`closed.md:14`][agent-record-closed]) | prose only; code says proposal, probe, `Authorship` |
| Answer | the catalog's `packages/catalog/domain/src/Answer/` | `WorkItemAnswer` |
| Challenge | WebAuthn's challenge field | only a disagreement; the field carries the ruling digest |

The captures' "Accepted" for a proposal collides with nothing; the screen word is "Published" because the person
cares that it is served, and "Accepted" stays the status name in code.

## 8. The destination's vocabulary

The captures' wider classes (personal, team and organization spaces; SourceRevision with private and released
classes; alternative support sets; Markdown and JSON-LD renderings) stay the destination, each behind its gate
([architecture, section 11](01-architecture.md#11-the-destination-each-part-with-its-gate)). When they come:

- **PROV-O.** A version maps to a `prov:Entity` generated by the accept as a `prov:Activity` attributed to the
  ruler. The seed's bundle that carries `prov:used` is inconsistent, since PROV makes Entity and Activity disjoint
  ([gemini-15]); the mapping must not repeat it. The repository's ontology generator refuses `prov:` IRIs at gate 3
  ([gemini-9+gemini-11]), so PROV-O waits for the generator to admit them.
- **SKOS.** The reason codes and states become `skos:Concept`s in one `skos:ConceptScheme` per facet, the codes as
  `skos:notation`. Several SKOS predicates are refused by the generator's per-file lists today
  ([gemini-9+gemini-11]).
- **schema.org.** No mapping is planned; no reader of the pilot needs one.

## 9. How the vocabulary changes

- A new case in a facet, or a new word, is a decision of this packet first (`bun run beep decisions` lists them),
  then a change to the contract's value and its `.catalog.ts`, then a story that renders it.
- A case is never removed while a version uses it. A retired reason keeps its words and stops being accepted at
  submit.
- The reason list is reviewed after the month of measures: a reason Benjamin returns often with
  `NeedsAnotherReason` is evidence the list is missing a case.

## Open, for Benjamin

1. **The first reason codes** (spine, question 1; before goal 1).
   - Recommended: the six above. Each names its dependency, and two need his own proposal to clear.
   - Five, without `WaitsOnStep`: a step-on-step wait becomes `WaitsOnBenjamin`.
   - The six plus a `StepDone` probe, which amends [D12]'s closed set of five.
2. **What reason a Cleared proposal carries** (spine, question 2; before goal 1).
   - Recommended: the same dependency `Reason` code as the `Blocked` version it clears, rendered with cleared-tense
     catalog wording (such as "Pull request {number} merged", "Goal {goal} is done", "Cleared by Benjamin"). Keeps
     one closed list of six codes and pairs directly with `ProbeNotForThisBlocker`.
   - Separate `ClearedReason` codes (such as `PullRequestMerged`, `GoalCompleted`, `ClearedByBenjamin`).
   - `reason` on `Blocked` only; `Cleared` renders from its probe or "Cleared by Benjamin".
3. **The screen words** (spine, question 9).
   - Recommended: the table in section 6 (with `ProbeAnswer.NotChecked` shown as "Could not check").
   - "Cleared" on screen in place of "Not blocked".
   - "Taken back" for a withdrawal, which the import already uses for another act.
4. **What raises a plan's challenge** (spine, question 4).
   - Recommended: only probes on cited evidence, such as `FileDigestAtHead` on the plan rows a version cites; on a
     Blocked version, a changed digest flags the row for Benjamin's review without bypassing [D12]'s witness rule
     for Cleared.
   - Also a recheck that reads every plan's blocker headings (44 of 96 plans, three spellings,
     [muse-6+muse-7+muse-8]).

[C05]: ../capture/05-Taxonomy.md
[D09]: ../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D12]: ../decisions/2026-12-09-every-cleared-carries-a-witness.md
[D17]: ../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md
[ui]: ../../../docs/ui.md
[map]: ../../../docs/map.md
[publication]: ../../../docs/publication.md
[glossary]: ../../../docs/glossary.md
[term-decision]: ../../../docs/terms/decision.md
[term-outcome]: ../../../docs/terms/outcome.md
[term-command]: ../../../docs/terms/command.md
[term-history]: ../../../docs/terms/history.md
[term-sweep]: ../../../docs/terms/sweep.md
[term-step]: ../../../docs/terms/step.md
[row-reason]: ../../../packages/catalog/contract/src/Import/RowReason.catalog.ts
[mcp-issuer]: ../../../packages/access/host/src/McpIssuer.config.ts
[agent-record-closed]: ../../../goals/agent-record/history/2026-12-04-closed.md
[ui-grammar]: ../../../goals/ui-grammar/PLAN.md
[commands-only]: ../../../goals/commands-only/PLAN.md
