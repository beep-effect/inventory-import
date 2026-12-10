---
type: Research
title: "Product requirements"
description: "The pilot's requirements for one person and his agents: the handoff on real data, requirements K-01 to K-20 with their evidence, what became of P-01 to P-09, the screens, the measures and the rollout."
---

# Product requirements

The pilot lets Benjamin's agent sessions tell each other, through him, which goal steps are blocked and since when,
and lets him trust what they read. It replaces [the original requirements][C07], written for teams of people, with
requirements for the people the pilot has: Benjamin and his agents ([D02]). Names come from
[the spine](00-spine.md); the words a person reads are in [the taxonomy](05-taxonomy-and-words.md).

## 1. Who uses it

| Who | Job | What they see when it works |
| --- | --- | --- |
| An agent session (Claude, Codex, Grok, others) | Report that a step is blocked or cleared, with evidence; ask whether a step it is about to start is blocked | its proposal's status; the accepted answer for a step, as a sentence and pointers |
| Benjamin, reviewing | Rule on what agents propose, one touch each, and correct what was wrong | a queue headed "Needs you", one row per step and claimed state, sources counted |
| Benjamin, deciding what to do | See which steps are blocked today, and explain last week's answer | the pulse and a step's versions, each with both dates |
| A fixture second person | Prove the two-person cases on two identities | nothing in the pilot; stories only ([D02]) |

Agents never see the queue or another session's pending text ([grok-31]). Benjamin is the only person who rules.

## 2. The handoff, on real data

The example is `goals/ui-grammar#12`, the step that builds `packages/catalog/web`. Its plan says it waited on
reference-grade's step 6, pull request 704, which has merged
([`goals/ui-grammar/PLAN.md:69-70`][ui-grammar-plan]). The fixture `goals/t-17#1` replays the captures' T-17 times
exactly; the real step shows the same path with this repository's records.

1. **An agent finds the blocker.** A Codex session planning step 12 sees that it needs pull request 704. It runs
   `bun run beep knowledge propose goals/ui-grammar#12 --blocked --waits-on-pull-request 704 --from <instant>
   --support pr:704@<head> --support plan:ui-grammar#12@<commit>`. The route reads both pointers, labels the plan
   row `AuthorUnknown` (a commit's session cannot be named yet, [D11]) and pull request 704 `Independent` (authored
   outside this session). The CLI prints the proposal id and "Waiting".
2. **A second session says the same.** A Claude session cites the same plan row. The queue shows one row for
   `goals/ui-grammar#12`, Blocked, "2 sessions, 2 sources, 1 independent".
3. **Benjamin accepts.** He opens the row, opens the pull request pointer, and accepts. The signing page asks for
   one passkey touch. Both proposals with the same state and reason close in the same commit if he chooses that rule
   (open question 2). The pulse counts step 12 under Blocked.
4. **Another session asks.** A Grok session about to start step 12 calls `bun run beep knowledge get-work-item
   goals/ui-grammar#12`. It reads "goals/ui-grammar#12 is blocked from 2 Dec 10:00: waits on pull request 704." with
   the two pointers, and no other session's words.
5. **The world changes.** Pull request 704 merges. Within the hour the recheck finds `PullRequestState` 704 `Merged`
   holds and submits a challenge: Cleared, Changed, from the merge time. The queue row says "By probe". Benjamin
   accepts with a touch. Step 12 now reads "Not blocked".
