---
type: Research
title: "Lane report, Muse Wonder 1.0: the product"
description: "The requirements for one human and many agents, the screens, review burden, measures and words. The lane's own report, unedited and unchecked here; report 07 says which of its claims held."
---

# MUSE lane — the product

## 1. Verdict

The pilot is sound as a *correction machine* and unsound as a *collaboration product*. With one human and many agents its real job is narrower and better: let Benjamin stop being the only memory between agent sessions, without letting any single session rewrite what the team believes. Keep the bitemporal correction, the exact-evidence rule and the one-count-per-item pulse. Cut offline private capture, multi-person permission theatre and the organisation story from the pilot. Rewrite every screen and every measure for one reader who is also the only reviewer. The taxonomy needs plain words; half its terms collide with words this repository already owns.

## 2. Answers A to E

**A. Most damaging flaw.** The PRD designs a social protocol (contributor, reviewer, lead, teammate as four people) and then the pilot staffs it with one person and his agents (decision `2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md`). Every requirement that spends effort keeping people apart — private-to-team promotion, grant revocation between readers, queue-age for unassigned reviews, “nonparticipation contributes no signal” — is either vacuous or actively hides the pilot’s real risk, which is the opposite: one tired reviewer ratifying agent claims about his own work faster than he can check them. The design protects against disclosure between people who do not exist yet, and under-protects against rubber-stamping by the one person who does.

**B. Delete from the pilot.** P-01 as written (personal offline capture with cached shared results, sync labels and an offline retention policy). The pilot’s evidence already lives in this repository and in the scrubbed session store (`goals/agent-record`, `goals/agent-briefings`); agents run on Benjamin’s machines against a checkout. A local intent queue with three honest states (Draft, Queued, Sent — see §6) keeps the only part of P-01 the pilot can falsify. Full offline shared reading is a second product.

**C. Missing and cannot ship without.** A *review budget with teeth*: a daily ratification cap, a “decide later” state that is not a silent queue, expiry for stale proposals, and seeded-error checks on the reviewer. Without it the review queue becomes the system’s failure mode within weeks (§4.3). Second, a real-data definition of “work item” and “blocker” bound to `goals/` and pull requests (§3.2); T-17 as an invented ticket proves the clock logic and nothing about the product.

**D. What changes with one human and many agents.** Contributor and reviewer collapse into an author–editor loop where the author is usually software. So: proposals must carry agent identity (harness, model, session, goal and plan it served) as first-class reading matter, not audit trivia; acceptance must be cheap to *undo* and expensive to do *in bulk*; the pulse is a personal instrument, not a management report, and must never rank agents or sessions; and “coverage” stops meaning “other people’s sources synced” and starts meaning “these goals and pull requests were actually swept, at this time, by this run”. §3 gives the requirement-by-requirement rewrite.

**E. First three goals.**

| # | Goal | Definition of done |
|---|---|---|
| 1 | Domain core on real subjects: `packages/knowledge/domain` with work items bound to goal slugs and PR numbers, the four commands and three reads, T-17 kept as a fixture plus one live goal carried end to end | Hosted CI green; the live goal’s history answers both clock questions from real commits; duplicate and stale-head cases proven; no offline or multi-scope code |
| 2 | CLI and MCP surface Benjamin’s agents actually use: propose, list-pending, history, open-evidence, with agent attribution and the review-budget rules enforced server-side | An agent session proposes a claim about a real PR unaided; Benjamin ratifies and corrects it from the CLI; a seeded false claim is caught by the seeded-error report; queue metrics (age, minutes per decision) are emitted |
| 3 | `apps/knowledge`: review queue, item history, evidence opener, pulse (§4) | The four screens pass the repo’s screen standards (four states each, words in one `.data.ts`, one filled button); Benjamin runs a full week of real proposals through it; the pulse reconciles exactly against a hand count for that week |

## 3. Findings on the documents

Each finding names the document, quotes the claim in a few words, says what I checked, and what to do. Repository references are `file:line`-style paths in this worktree; world claims carry a URL.

**F1 — PRD (capture/07), “Who uses it”: four participants, four jobs.** Checked against the pilot decision: the pilot’s people are Benjamin and his agents; two-person cases live on fixtures. A four-person table in the pilot PRD is not harmless generality — it drives P-02, P-07, P-08 and P-09 into permission cases the pilot cannot exercise with real data, so none of them can fail in use. *Do:* rewrite the table to two rows (Benjamin; an agent session acting for Benjamin) and move the four-person table to the destination design, gated on “a second named person joins”.

**F2 — PRD, P-02 “the contributor controls the sharing boundary … private source title, excerpt, identifier, URL and attachment are all absent”.** With one human, there is no second audience to leak to; the boundary that matters is *session scratch → published claim*, i.e. an agent must not publish its own chain-of-thought, a canary secret, or another session’s text as “evidence”. The repo already learned this the hard way: `goals/agent-record/SPEC.md` forbids any cut from a real session appearing in this public repository. *Do:* keep the preview-and-match acceptance test, retarget it at agent drafts, and inherit the agent-record redaction rule verbatim.

