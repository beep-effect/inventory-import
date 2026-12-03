---
type: Brief
title: Brief
description: Setting up Traits in one pull request as the advisory judge of five crispen rules no law can decide, on a decision model that answers the same every call, for Claude Code and Codex.
---

# Brief

## Problem

Three skills carry Benjamin's Effect and schema taste: `effect-first-development`, `schema-first-development` and
`crispen`. The exact half of them is law: `bun run check` refuses it. The judgement half is not checked by anything.
Whether a helper should have been a static on its schema, a default should have been on the field, or two booleans
should have been one union is applied only when an agent remembers the skill, and crispen has no law behind it at
all.

Traits ([research 01](research/01-traits-survey.md)) states such a rule in five fields and has a small decision
model classify changed files against it. On 24 files from this repository's history, with five approved traits and
`perplexity/pplx-decider-v1.2`, it gave 32 findings of which 30 were true, the same on a second run, in under two
seconds and for about a cent ([research 03](research/03-why-the-trial-missed.md),
[research 04](research/04-the-five-traits.md)). Several of those findings are in files as they stand on `main`.

## Appetite

One session and one pull request (`decisions/2026-12-03-goal-appetite.md`). If the setup does not fit as sketched,
the goal stops and reports what blocked it.

## Sketch

One goal, `traits`, one pull request.

1. **The package.** `traits` 0.5.17 and `@effect/ai-openrouter` 4.2.0 pinned exactly in the root catalog as dev
   dependencies. In the trial this added 23 packages and kept one copy of `effect`.
2. **`traits.ts`** at the repository root, each Effect module imported whole from its own path
   (`docs/standards/effect-imports.md`; the setup guide's own file imports the `effect` barrel). The decision model
   is `perplexity/pplx-decider-v1.2`, by version (`decisions/2026-12-03-decision-model-is-pplx-decider.md`). The
   language model is the guide's default; it is used only by `derive_trait`. `excludes` names `.repos/**`,
   `.claude/**`, `**/dist/**`, the vendored kit and generated files.
3. **The five traits**, copied byte for byte from [research 04](research/04-the-five-traits.md) to
   `.agents/traits/`, with a `.gitignore` there for `traits.sqlite` and its sidecars.
4. **The skill.** `.agents/skills/traits/SKILL.md`, linked into `.claude/skills` and `.codex/skills`, written as
   fallow's is: a short file that points at the package's own skill in `node_modules/traits/skills/traits/` and
   states where this repository differs:
   - check the TypeScript files you changed before a commit; a finding is advisory
     (`decisions/2026-12-03-checked-before-commit-advisory.md`);
   - never save a trait with `derive_trait`: draft it, ask Benjamin with the ask tool, write the file and its
     decision file; a sub-agent hands the draft up (`decisions/2026-12-03-a-trait-is-saved-by-dialog.md`);
   - no `traits-ignore-file` comment for a finding you reject.
5. **The server**, one entry in `.mcp.json` and one in `.codex/config.toml`, started from the worktree's root as
   fallow's is, with `OPENROUTER_API_KEY` set to `op://BEEP_SECRETS/BEEP_SECRETS/AI_OPENROUTER_API_KEY` and the
   command run under `op run` (`decisions/2026-12-03-existing-key-standing.md`). No `.env` is written.
6. **The standard.** `docs/standards/traits.md`: what a trait is for (a rule no law can decide), the five with the
   crispen rung each judges, the check (`check_traits`), who may add one, and that a finding is advisory
   (`decisions/2026-12-03-trait-file-is-the-rule.md`). A row in `docs/standards/index.md` and in the skills table of
   `docs/agents.md`; a line in the `backend`, `frontend` and `domain` agent files (`.claude/agents/`), the sub-agents that write code here.
7. **The proof.** One `check_traits` call seen in a Claude Code session and one in a Codex session, each on
   `packages/review/src/Draft/values/Counts.value.ts`, where the trial's models flagged `notImported` as a free
   function beside its schema. The pull request says what each returned.

## Rabbit holes

- **The launcher installs.** `traits` runs the package manager before it starts the server, here
  `bun install --frozen-lockfile` in the checkout it starts in. It cannot change the lockfile, and it needs `bun` on
  the server's `PATH`. If that is too slow or fails at session start, the goal reports it; starting `dist/main.js`
  directly is a decision, not a workaround to take.
- **Which node.** The trial ran on node 22 through the mise shims. An agent's own `node` here can be 26. Start the
  server with the shims on `PATH`.
- **The laws and `traits.ts`.** A root `.ts` file that a tool imports is new here beside `vite.config.ts`-style
  configs. If `scripts:check`, `effect-imports` or fallow's unused-dependency report refuses it or the two packages,
  the fix is the law's own allow-list for a config file, and that is Benjamin's to give.
- **YAML.** A `subject` or `purpose` with a colon must be quoted, or the server blocks reads until it is repaired.
- **Chunks.** Traits shows the model 200 lines at a time. A rule stated in one piece and broken in the next is
  judged piece by piece. Not ours to change.
- **The other model.** `~typesafe/jev-latest`, the guide's default, answers differently on each call. Do not return
  to it because a guide or an update suggests it.

## No-gos

- No check in `bun run check` or CI, and no command of ours around Traits.
- No trait for a rule a law can refuse exactly (`decisions/2026-12-03-judgement-rules-only.md`), and none for rung 2
  (`decisions/2026-12-03-rung-two-is-not-a-trait.md`).
- No trait from the reference repository's 123.
- No sweep of what the traits find on `main`, and no traits from the other two skills, in this goal.
- No edit to the crispen, effect-first or schema-first `SKILL.md` files.
- No `traits run` or `traits reflection` setup.

## Map

| Part | Goal | Standing |
| --- | --- | --- |
| Catalog entries for `traits` and `@effect/ai-openrouter` | `traits`, first slice | root `package.json` catalog; NET-NEW entries |
| `traits.ts` | `traits` | NET-NEW; the trial's file, rewritten to the import law |
| `.agents/traits/` (five files, `.gitignore`) | `traits` | NET-NEW; text in research 04 |
| `.agents/skills/traits/` and its two links | `traits` | NET-NEW; the shape of `.agents/skills/fallow/` |
| Server entries | `traits` | `.mcp.json`, `.codex/config.toml`; the fallow entries are the model |
| `docs/standards/traits.md` and its rows | `traits` | NET-NEW file; `docs/standards/index.md`, `docs/agents.md`, `.claude/agents/{backend,frontend,domain}.md` exist |
| The proof in two agents | `traits` | NET-NEW |
| A sweep of the places the five traits find on `main` | later, when the setup has been used on real changes | its own goal |
| Traits from `effect-first-development` and `schema-first-development` | later, when the setup has been used on real changes | its own goal; each trait approved by dialog and held to the pass bar |
| A dedicated key with its own limit | later, when Traits' spend is worth telling apart | Benjamin's to create |

The first vertical slice is the whole goal: the package, the config, the five traits and one agent's server, ending
in one real finding read in a session.

## Deferred

- Whether the launcher's install at every session start is acceptable: decided when the goal has measured it.
- A larger corpus and Benjamin's own reading of a sample of findings: when the next traits are tried.
- `derive_trait` as an overlap test: untried; the skill allows it, and the goal does not depend on it.