6. **Asking about the past.** Benjamin asks for step 12 on the day before the merge, as known that day: Blocked. The
   same day as known today: still Blocked, since the Cleared starts at the merge. The fold is in
   [the architecture](01-architecture.md#6-the-two-clocks).

## 3. Requirements

Each requirement has its acceptance evidence: a test that hosted CI runs, or a screen seen in the browser. The goal
that proves each is in [the plan](06-build-vendor-and-phased-plan.md).

| Id | Requirement | Acceptance evidence |
| --- | --- | --- |
| K-01 | An agent proposes Blocked or Cleared for one goal step, with one or more evidence pointers, through the CLI. | Story: a submit with an agent credential holding `knowledge:propose` returns a proposal id; one without it is refused. |
| K-02 | A proposal names a reason from the closed list; a note is optional and free. | Decode test: a reason outside the list fails; a note is accepted. |
| K-03 | Each evidence pointer is read and labelled by the route, never by the proposer. | Story: a crafted label in the request is ignored; an unreadable pointer is refused `EvidenceNotFound`. |
| K-04 | An agent's Cleared carries a probe on the dependency the Blocked version names, holding at submit and at accept. | Stories: no probe refused `NeedsProbe`; wrong dependency refused; holds at submit and fails at accept refused `ProbeDoesNotHold`. |
| K-05 | An agent's Refuted carries a passing probe; without one only Benjamin may propose it. | Story with two fixture identities and an agent. |
| K-06 | A resend after a lost reply gives the same proposal, and a different request under the same command id fails. | Story: same receipt; `CommandIdReused`. |
| K-07 | An agent sees the status of its own proposals and no one else's. | Story: `ListMyProposals` for agent A lists none of agent B's. |
| K-08 | Benjamin sees every pending proposal, grouped by step and claimed state, with sessions, sources and independent sources counted. | Story: three sessions citing one plan row read "3 sessions, 1 source". |
| K-09 | Benjamin opens any pointer's excerpt and sees whether it still matches its digest. | Story: a changed file reads "Changed since it was cited". |
| K-10 | Every accept, reject and withdraw carries one passkey assertion over the ruling digest; there is no batch. | Goal 2 hosted test: no assertion, refused `NotSigned`; an assertion over another digest, refused. |
| K-11 | An accept commits the proposal's status and the new version together. | Story: after accept, the version and the ruled id are both present; no state has one without the other. |
| K-12 | A ruling made against an old head or a changed digest is refused. | Stories: `HeadMoved`, `DigestChanged`. |
| K-13 | A step answers at any valid time and any known time, both explicit. | Property test: T-17 at its 10:00 edge both sides; the wrong-start variant. |
| K-14 | A correction says either "it changed" or "it was wrong", and an earlier accepted version stays in the versions. | Story: `GetWorkItemVersions` lists both versions with their marks. |
| K-15 | A withdrawn step answers "Withdrawn" at every time, and takes no more proposals. | Story at three cutoffs; a submit after it refused `WorkItemWithdrawn`. |
| K-16 | No read gives a model the agent's own words. | Story: a unique token in a note appears in no read but the queue. |
| K-17 | Agents read only when they ask; nothing is injected. | Goal 2 hosted test: the MCP server lists read tools only, and the CLI's commands write no hook, memory file or start-up list. |
| K-18 | The pulse counts each step once per word: Blocked, Not blocked, Not known, Not checked, Withdrawn. | Story: five sessions on one step count one. |
| K-19 | Queue age and minutes per ruling are recorded from the first day; per-harness numbers are on the private page only. | Story: `GetReviewMeasures` after two rulings; the pulse read has no per-agent field. |
| K-20 | A call made with no connection fails and says so; nothing is queued. | CLI test: the error names the connection; no local file is written. |

## 4. What became of P-01 to P-09

| Original | Fate | Why |
| --- | --- | --- |
| P-01, offline capture and reading | Removed; K-20 replaces it | [D20]: no machine shown to work disconnected; no sync engine ([grok-39+opus-17+kimi-15]) |
| P-02, the contributor controls the sharing boundary | Removed for the pilot | one reader; private and released sources wait for a second ([D11]) |
| P-03, queued and submitted outcomes differ | Narrowed to K-06 and K-20 | nothing is queued; retries bind by command id |
| P-04, reviewer adjudicates, teammate uses | Kept as K-08, K-10, K-11, K-12 | the reviewer is Benjamin; "concurrent dispositions" are `HeadMoved` |
| P-05, two dates for corrections | Kept as K-13, K-14 | instants, not whole days ([astra-9]); Markdown and JSON-LD wait |
| P-06, an interpretable pulse | Kept as K-18 | counts steps; "Not checked" is its own word |
| P-07, withdrawal and access changes differ | Withdrawal kept as K-15; access changes removed | one reader; withdrawal hides at every time ([own-8]) |
| P-08, responsibility is visible | Kept on the versions view | proposer and ruler shown; queue age in K-19 |
| P-09, no individual signal to leadership | Reworded as K-19 | the individuals are agents; their numbers go to a private page ([D19]) |

## 5. The screens

The screens are `apps/knowledge`, goal 3 ([D05]). Goal 2 ships only the signing page. Every screen follows
[`docs/ui.md:33-37,42,58,62`][ui]: status is words plus colour through `StatusPill`, tables are the main surface,
every async view has four states (loading, empty, error, data), one filled primary button per surface, codes in
`font-mono`.

### The review queue, "Needs you"

- **Reads.** One row per step and claimed state: the step (`goals/ui-grammar#12` in `font-mono`), the claimed word
  (Blocked, Not blocked), the reason's words, "2 sessions, 2 sources, 1 independent", the oldest waiting time, the
  probe answers (Holds, Fails, Could not check), and the marks Behind, Challenged and By probe. Notes show here
  only, in a column marked as the agent's words.
- **Does.** Opens a row; opens a pointer's excerpt; accepts or returns with one touch each. Return needs a return
  reason from the closed list.
- **Loading.** Skeleton table rows; no old rows or ruling buttons are shown while loading.
- **Empty.** "Nothing needs you." with the time of the last ruling.
- **Error.** "The queue could not be read: <reason>. Try again." Nothing old is shown in its place.

### One step's versions

- **Reads.** Every version: the word, "From" (valid time), "Learned" (recorded time), the correction's mark (It
  changed, It was wrong), the refuted mark ("Refuted by v{n}" on any version a later version refuted, so an
  overturned claim never looks accepted), Self-accepted, the proposer and the ruler, the pointers. A withdrawn step
  shows the withdrawal last.
