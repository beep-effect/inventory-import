---
type: Goal
title: "traits"
description: Traits set up in one pull request as the advisory judge of five crispen rules no law can decide, on a decision model that answers the same every call, for Claude Code and Codex.
status: done
from: explorations/traits
---

# `traits`

Graduated from [the traits exploration](../../explorations/traits/README.md) on 2026-12-03. The plan is its
[brief](../../explorations/traits/BRIEF.md); the research is its four reports, of which
[research 04](../../explorations/traits/research/04-the-five-traits.md) holds the five trait files byte for byte.

## Objective

An agent that has changed TypeScript here can ask, before it commits, whether the change breaks one of five rules of
crispen's ladder that no law can decide, and gets the same answer each time it asks. The rules are five Markdown
files Benjamin approved; the judge is `perplexity/pplx-decider-v1.2`; the answer is advice the agent reads against
the code.

## Non-goals

The brief's No-gos: a check in `bun run check` or CI, or a command of ours around Traits; a trait for a rule a law
can refuse, for rung 2, or from the reference repository's 123; a sweep of what the traits find on `main`; traits
from `effect-first-development` or `schema-first-development`; an edit to those skills' or crispen's `SKILL.md`;
`traits run` and `traits reflection`.

## Constraints

- `traits` and `@effect/ai-openrouter` are pinned exactly in the root catalog.
- The decision model is named by its version in `traits.ts`. `~typesafe/jev-latest` is not used: it answers
  differently on each call.
- The five trait files are research 04's text, unchanged. A trait is added or changed only on Benjamin's approval by
  dialog, with a decision file.
- The key is an `op://` reference read through `op run`. No `.env` is written and no key is in a file.
- A finding fails nothing.
- One session, one pull request. A law that refuses `traits.ts` or the new packages is not worked around: the
  allow-list is Benjamin's to give, and the goal stops and says so.

## Acceptance

- [x] `bun run check` passes with `traits@0.5.17` and `@effect/ai-openrouter@4.2.0` in the root catalog and one copy
      of `effect` in `node_modules`.
- [x] `traits.ts` is at the root with each Effect module imported from its own path, the model
      `perplexity/pplx-decider-v1.2`, and `excludes` for `.repos/**`, `.claude/**`, `**/dist/**` and the vendored kit.
- [x] `.agents/traits/` holds the five files, each equal to its block in research 04 (`diff` shows nothing), and a
      `.gitignore` for `traits.sqlite` and `traits.sqlite-*`.
- [x] `.agents/skills/traits/SKILL.md` exists with links in `.claude/skills` and `.codex/skills`, points at
      `node_modules/traits/skills/traits/`, and states the three differences of the brief's step 4.
- [x] The `traits` server is listed in `.mcp.json` and `.codex/config.toml`, and started as listed it answers
      `tools/list` with `derive_trait` and `check_traits` and logs no `TraitParseError`.
- [x] `docs/standards/traits.md` exists, is listed in `docs/standards/index.md`, and `docs/agents.md` has the
      skill's row; `backend`, `frontend` and `domain` in `.claude/agents/` each name the check. `bun run docs:check`
      passes.
- [x] One `check_traits` call on `packages/review/src/Draft/values/Counts.value.ts` was made in a Claude Code session
      and one in a Codex session; the pull request quotes what each returned.
- [x] The time the server takes to start, its `bun install --frozen-lockfile` included, is written down: 2.2 s to
      6.4 s ([history](history/2026-12-03-setup.md); a plan on `main` takes no new prose from a code branch).

## Decisions

All in [the exploration's `decisions/`](../../explorations/traits/decisions/), 24 files, all answered;
`bun run beep decisions list explorations/traits` prints them. The ones this goal builds on:

- [a trait holds only a rule no law can decide](../../explorations/traits/decisions/2026-12-03-judgement-rules-only.md)
- [the decision model](../../explorations/traits/decisions/2026-12-03-decision-model-is-pplx-decider.md)
- [rung 2 is not a trait](../../explorations/traits/decisions/2026-12-03-rung-two-is-not-a-trait.md)
- [rungs 1 and 5 reworded](../../explorations/traits/decisions/2026-12-03-rungs-one-and-five-reworded.md)
- [the trait file is the rule](../../explorations/traits/decisions/2026-12-03-trait-file-is-the-rule.md)
- [a trait is saved by dialog](../../explorations/traits/decisions/2026-12-03-a-trait-is-saved-by-dialog.md)
- [checked before a commit, advisory](../../explorations/traits/decisions/2026-12-03-checked-before-commit-advisory.md)
- [both agents](../../explorations/traits/decisions/2026-12-03-both-agents-get-traits.md)
- [the existing key, standing](../../explorations/traits/decisions/2026-12-03-existing-key-standing.md)
- [setup only](../../explorations/traits/decisions/2026-12-03-first-goal-is-setup-only.md)
- [one session, one pull request](../../explorations/traits/decisions/2026-12-03-goal-appetite.md)
- [the brief matches](../../explorations/traits/decisions/2026-12-03-the-brief-matches.md)
