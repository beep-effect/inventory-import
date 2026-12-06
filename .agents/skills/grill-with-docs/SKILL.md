---
name: grill-with-docs
description: Stress-test inventory-import plans and settle open decisions using the repository's decision logs, standards and code. Use when several decisions depend on one another or an exploration needs Benjamin's direction.
---

# Grill with docs

Read "Decisions by dialog" in `CLAUDE.md` and use `grilling` to ask Benjamin through the harness's own ask tool. Ask the decisions whose prerequisites are settled, most consequential first, with a recommended answer and its consequences: in every question the recommended option comes first, its label ending "(Recommended)" (on Junie, first without the suffix, as its tool asks), and no other is marked (in Claude Code `bun run beep hook ask` refuses a question without it). Sub-agents and headless runs hand their questions and options up under **Needs Benjamin**. The orchestrator asks him with its own tool.

## Read before asking

- For product behavior, read the root `DECISIONS.md` and `decisions/`, and the import rules in `CLAUDE.md`. For an exploration, read `explorations/<packet>/DECISIONS.md` and its `decisions/` folder, its brief and the relevant research. A packet's decisions are its frozen `DECISIONS.md` (to 2026-11-29) and the files of its `decisions/` folder (since). The ideal-architecture packet's decisions are the binding architecture log. Each other packet's decisions bind its own goals.
- For goal work, read `goals/<goal>/SPEC.md` for scope, acceptance checks and decision links, and `goals/<goal>/PLAN.md` for steps, status and blockers. Follow `from:` and the decision links to find the owning log.
- Read `docs/architecture.md` for the package layout and import boundaries, the relevant rule in `docs/standards/` for how work should be built, and `docs/laws.md` for what the checks enforce.

Trace a claim about the app through the code, package exports and tests before turning it into a question. If the code differs from a recorded decision, name both and check whether the docs allow a transition. Bring Benjamin a decision only if the records and code leave a choice that changes the plan.

## Challenge the plan

Check the proposal's terms against the docs and a concrete case. If it says "duplicate", find the key and ask which records are the same under the proposed rule. A data question covers one rule for one kind of record, with the affected row count and an example. If the proposal says "shared", trace who owns the rule and who needs it. For example, check that a rule used by both preview and confirm can live in the catalog domain without browser code reaching into a host adapter.

Do the work that settled answers already allow. Hold work that depends on an open answer. Recompute which questions can be asked after each round.

## Record each answer

- Write each answer as its own file, `<date>-<slug>.md`, never a line added to a `DECISIONS.md` (those are frozen, and `bun run check` refuses an edit).
- Give each new decision the five fields of who chose, beside `type`, `title`, `date` and `state`: `chose` (`benjamin`, or `orchestrator` when he delegated the choice), `asked` (`dialog`, `chat` or `delegated`), `options` (the labels you offered, as a list, word for word), `recommended` (the label you marked "(Recommended)") and `answer` (the label he chose, or his own words when he answered outside the options). Omit the dialog’s ` (Recommended)` suffix from every stored label. For a question with several answers, offer the sets as labels (for example, “All four” and “The first three”) and write one label each in `recommended` and `answer`. A decision that `main` holds as answered or superseded cannot gain any of these fields. One that `main` holds as open may gain them when answered; any supplied fields must be valid. A question still open carries `options` and `recommended` only. [ADR-FORMAT.md](ADR-FORMAT.md) has an example of each; `bun run check` refuses a new decision without them, and `bun run beep decisions list --against <packet>` prints the decisions taken against the recommendation: read it before you recommend again.
- Write product decisions in the root `decisions/` in Benjamin's voice ("I chose; the agent recommended the same" or "I chose against the recommendation").
- Write architecture decisions in the owning exploration's `decisions/`. Use the ideal-architecture packet for repository-wide decisions. Follow the packet's format for the question, answer, rationale, rejected options and how to reverse the decision.
- Record Benjamin's confirmation in his words in a new answered decision with `chose: benjamin`. Under `confirms:`, list each earlier whole decision once by its quoted path without `.md`. Leave the earlier files intact. Check outstanding choices with `bun run beep decisions list --unconfirmed`.
- Never edit a decision `main` holds as answered (`bun run beep docs check` refuses it; only a link's target may be repaired, and `governs:` follows the code). A change of mind is a new answered file (an open decision supersedes nothing) whose `supersedes:` lists the decisions it replaces, each by its path without `.md` and `#<part>` for one part of one; then `bun run beep decisions supersede <new file>` marks each old one with `superseded_by:`, and `state: superseded` when the whole is replaced.
- Update any affected rule in `docs/standards/` and its enforcement description in `docs/laws.md` when the ruling changes them. Update `docs/architecture.md` when the documented layout or boundaries change.
- If an answer changes a goal's scope or proof, update its `SPEC.md` and link to the decision. Keep its `PLAN.md` current as steps or blockers change.

## Escalation from `/explore`

Use this skill when an exploration needs Benjamin to settle an open question, choose a direction, review the brief or decide whether the work is ready for a goal. After every settled round, record answers in the packet's decision log, refresh its open questions and update `next` in its `README.md`. Sync `openQuestions` if the packet has a manifest that tracks it.

Keep advancing the packet after each round until it graduates, parks or is dropped. Follow `explorations/README.md` for graduation, including logging Benjamin's confirmation that the brief matches. If the packet graduates, link the new goal's `SPEC.md` back to its decisions. Give the hand-back once the packet reaches its outcome.