- **Does.** Sets "As of" and "As known on" to ask the past; the answer at those times is shown above the table with
  its sentence. Withdraws, with one touch.
- **Loading.** Skeleton version rows; no old answer banner is shown while loading.
- **Empty.** "Nobody has reported on this step." (Not checked.)
- **Error.** "This step's versions could not be read: <reason>. Try again." Nothing old is shown in its place.

### The pulse

- **Reads.** Counts of steps per word for the goals not yet complete, at "now" by default and at any two times. Each
  count opens the list of its steps. The pulse shows no number per agent, session or harness ([D19]).
- **Loading.** Skeleton count cards; partial numbers are never shown.
- **Empty.** "No open goals have steps to count."
- **Error.** "The pulse could not be counted: <reason>." The counts are never shown partially as if whole.

### Opening evidence

- **Reads.** The excerpt, its pointer (commit, path, span or pull request at head), its source label, and whether it
  still matches its digest. Opening it does not mark the claim as verified ([grok-14+gemini-30+kimi-40]).
- **Loading.** "Loading excerpt..." while `EvidenceReader` fetches by pointer.
- **Empty.** "No text at that span." with the pointer and source label still shown.
- **Failure.** "This evidence can no longer be read: <reason>." The proposal stays reviewable; the row says so.

### The private page of measures

- **Reads.** Queue age (oldest and median), minutes per ruling, and per harness and model: proposed, accepted,
  returned, and the share accepted. A period selector. Reachable from Benjamin's menu only.
- **Loading.** Skeleton measure cards and table.
- **Empty.** "No rulings in this period."
- **Error.** "Measures could not be read: <reason>. Try again." Nothing old is shown in its place.

### The signing page

- **Reads.** What will be signed, in words: "Accept: goals/ui-grammar#12 is blocked from 2 Dec 10:00, waits on pull
  request 704. Reviewed at revision 0." with the digest's first characters in `font-mono`, each probe result (Holds,
  Fails, Could not check), and a clear notice when no `Independent` source backs the proposal.