**F3 — PRD, P-06 and “What to measure”: “20 representative handoff tasks … 20% less median time”.** Twenty paired tasks cannot support a median-time claim with any useful confidence, and “handoff” between Benjamin and himself measures his memory of having done the task, not transfer. The cited benchmarks make the stronger point: VibeMemBench found 11 of 12 solver/memory pairings at or below the memory-off baseline on executable coding tasks (https://arxiv.org/abs/2609.23570). *Do:* replace time-to-answer with executable outcomes on this repo (tests pass, PR merges, no 30-day rework — the definitions already in `goals/agent-outcomes/SPEC.md`), and report rescued and regressed cases one by one. §5 details this.

**F4 — PRD, P-09: “private drafts, rejected proposals and nonparticipation contribute no … signal to the lead pulse.”** Correct and, for the pilot, self-referential: lead and contributor are the same person, so the clause protects Benjamin from himself. Its real pilot value is different and unstated — the pulse must not become a scoreboard of *agent activity* (sessions run, proposals filed), because that number will be optimised by the agents’ operator, who is also Benjamin. SPACE’s warning against single-dimension activity measures applies with full force to agent counts (https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/). *Do:* keep P-09, rewrite its rationale as “no activity counts, ever; work items only”.

**F5 — Taxonomy (capture/05), `record/Scope`, `record/Actor`, `proposal-disposition`, `operational-state`.** Checked against `docs/terms/` and `docs/glossary.md`: this repository already owns *Decision* (one question, one file, `docs/terms/decision.md`), *Outcome* (the five import outcomes: Ready, Needs a decision, Cannot import, Left out, Already there — `docs/terms/outcome.md`), *Command* (a CLI command file, `docs/terms/command.md`), *Goal* and *Plan*. The taxonomy’s `Decision`, `CommandReceipt`, `Scope` and `Blocked/Cleared` will be read by the same people who read PLAN.md files where “Current blocker” is prose and step status is `todo/doing/done/dropped` (`goals/README.md`). Two vocabularies for “what state is this work in” guarantees confusion. §7 proposes the merged word set.

**F6 — Package proposal (capture/01) and PRD: “work item T-17”, a ticket.** This repository has no ticket system. Its work items are goals (`goals/<slug>/SPEC.md` + `PLAN.md`), steps inside a plan (numbered rows, status one word), and pull requests; `bun run beep goals done <slug>` already defines “complete” from SPEC status, Acceptance checkboxes, plan step statuses and open PRs (`docs/commands.md`, `goals/README.md`). A blocker here is concrete: a plan’s “Current blocker” section plus a step stuck in `doing`/`todo` with a “Waits on” entry. Building the pilot around an invented ticket ID means the first real user question — “which of my goals is actually blocked, and since when?” — is out of scope of the fixture. §3.2 of the lane research redefines T-17 on real data.

**F7 — Architecture reference (capture/08) §5–6 and data dictionary (capture/04): the two-clock model.** This is the strongest part of the packet and survives checking. The worked fixture (Dec 1 Blocked, Dec 3 correction effective Dec 2, withdrawal Dec 4) is internally consistent across 04, 05, 06 and 08, including the rule that a withdrawn publication answers nothing in ordinary reads and that loss of evidence never manufactures a `Cleared`. Keep it. One product gap: no document says what the *person sees* at the moment a correction lands — which screen changes, and whether yesterday’s pulse is re-issued or annotated. §4.2 specifies it.

**F8 — Context seed (capture/federated-agent-knowledge-architecture.md) §1.1, “No-Escape Theorem”, arXiv:2603.27116.** I opened the arXiv record: the paper exists (“The Price of Meaning: Why Every Semantic Memory System Forgets”, submitted 28 Mar 2026, https://arxiv.org/abs/2603.27116). But the seed inflates a theorem about semantically continuous kernel-threshold memories into a licence for the whole six-plane edifice. The theorem, even taken at face value, argues for keeping exact records beside semantic recall — which the pilot’s evidence spans already do. It argues for nothing about PROV-O tiers, dreaming agents or OWL reasoning. *Do:* cite it once, for “keep the exact excerpt”, and delete it as a load-bearing justification elsewhere.

**F9 — Seed and vault (capture/agent-knowledge-vault.md): six planes, full three-tier PROV-O, background “dreaming” consolidation.** For a one-human pilot this is destination architecture presented as foundation. The review (capture/federated-agent-knowledge-architecture-review.md) already reaches the right conclusion — ship a documented PROV-O subset, defer the rest behind a conformance matrix — and the packet should follow its own review. Dreaming agents that *propose* are the pilot’s normal case (agent sessions propose); dreaming agents that *consolidate unattended* contradict the review-budget finding (F/C above) and should be a named later gate, not a plane.

**F10 — PRD rollout §2, “one workstream … run the pulse alongside its normal status review”.** In the pilot the “normal status review” is Benjamin reading PLAN.md files and `bun run beep goals`. Unless the pulse is *better than that page* — fewer words, exact reconciliation, one click to evidence — it will be the second tab he stops opening. The acceptance test for the pulse should be comparative: for one real week, the pulse and a hand count from the plans agree exactly, and the pulse took less time to read. §5 keeps this as the pilot’s trust measure.

**F11 — Data dictionary, `SupportSet`/`SupportMember` (AND within a set, OR across sets).** Logically clean, product-hostile: no screen in any document shows a reviewer what “one complete route” looks like, and an agent asked to supply “a support set” will supply sprawling ones. For the pilot, one claim should need *one cited excerpt that says so*, with corroboration as an optional second citation. Keep the AND/OR rule in the domain for the destination; present and prompt for the single-route case now.

**F12 — PRD P-04, “concurrent dispositions produce one result and a clear conflict for the other reviewer”.** Un-testable with one reviewer except on fixtures (the decision already says so). Keep the domain rule (it is cheap and correct), but strike it from the pilot’s *acceptance evidence*; pilot acceptance should spend its budget on the single-reviewer failures that will actually happen: stale-base acceptance, duplicate agent submissions of the same claim, and acceptance of a claim whose evidence was since edited.

## 4. Lane research

### 4.1 The PRD rewritten for the decided pilot, and P-01 to P-09

**Who uses it now.** Two participants:

| Participant | Job | Observable outcome |
|---|---|---|
| Benjamin (only human; reviewer and reader in one) | Ratify or return agent claims about goals and PRs; read what is blocked and act on it | Every published claim names the session that proposed it and the excerpt that supports it; the pulse counts blocked goals once each, with coverage he can inspect |
| An agent session (delegated, scoped to one goal or PR) | Propose a claim while working; reuse published claims instead of re-deriving them | A proposal leaves the session as a draft Benjamin can accept, return or let expire; a reused claim can be opened at its evidence and checked against the current checkout |

**What a “work item” and a “blocker” are here.** From the repository itself: a work item is a goal (`goals/<slug>/`, SPEC + PLAN) or a pull request in that goal; a plan step is identified as `goals/<slug>#<n>` (`goals/README.md`). “Blocked” in the wild is the plan’s “Current blocker” prose plus a step whose status is not `done` while its “Waits on” names another step, goal or person. `bun run beep goals done <slug>` (`docs/commands.md`) is the existing authority for “finished”: SPEC `status: done`, all Acceptance boxes checked, every step `done` or `dropped`, no open PR of the goal. The knowledge pilot must not invent a parallel tracker: a claim’s subject is `goals/<slug>`, `goals/<slug>#<n>` or `pr/<n>`, and the pulse’s denominator is “goals active on main at the cutoff”. That is also what makes reconciliation (F10) possible — the denominator already exists as files.

**T-17 becomes a real case.** Keep T-17 as the deterministic clock fixture (it is a good one). Add, as the pilot’s graduation case, one live goal — call it the *T-17-with-real-data* case: an agent working in a goal (say `goals/modeling-ports`) files “step 4 is blocked on the owned-ports draft PR” citing the plan’s own “Waits on” cell and the PR state; Benjamin ratifies; days later the PR merges and a second claim, “cleared effective the merge date”, is ratified citing the merge commit; the item’s history must then answer “blocked” as known before the merge and “not blocked” as now known about that same week, and `bun run beep goals` remains the independent cross-check. If the system disagrees with the plans on disk, the system is wrong — that sentence is the pilot’s oracle, and no invented ticket can provide it.

**P-01 to P-09: disposition.**

| ID | Verdict | Pilot form |
|---|---|---|
| P-01 offline capture | **Falls away** (defer) | Agent sessions already run locally; keep only Draft/Queued/Sent on the proposal composer. Gate for revival: a named disconnected workflow |
| P-02 sharing boundary | **Changes** | Boundary is agent-draft → published. Preview must show exactly the wording and the one excerpt readers will open; session text, secrets and other sessions’ content are refused by the agent-record redaction rule, checked before submit |
| P-03 queue outcomes | **Survives** | Retry yields one Pending proposal; expired delegation yields a visible failure and a kept draft. This is the pilot’s most-hit path (agents retry constantly) |
| P-04 adjudication | **Changes** | Reviewer is Benjamin; the operative cases are stale base, duplicate claims from parallel sessions, and bulk-accept refusal. Two-reviewer concurrency stays a fixture |
| P-05 corrections, two clocks | **Survives, core** | Unchanged, plus: Markdown and JSON-LD agreement is deferred — the pilot’s second view is the CLI, not an export format |
| P-06 lead’s pulse | **Survives, rewritten** | Denominator = active goals on main; counts distinct blocked goals/steps once; coverage = which goals/PRs the last sweep actually read and when; unknown is a label, not a zero |
| P-07 withdrawal | **Survives** | Withdrawal hides the claim everywhere including history and agent reads; grant-revocation between people is fixture-only |
| P-08 responsibility | **Changes** | Every claim shows proposing session (harness, model, goal served), ratifier (Benjamin), effective date, learned date, evidence. “Current owner” of a goal is read from its plan/SPEC, labelled current, never backdated |
| P-09 no private signal | **Survives, strengthened** | Drafts, returned proposals and agent activity counts contribute nothing to the pulse — and no per-agent or per-session counts are displayed anywhere in the product |

### 4.2 The screens of `apps/knowledge`

House rules applied throughout, from `docs/ui.md` and `docs/standards/`: components from `@inventory/ui` only; colour from theme tokens and only where it means something; IBM Plex Sans, codes in the monospace face (`docs/ui.md`); every async view in four states — loading (skeleton), empty (what to do next), error (what happened, what to try), data; status as words plus colour via one `StatusPill` mapping; all UI words in one `.data.ts` table per screen, never inline; a review screen fits 1440×900 with no page scroll, at most 40 words outside the table, one filled button (`docs/standards/review-screen.md`); below 768 px the review becomes an approval flow, one decision at a time (`docs/standards/phone.md`); AI output lands as a proposal with its reason and a person confirms it (`docs/standards/proposals.md`, `docs/standards/agent-decisions.md`: structured output, `confidence` high/medium/low with a one-sentence basis, who proposed and who accepted recorded). Targets: `apps/knowledge` is a new app with its own Worker (decision of 2026-12-09); it draws with `@inventory/ui` like `apps/inventory` but releases independently.

**(a) The review queue — “Needs you”.** *Reads:* one row per pending proposal: work item in `font-mono` (`goals/forms#7`, `pr/1509`), the claim in one line (“Step 4 is blocked on the owned-ports draft”), effective date, who proposed it (agent session, model, goal it served), how long it has waited, and the excerpt’s first line. Rows sort oldest first; near-duplicates from parallel sessions are grouped under one heading with a count, never as separate rows begging separate clicks. *Does:* Accept (the one filled button, named for its outcome: “Publish: step 4 blocked”), Return with a reason (chosen from a short list plus one free line — the reason goes back to the proposing session’s next briefing), Let expire, and Open evidence. No bulk accept for agent guesses (the repo’s own rule for guesses in `docs/standards/proposals.md`); a bulk action exists only for the rule-ratified classes of §4.3, and is labelled as such. *Empty:* “Nothing needs you. Agents’ drafts stay drafts until you publish them.” with the count of drafts in flight. *Failure:* evidence that cannot be opened disables Publish for that row with the words on the row (“The cited excerpt changed since this was proposed — ask for a fresh citation”), never a toast alone; a stale-base row shows “The published answer changed while this waited” and offers re-read, not force. *Words:* queue title `Needs you`; states Draft / Needs you / Published / Returned / Expired — deliberately echoing the review words this repo already uses (`docs/ui.md` on `defaultReviewWords`), so Benjamin learns one vocabulary, not two.

**(b) The lead’s pulse — now Benjamin’s morning page.** *Reads:* the count first, in words: “3 goals blocked · checked 41 goals and 18 open pull requests · sweep finished 07:42 · 2 goals not checked (named)”. Then the table: one row per blocked goal or step, what blocks it (one line, from the ratified claim), since when (effective date), who can unblock it where the plan says so, and age. Nothing else. No charts, no activity, no agent names. *Does:* open the item’s history; open the evidence; mark “I have acted on this” (a personal tick that changes nothing published — kept out of the domain, in the app only); re-run the sweep. When a correction lands, the page does not silently rewrite last week: it shows “Changed since yesterday: goals/forms#7 — was blocked, cleared effective Tuesday (learned today)” (F7). *Empty:* zero is a sentence, not a number: “Nothing blocked in the 41 goals checked at 07:42.” — with the coverage attached, because a zero without its denominator is the failure this whole product exists to prevent (PRD P-06; review §6, “define the denominator on the dashboard”). *Failure:* a sweep that could not read a source says so on the count line (“2 goals not checked”) and the count is labelled partial; it never renders unknown as cleared. *Words:* “Blocked goals”, “Checked”, “Not checked”, “Changed since yesterday”. The word “pulse” survives only as the page’s name in navigation; on the page itself it explains nothing and is dropped.

**(c) History of one work item.** *Reads:* a vertical list, newest learned first: each published version with its effective interval (“Blocked from 1 Dec”, “Not blocked from 2 Dec — learned 3 Dec”), who proposed and who ratified, and the citation. The two clock questions are two explicit controls, labelled in plain words: “What did we know on <date>?” and “What do we now know about <date>?” — the picker pair is the feature (capture/08 §6), so it is drawn as a pair, never as one date box with a mode switch. Withdrawn items show the withdrawal as an event and then nothing else in ordinary reading. *Does:* open evidence per version; propose a correction (prefilled as a new draft against the current head); copy a link to a version. *Empty:* “No published claims about this goal yet. Drafts from agent sessions appear here once you publish them.” *Failure:* a version whose evidence is no longer openable stays listed with its wording struck through by label (“Evidence no longer available — claim not shown as supported”) and is excluded from the current answer, per the rule that an unsupported current version is suppressed rather than replaced by an older one (capture/04). *Words:* “Learned” for knowledge time, “From” for effective time; never “valid time” or “transaction time” on screen.

**(d) Opening evidence.** *Reads:* the excerpt itself, verbatim, with its source named in the person’s terms (“PLAN.md of goals/forms, lines 40–44, as committed in `a1b2c3d`” or “pull request 1509, description, as of Tuesday”), the claim sentence it is meant to support directly above it, and one line saying what the excerpt does *not* show where that matters (“This shows the step waits on the PR. It does not show the PR is stuck.”). That last line is the product’s answer to the citation-membership fallacy the review identifies (capture review §3: a citation can belong to the opened set and still not support the claim — negation and attribution are the classic traps). *Does:* “Supports this claim” / “Does not support it” are the reviewer’s two buttons at the moment of ratification; after publication the opener is read-only with “Propose a correction”. *Empty:* not applicable — an opener with nothing to show is a failure. *Failure:* indistinguishable unavailable (“This evidence is not available to you”) for missing, withdrawn and not-permitted alike (capture/03), said in one sentence with what to do (“Ask the proposing session for a citation you can open”). *Words:* “Evidence”, “Cited in”, “As committed in”. Never “span”, “selector” or “support set”.

### 4.3 Review burden: what one reviewer can ratify, and what a rule may ratify

The research converges from three directions. First, attention collapses under repetitive approval load: “approval fatigue” is now the named failure mode of human-in-the-loop agent systems — reviewers rubber-stamp when volume outpaces meaningful evaluation, and the fix is architectural (fewer, higher-stakes items; expiry; seeded errors), not exhortation (Franklin et al., *AI Agent Traps*, Google DeepMind 2025, via https://www.aipatternbook.com/approval-fatigue; practitioner synthesis at https://trussed.ai/resources/human-approval-fatigue-in-ai-agent-workflows). Second, code review gives the only well-measured human analogue: the Cisco/SmartBear study (2,500 reviews, 3.2M lines) found detection holds for roughly 200–400 lines in sessions under 60–90 minutes and degrades sharply past them (https://logposa.ai/blog/pr-fatigue-in-numbers) — a claim with its excerpt is far smaller than a diff, but the binding constraint is the same: *decisions per hour of fresh attention*, not items per queue. Third, knowledge bases decay without a maintenance loop woven into the work itself: unmaintained KBs accumulate stale and contradictory articles until retrieval makes answers worse, with stale context raising confident-wrong answers sharply in RAG settings (https://tianpan.co/blog/2026/05/07/stale-docs-confident-wrong-answers-rag-knowledge-base; knowledge-entropy framing, NeurIPS 2025, https://nips.cc/virtual/2025/loc/san-diego/133795).

For this pilot, translate conservatively. A blocker claim with a checkable excerpt takes 2–5 minutes to ratify honestly (read claim, open evidence, check the checkout or PR, decide). That is 12–25 per fresh hour, and Benjamin does not have a fresh hour daily for this. Budget: **at most 10 ratifications a day as the designed load, a hard queue cap of 25 pending, and expiry at 7 days** — expired proposals return to the proposing workflow as “not ratified”, which agents must treat as normal, not as rejection. Measure reviewer minutes per decision from day one (PRD already asks); if the median exceeds 5 minutes, the proposal format is wrong, not the reviewer. Keep the queue honest with three mechanisms the literature supports: (1) *seeded errors* — the harness periodically plants a claim whose excerpt does not support it; the catch rate is Benjamin’s calibration number and the system’s licence to keep asking; (2) *no bulk accept* for model guesses (repo rule, `docs/standards/proposals.md`); (3) *oldest-first with visible age* (PRD P-08’s queue age), because a stale claim ratified late is worse than one expired.

What a rule may ratify without Benjamin, initially: only claims whose truth is mechanically decidable against an authority he already trusts — a step whose “Waits on” PR has merged (claim: not blocked *on that PR*), a goal `bun run beep goals done` reports complete, duplicate proposals identical in claim, subject and citation (merge, count once). Everything interpretive — “blocked”, “stuck”, “ready”, any claim whose evidence is prose — stays human. Rule-ratified items appear in history labelled “By rule: PR 1509 merged”, are reversible by Benjamin in one click, and their error rate is sampled weekly; the first rule class that errs twice is demoted to human review. This is the pilot’s answer to “dreaming”: background agents may *propose* freely; they may *publish* only through these named, audited rules.

Keeping a curated memory alive, per the decay research, is mostly deletion and correction ergonomics: every published claim carries its effective interval and is re-asked when its subject moves (a claim about a goal is prompted for re-confirmation when that goal’s plan changes); the pulse’s “Changed since yesterday” is the maintenance surface; and a monthly five-minute “oldest published claims” list in the queue (re-confirm or withdraw) costs less than any automated staleness scorer and keeps the corpus small enough to trust. The pilot corpus is goals and PRs — hundreds of claims, not millions — so human-scale curation beats algorithmic forgetting at this size, and the design should say so.

### 4.4 Measures: are the PRD’s sound, and what to measure with one human

The PRD’s fixture measures (T-17’s four clock readings, duplicate-delivery count-once, withdrawal invisibility) are sound and should be kept verbatim — they are deterministic and falsifiable. Its field measures are not, for the pilot: the 20-task paired study (F3) is underpowered for its stated target and confounded when handoff is to oneself; the 80%-in-two-days review target invites rubber-stamping to hit the number; the p95 offline latency target measures a subsystem the pilot should not build. The lead-reconciliation measure (“can a lead trust a zero?”) is the best in the document and becomes *the* pilot measure once the denominator is goals on main (§4.1).

With one human, measure task outcome, not answer quality. The field has just learned this the hard way: VibeMemBench evaluates memory by executable coding outcomes and finds current memory systems mostly fail to beat no-memory baselines despite plausible retrieval (https://arxiv.org/abs/2609.23570; https://arxiv.org/html/2609.23570v1); MemDev-Bench reports the same rescue/regression duality (https://arxiv.org/abs/2610.27524); PULSE shows resolved current state beats cited evidence alone (cited in the review at capture/federated-agent-knowledge-architecture-review.md §7). So the pilot’s evaluation set is Benjamin’s own goals: for each of, say, 12 recent goal-steps, an agent session attempts the next step (a) with no published claims, (b) with the published claims for that goal, (c) with a deliberately stale claim planted. Score by what the repo can already judge: tests/CI outcome, PR opened, and 30-day rework or red-main on merge (`goals/agent-outcomes` definitions). Report rescued, regressed and unchanged case by case, with reviewer minutes alongside. Twelve cases prove nothing statistically and everything practically: if (b) never changes an outcome, the product is a diary; if (c) ever beats (b), the correction machinery is the product. Add three standing product numbers, all cheap: reconciliation exactness of the pulse per week (target: exact, every week); queue health (median age at decision, % expired, reviewer minutes per decision); and seeded-error catch rate (§4.3). Drop time-to-answer, offline latency and the 20% target until a second human exists to hand off to.

### 4.5 Privacy and trust in a pulse read by a lead

The pilot’s pulse is read by the only person it describes, which tempts a shrug. Resist it: the design decision being made now — what a pulse *is* — is the one that ships to teams later, and the research is unambiguous about the failure shape. SPACE (Forsgren et al., ACM Queue 2021) holds that developer productivity is multidimensional and that activity counts in particular mislead and invite gaming (https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/); Goodhart’s law does the rest once a number becomes a target. Field evidence on monitoring cuts the same way: a 2025 NBER study of digital surveillance found no average performance gain from surveillance itself, and output *fell* when monitoring was introduced or removed without explanation — clarity about what is measured and why is the active ingredient (Kala & Lyons, NBER WP 33348, https://www.nber.org/papers/w33348). Trust research adds that being controlled is corrosive even when performance ticks up.

Design consequences, cheap now and expensive later: (1) the pulse counts *work items and their states only* — never sessions, proposals per agent, acceptance rates per proposer, or any per-person rollup; in the pilot that means no per-model or per-harness table anywhere in `apps/knowledge`, however interesting it is analytically (that analysis exists already, properly, in `goals/agent-outcomes`, with unknowns counted as unknowns). (2) Coverage and denominator are always on the page (§4.2b), because the known surveillance harm is the *unexplained* number. (3) Every number drills to the claims and evidence that compose it; a count that cannot be opened should not be shown. (4) When a second person arrives, P-09’s original form returns with force — rejected and draft material invisible to the lead — and the pilot’s fixtures (two identities) should already prove it, as the pilot decision requires. A pulse Benjamin trusts about his goals is the pilot’s deliverable; a pulse a lead could use to rank people is a different product and should need its own decision, per the PRD’s own expansion table.

### 4.6 The taxonomy as words a person reads

Judged as screen words and plan-file words (capture/05 read against `docs/terms/`, `docs/glossary.md` and `docs/ui.md`):

| Taxonomy term | Verdict | Why, and the pilot word |
|---|---|---|
| `Blocked` / `Cleared` | Clear, keep with one fix | Everyone knows “blocked”. `Cleared` reads as “was blocked, now is not” — good. On screen: **Blocked** / **Not blocked** (the pulse counts blocked things; “cleared” as a state invites “cleared by whom?”) |
| `Pending` / `Accepted` / `Rejected` (proposal) | Collides and confuses | The same claim is “Accepted” while its subject is “Cleared”; three past participles on one row defeats the 40-word screen. Pilot words from the repo’s review vocabulary: **Needs you** / **Published** / **Returned** (with reason) |
| `Scope` (Personal/Team/Organization) | Clear to designers, invisible to users | Keep in the domain; on screen name the actual place (“This goal”, “All goals”). Never show “scope” |
| `Actor` | Jargon | Screen: the session or person’s name (“Muse session, Opus, on goals/forms”). `Actor` stays in code |
| `Proposal` | **Collides** | `docs/standards/proposals.md` already owns “proposal” as “the app proposes, the person decides” — compatible, but capture/05’s Proposal is a stored record, not a UI suggestion. Keep the domain name; on screen call it a **claim** (“Claim about goals/forms#7”) — “claim” is already the repo’s word in agent-record’s Claim layer |
| `Decision` | **Collides** | In this repo a Decision is a frozen one-question file (`docs/terms/decision.md`). capture/05’s Decision (a ratification) will be misread by every contributor. Domain may keep it; screens say **Published by Benjamin** / **Returned by Benjamin** |
| `Publication`, `PublicationVersion` | Library words | Screen: **Published answer**, history entries numbered (“Answer 2 of 3”). “Withdrawn” → **Taken back**, matching the import word (`docs/ui.md`: Taken back) |
| `SupportSet` / `SupportMember` / `EvidenceSpan` | Unreadable | Never on screen. **Evidence**, **the cited part**, “one excerpt that says so” (§4.2d) |
| `CommandReceipt` | **Collides** | A repo Command is a CLI entry (`docs/terms/command.md`). Screen needs only “Sent / Published / Failed — try again”; receipt lives in details for support |
| `Queued` (device) | Clear, keep | One of the three honest local states (Draft / Queued / Sent) |
| `operational-state`, `evidence-class` etc. (`Private`/`Released`) | Half-clear | `Private` is clear; `Released` is not (released to whom?). Pilot has one audience, so the pair collapses to **Draft** vs **Published**; restore `Released to <place>` when a second place exists |

The five import outcomes (Ready, Needs a decision, Cannot import, Left out, Already there — `docs/terms/outcome.md`) are the cautionary tale and the template: five short phrases a person can say aloud, each meaning exactly one thing, set once in one words table. The knowledge screens should borrow that discipline literally: **Needs you · Published · Returned · Expired · Taken back** for proposals, **Blocked · Not blocked · Not checked** for work items. Three of those states (Not checked, Expired) have no taxonomy entry today, and they are the two the pilot will show most.

## 5. The design I would build

Differences from the packet, product-first; domain sketches are illustrative and unchecked.

**(a) Subject model.** `WorkItemRef` is a closed union, not an opaque ticket ID:

```ts
// sketch, unchecked
type WorkItemRef =
  | { kind: "Goal"; goal: string }              // goals/<slug>
  | { kind: "GoalStep"; goal: string; step: number } // goals/<slug>#<n>
  | { kind: "PullRequest"; number: number }
```

The pulse denominator, reconciliation oracle and “Waits on” reading all derive from the checkout and GitHub, never from a second tracker. T-17 remains as a test fixture subject (`{ kind: "Fixture"; id: "T-17" }`) usable only in tests.

**(b) One claim, one excerpt (pilot profile of the support rule).** A proposal carries `claim` (one sentence), `state: Blocked | NotBlocked`, `effectiveFrom`, and `citation: { source: GoalPlan | PrBody | Commit | SessionExcerpt; locator; quote }`. Corroboration is an optional second citation. The AND/OR support-set machinery stays in the domain design for the destination but is not exposed, prompted for, or required in the pilot.

**(c) Review budget as a domain rule, not a UI hope.** Server-side: pending cap 25 per reviewer (pilot: Benjamin), expiry 7 days (`Expired` event or derived state — derived state preferred, one less event), oldest-first ordering, no bulk-accept endpoint for agent proposals, and a `ratifiedBy: Human | Rule` field on every decision where `Rule` names the rule (`PrMerged`, `GoalComplete`, `ExactDuplicate`). Seeded-error planting lives in the harness/test tooling, with its catch rate reported beside the queue.

**(d) Flow.**

```mermaid
flowchart TD
  A["Agent session on a goal or PR"] -->|"draft claim + one citation"| Q["Needs you (cap 25, expires 7d)"]
  R["Rule checks: PR merged? goal complete? exact duplicate?"] -->|"labelled By rule"| H["History of the item"]
  Q -->|"Benjamin: Publish / Return with reason"| H
  Q -->|"7 days"| X["Expired (returns to agent briefing)"]
  H --> P["Pulse: blocked goals, denominator = active goals on main"]
  P -->|"one click"| H
  H -->|"one click"| E["Evidence opener: excerpt as committed"]
```

**(e) Screens.** The four of §4.2, built on `ReviewRegion` (queue) and `DataTable` (pulse, history) from the kit, words in `KnowledgeWords.data.ts`, states as in §4.6. The two-date control on the history screen is the only novel component; everything else is composition.

**(f) What is *not* built.** Offline shared cache and sync labels; Markdown/JSON-LD exports (CLI JSON is the second view); PROV-O beyond Entity/Activity/Agent generation-attribution emission for interchange later; organisation scopes; dreaming/consolidation workers; semantic search. Each is a named later gate (§6), not a stub.

## 6. Build and vendor before the core, and the test-first order

**Reuse before building** (all present in this worktree): the goal/PR denominator and completion oracle — `bun run beep goals` semantics and the plan parser behind `beep docs check` (read, do not reimplement the slug/step grammar); redaction from `goals/agent-record` for any session excerpt used as a citation; outcome definitions (rework, red-main) from `goals/agent-outcomes` for §4.4’s evaluation; UI from `@inventory/ui` (`ReviewRegion`, `DataTable`, `StatusPill`, skeletons) and the words-table pattern (`docs/ui.md`); agent attribution fields from the agent-record model (harness, model, session) rather than a new identity scheme. From the packet’s own review: the epistemics ports (claim/admission/anchor contracts from beep-effect, via the owned-ports effort) belong under the evidence check when they land — model the seam, ship the pilot on a small local verifier (exact quote match against the committed source) so the core is not blocked on 36 packages.

**Test-first order** (goal 1 of §2E, then 2, then 3):

1. Clock fixture first: T-17’s four readings as failing tests against the pure projection, before any storage.
2. Subject binding: parse real `goals/*/PLAN.md` + SPEC frontmatter from this repo into the denominator; golden-test against a hand count.
3. Commands with the budget rules: duplicate-agent-claim merging, stale-base refusal, expiry, rule-ratification labelling — each test first, fixtures with two identities for the permission cases.
4. CLI/MCP round trip with a real agent session proposing about a real PR; seeded-error harness.
5. Screens last, each in four states, words counted, screenshots at 1440/768/390 per the repo’s screen standards; one real week of use as the final acceptance.

Definition of done per goal is in §2E; hosted CI is the proof throughout (local checks are out of scope by decision).

## 7. Claims

Numbered, one sentence each, with source and confidence. “Unverified” marks a claim I did not open at its source.

1. The pilot’s people are Benjamin and his coding agents, and two-person permission cases are proven on fixtures. — decision `2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md` (high)
2. `apps/knowledge` is a new app with its own Worker, phased after domain, CLI and MCP. — decision `2026-12-09-the-app-is-a-new-app-apps-knowledge.md` (high)
3. The packet covers the whole design with the T-17 pilot first. — decision `2026-12-09-the-packet-covers-the-whole-design-pilot-first.md` (high)
4. PRD capture/07 defines participants contributor, teammate/agent, reviewer and lead as distinct roles. — `explorations/federated-knowledge/capture/07-Product-Requirements.md` (high)
5. The two-clock T-17 fixture (Dec 1 Blocked, Dec 3 correction effective Dec 2, withdrawal suppresses ordinary reads) is consistent across capture/04, 05, 06 and 08. — those files as read (high)
6. In this repo a work item of record is a goal with SPEC and PLAN; plan steps are numbered rows with one-word status. — `goals/README.md` (high)
7. `bun run beep goals done <slug>` defines completion from SPEC status, Acceptance boxes, plan step statuses and open PRs. — `docs/commands.md` and `goals/README.md` (high)
8. A plan’s blocker is expressed as a “Current blocker” section and “Waits on” cells. — `goals/*/PLAN.md` as sampled (high)
9. The five import outcomes are Ready, Needs a decision, Cannot import, Left out, Already there. — `docs/terms/outcome.md`, `docs/ui.md` (high)
10. This repo’s Decision means one question in one frozen file. — `docs/terms/decision.md` (high)
11. This repo’s Command means a CLI command file. — `docs/terms/command.md` (high)
12. No cut from a real agent session may appear in this public repository. — `goals/agent-record/SPEC.md` (high)
13. Agent outcomes here are merges, PRs, check runs, 30-day rework and red-main, with unknowns counted. — `goals/agent-outcomes/SPEC.md` (high)
14. Every async view needs loading, empty, error and data states. — `docs/ui.md` (high)
15. A review screen allows at most 40 words outside the table and one filled button at 1440×900. — `docs/standards/review-screen.md` (high)
16. Agent proposals must show confidence with basis and record who proposed and who accepted. — `docs/standards/agent-decisions.md` (high)
17. Guesses get no one-click bulk accept. — `docs/standards/proposals.md` (high)
18. Below 768 px the review is a one-decision-at-a-time approval flow. — `docs/standards/phone.md` (high)
19. arXiv:2603.27116, “The Price of Meaning”, exists and was submitted 28 Mar 2026. — https://arxiv.org/abs/2603.27116 (high)
20. That paper’s theorem concerns semantically continuous kernel-threshold memories. — https://arxiv.org/abs/2603.27116 (medium)
21. VibeMemBench uses 111 coding targets from 90 repositories with executable outcomes. — https://arxiv.org/abs/2609.23570 (high)
22. In VibeMemBench, 11 of 12 solver/memory pairings failed to beat the memory-off baseline. — https://arxiv.org/html/2609.23570v1 via search result (medium)
23. MemDev-Bench reports memory can both rescue and regress coding tasks. — https://arxiv.org/abs/2610.27524 via capture/07 citation (medium)
24. SPACE argues productivity is multidimensional and warns against activity measures. — https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/ (high)
25. Approval fatigue — rubber-stamping under high-volume repetitive approvals — is a documented HITL failure mode attributed to Franklin et al. 2025. — https://www.aipatternbook.com/approval-fatigue (medium)
26. Practitioner guidance on approval fatigue recommends fewer gated items, expiry and seeded-error style checks. — https://trussed.ai/resources/human-approval-fatigue-in-ai-agent-workflows (medium, vendor source)
27. The Cisco/SmartBear review study covered 2,500 reviews and 3.2M lines, with detection holding near 200–400 lines per sub-90-minute session. — https://logposa.ai/blog/pr-fatigue-in-numbers (medium, secondary report)
28. Stale knowledge in RAG sharply raises confident wrong answers versus insufficient context. — https://tianpan.co/blog/2026/05/07/stale-docs-confident-wrong-answers-rag-knowledge-base (medium, secondary report of Google Research)
29. Enterprise KBs degrade into outdated, overlapping, contradictory content without scalable curation. — https://nips.cc/virtual/2025/loc/san-diego/133795 (medium)
30. Digital surveillance alone showed no average performance gain, and unexplained changes in surveillance reduced output (NBER WP 33348, 2025). — https://www.nber.org/papers/w33348 (high)
31. A citation belonging to the opened set does not by itself prove support (negation/attribution traps). — capture review §3, `federated-agent-knowledge-architecture-review.md` (high, as an argument; the underlying Agent Zero citation is unverified by me)
32. Ten agents quoting one log are one line of evidence, in the review’s intake table. — capture review §5 (high)
33. The design review recommends a documented PROV-O subset first with a conformance matrix for the rest. — capture review, “Decisions that change the plan” (high)
34. Effect Schema sketches in §5 are mine and unchecked. — this report (high)

## 8. Needs Benjamin

**Q1 — Where does “blocked” live relative to PLAN.md?** (Recommended) The knowledge system is the ratified layer *about* goals and PRs; plans on disk stay the oracle and the pulse reconciles to them. Alternative: the system becomes the blocker tracker and plans link to it (faster queries, two sources of truth within a year). Alternative: read-only pulse over plans with no ratified claims at all (smallest build; no correction history, which is the product’s core).

**Q2 — The daily ratification budget.** (Recommended) Cap 10 designed load, queue cap 25, 7-day expiry, seeded errors on. Alternative: no caps, measure for a month first (risks forming the rubber-stamp habit the caps exist to prevent). Alternative: rule-ratification widened to all “Waits on” prose claims (more automation; prose is exactly where interpretation hides).

**Q3 — May the pulse ever show per-agent numbers?** (Recommended) No, not in the product; agent-outcome analysis stays in `goals/agent-outcomes`. Alternative: a private “my agents” page visible only to Benjamin (useful tuning signal; becomes the scoreboard by accident when a second reader arrives).

Nothing else needs Benjamin.

### What I could not do

Read-only, no commands run against the repo beyond reading and searching, per the brief (`bun run beep goals` was understood from `docs/commands.md`, not executed). The 318 KB vault conversation was read by headings and sampled sections, not in full. Several world claims rest on secondary reports where the primary was paywalled or a vendor page (marked medium above); the VibeMemBench 11-of-12 figure comes from the paper’s HTML via search rather than a full read of the PDF. No browser or UI verification was attempted — `apps/knowledge` does not exist yet — so §4.2 is a specification against the repo’s written screen standards, not an audit. arXiv identifiers dated after my training were checked only where I leaned on them (2603.27116, 2609.23570, 2610.27524); the seed’s other 2026 identifiers (DISCERN, SodaMem, RD-Forget and others) are unverified by me and are treated in this report as the review treats them: hypotheses, not foundations.
