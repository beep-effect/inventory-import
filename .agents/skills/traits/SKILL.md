---
name: traits
description: >-
  Check changed TypeScript against the rules in .agents/traits/ (crispen's judgement rules, which no law can decide)
  with the traits MCP server's check_traits, before a commit. Use after generating or editing TypeScript files and
  before committing them, and when Benjamin corrects an approach or states a reusable coding preference that could
  become a trait.
---

# Traits

This is a pointer skill. The complete, version-matched skill ships inside the installed package:

- `node_modules/traits/skills/traits/SKILL.md` (start here: the tools' contracts, how to read a report)

Read it before calling `check_traits`. The server is `traits` in `.mcp.json` and `.codex/config.toml`; its
configuration is the root `traits.ts`; the rules are the files of `.agents/traits/`, listed in
`docs/standards/traits.md`.

## This repository

These rules win over the upstream skill (`explorations/traits/decisions/`):

- **Check before a commit; a finding is advice.** After editing TypeScript, call `check_traits` with the files you
  changed (`include`, paths from the repository's root) and no `traitNames`. Read each finding against the code: a
  chunk's `startLine` is where its 200 lines begin, not where the breach is. Fix the findings you confirm in your own
  files. Say in your hand-back what was found, what you fixed and what you left, with the reason. A finding never
  fails `bun run check` or CI (`2026-12-03-checked-before-commit-advisory.md`).
- **Never save a trait with `derive_trait`.** A trait is added or changed only on Benjamin's approval. Draft its five
  fields, ask him with the ask tool, and on yes write `.agents/traits/<name>.md` and a decision file that names it in
  `explorations/traits/decisions/`, then add its row to `docs/standards/traits.md`. `derive_trait` may be called with
  `approved` unset to test a draft for overlap with the stored traits; never pass `approved: true`. A sub-agent or a
  headless run hands the draft up under **Needs Benjamin** (`2026-12-03-a-trait-is-saved-by-dialog.md`).
- **No `traits-ignore-file` comment** for a finding you reject: say so in the hand-back instead.
- **A trait holds only a rule no law can decide.** A rule `bun run check` can refuse exactly is a law, never also a
  trait (`2026-12-03-judgement-rules-only.md`).
- **In a trait file, quote `subject` and `purpose`.** A colon in an unquoted value stops the file from parsing, and
  the server then refuses every read until it is repaired.
- **Name files, never a folder.** Traits 0.5.17 does not apply the `excludes` of `traits.ts` (Effect 4.2.0's glob
  drops the option), so an `include` that covers the vendored kit, a `generated` folder or `.claude/` gets them
  judged. Pass the paths of the files you changed.
- **A failed check is not a clean one.** If the server did not start (no `node_modules` in a new worktree before
  `bun install`, no 1Password session, no network), say "traits not checked" in the hand-back; never write that the
  files passed.

## Publication and CI triage

Apply [ci-claims-match-evidence](../../traits/ci-claims-match-evidence.md) when writing the PR body or handoff.
Use the head, base and tree from the [publication receipt](../../../docs/publication.md). For a red hosted job,
name the run and its tested base. State which task ran locally, which task came from cache, and which proof came
from the provider. A branch-only run cannot settle a failure on the proposed merge.