- **Does.** One passkey prompt; one ruling.
- **Loading.** "Loading proposal to sign..." with the sign button disabled.
- **Empty.** "This proposal is no longer waiting to be ruled on." when already accepted, returned or withdrawn, with
  no sign button.
- **Failure.** "The passkey did not sign. Nothing was recorded." with a button to try again.

## 6. The measures

The captures' targets ("20% less time", "80% in two working days") had no denominator and no baseline ([R07],
section 2, item 8). These have both.

| Question | Measure | Denominator | Comparison |
| --- | --- | --- | --- |
| Does it help agents? | rescued and regressed tasks | all paired tasks, at least 20, kept case by case | memory-off: the same task with the knowledge reads unavailable ([grok-6+grok-7+grok-8]) |
| Is the load bearable? | minutes per ruling | all rulings in the period | none in the pilot; the month sets a baseline ([D18]) |
| Does the queue keep up? | queue age, oldest and median | all pending proposals at each daily sample | the month's own trend |
| Are agents worth hearing? | share accepted per harness and model | all proposals of that harness in the period | the other harnesses; private page only ([D19]) |
| Can a zero be trusted? | pulse counts matching a hand count | all steps of three sampled goals, weekly | a hand count of their plans by Benjamin |
| Do probes catch staleness? | challenges accepted | all challenges raised | none; a low share means probes are noisy |

Memory both rescues and harms coding agents: on MemDev-Bench improvement tasks rose from 35.3% to at best 42.6% with
4.8% to 9.9% harm ([grok-6+grok-7+grok-8]), and on VibeMemBench eleven of twelve pairings did not beat memory-off
([grok-10+muse-22+opus-43+kimi-35]). So the pilot is judged on paired rescues and regressions, not on use.

## 7. The rollout

| Stage | What runs | Ends when |
| --- | --- | --- |
| Fixtures | goal 1: T-17 and two fixture identities in stories | hosted CI green on the domain |
| Staging | goal 2: the CLI, MCP reads, signing page and recheck on staging; T-17 and one real step end to end | both pass on staging |
| One month, CLI only | Benjamin and his agents on real goal steps; measures from day one | thirty days of measures |
| Screens | goal 3: `apps/knowledge` | each screen seen in the browser; the paired run done |

## 8. Out of the pilot

Teams and roles beyond Benjamin, private and released sources, offline capture and reading, Markdown and JSON-LD
renderings, retrieval and vectors, automatic extraction from transcripts or memory files, injection at session
start, bulk accept, queue caps, and numbers per agent on the pulse. Each has its gate in [the
architecture](01-architecture.md#11-the-destination-each-part-with-its-gate).

## Open, for Benjamin

1. **Which steps the pulse counts** (spine, question 8).
   - Recommended: the steps of goals not yet complete whose plan status is not `done` or `dropped`.
   - Every step of every plan.
   - Only steps with a publication.
2. **The other proposals of a row when one is accepted** (spine, question 3).
   - Recommended: same state and reason close as "Already published"; the rest stay, marked Behind.
   - All stay, marked Behind, each ruled on its own.
   - All close in the same commit.
3. **Return reasons** (spine, question 6).
   - Recommended: the closed list only, so a return carries no instruction back to an agent.
   - The closed list plus one line of his own words.
   - Free text only.
4. **The paired run's tasks.**
   - Recommended: 20 real goal steps drawn from the month, each run once with the reads and once without.
   - 20 synthetic tasks built on the T-17 fixture.

[C07]: ../capture/07-Product-Requirements.md
[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D05]: ../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md
[D11]: ../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md
[D18]: ../decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md
[D19]: ../decisions/2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md
[D20]: ../decisions/2026-12-09-the-pilot-has-no-offline-queue.md
[R07]: ../research/07-the-lanes-merged-and-checked.md
[ui]: ../../../docs/ui.md
[ui-grammar-plan]: ../../../goals/ui-grammar/PLAN.md
