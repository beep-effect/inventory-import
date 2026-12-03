---
type: Standard
title: Traits
description: A trait is a rule no law can decide, written in five fields and judged against changed files by a decision model; the five there are, how an agent checks them before a commit, and who may add one.
tags: [effect, schema, engineering, agents]
status: draft
---

A law refuses what it can match exactly: an import from the `effect` barrel, a `throw`, a raw `button`. It cannot tell
that a helper should have been a static on its schema, or that two booleans should have been one union. Those are
judgements, and until now they were applied only when an agent remembered the `crispen` skill. A trait states such a
rule once, and a small model whose only job is to classify reads the changed files against it.

## TR-1. A trait holds only a rule no law can decide

A rule `bun run check` can refuse exactly is a law, and is never also a trait: one home for each rule, and no model
paid to repeat the check. A trait that gains a law is deleted
([decision](../../explorations/traits/decisions/2026-12-03-judgement-rules-only.md)).

## TR-2. The trait's file is the rule

Each trait is one file, `.agents/traits/<name>.md`. Its frontmatter is the rule, and nothing else restates it:

| Field | What it holds |
| --- | --- |
| `name` | kebab-case; the file's stem |
| `subject` | the kind of thing to find and assess |
| `requirement` | what must be true of it: the one criterion |
| `applicability` | scope and exceptions |
| `purpose` | why it matters; adds no obligation |
| body | an example of a breach and of the rule kept; never a hidden requirement |

`subject` and `purpose` are quoted: a colon in an unquoted value stops the file from parsing, and the server then
refuses every read until it is repaired. The `crispen` skill stays the method (how to climb the ladder when
refactoring) and is not edited; the trait is the rule as it is checked
([decision](../../explorations/traits/decisions/2026-12-03-trait-file-is-the-rule.md)).

## TR-3. The traits there are

| Trait | Judges | Crispen rung |
| --- | --- | --- |
| [`schema-carries-the-invariant`](../../.agents/traits/schema-carries-the-invariant.md) | a rule about a decoded value's own fields that code tests again after decoding | 1 |
| [`absence-is-an-option-in-the-schema`](../../.agents/traits/absence-is-an-option-in-the-schema.md) | a missing, null or undefined field that code tests, where the schema should decode it to an `Option` | 3 |
| [`defaults-live-in-the-schema`](../../.agents/traits/defaults-live-in-the-schema.md) | a constant default applied in code and not on the schema field | 4 |
| [`behaviour-sits-on-its-schema`](../../.agents/traits/behaviour-sits-on-its-schema.md) | a pure function of one schema value that is a free function and not a static, in whichever file | 5 |
| [`one-union-per-question`](../../.agents/traits/one-union-per-question.md) | state branched on as two booleans, a joined tag or a chain of comparisons, where one tagged union answers | 7 |

Rung 2 (reuse the schema `effect/Schema` ships) is not a trait: a classifier matches what the trait shows it and does
not know what ships. `bun run beep schema-idioms lookup <wire-type>` answers that
([decision](../../explorations/traits/decisions/2026-12-03-rung-two-is-not-a-trait.md)). Rungs 6 and 8 are laws.

## TR-4. Checked before a commit, and a finding is advice

An agent that changed TypeScript calls `check_traits` on the files it changed before it commits, reads each finding
against the code, fixes the ones it confirms in its own files, and says in its hand-back what was found, what it
fixed and what it left. A chunk's `startLine` is where its 200 lines begin, not where the breach is. A finding fails
nothing: not `bun run check`, not CI. A rejected finding gets a sentence in the hand-back, never a
`traits-ignore-file` comment. A check that did not run is said as "traits not checked", never as a pass
([decision](../../explorations/traits/decisions/2026-12-03-checked-before-commit-advisory.md)).

## TR-5. A trait is added or changed only on Benjamin's approval

An agent that hears a reusable preference drafts the five fields and asks him with the ask tool. On yes it writes the
trait's file, a decision file that names it in `explorations/traits/decisions/`, and its row in TR-3.
`derive_trait` may be called with `approved` unset to test a draft for overlap with the stored traits; it is never
called with `approved: true`. A sub-agent or a headless run hands the draft up under **Needs Benjamin**
([decision](../../explorations/traits/decisions/2026-12-03-a-trait-is-saved-by-dialog.md)). A new trait is held to the
bar the first five met before it is trusted: of the files known to break it, three in four found; at most one finding
in four wrong; two runs alike ([decision](../../explorations/traits/decisions/2026-12-03-pass-bar.md)).

## The check

`check_traits`, a tool of the `traits` MCP server ([Traits](https://traits.sh) 0.5.17, the version the root catalog
pins). There is no command: a check runs when an agent calls the tool.

- **Where it is set up.** `.mcp.json` for Claude Code and `.codex/config.toml` for Codex start
  `node_modules/.bin/traits` from the repository's root, on the node the repository pins. The skill is
  `.agents/skills/traits`, linked for both.
- **Its configuration** is the root `traits.ts`: the decision model, and the files never read (`.repos`, `.claude`,
  scratch folders, built files and the vendored kit; git-ignored files are left out by Traits itself).
- **The model** is `perplexity/pplx-decider-v1.2`, named by its version, because it gives the same answer on every
  call. The setup guide's default, `~typesafe/jev-latest`, does not: one identical request ten times gave a violation
  probability from 0.49 to 0.70. Never return to it because a guide or an update suggests it
  ([decision](../../explorations/traits/decisions/2026-12-03-decision-model-is-pplx-decider.md)).
- **The key** is a 1Password reference in the server's entry, turned into the key by `op run` for that process only.
  Nothing is written to a file ([decision](../../explorations/traits/decisions/2026-12-03-existing-key-standing.md)).
- **What starting costs.** The server runs `bun install --frozen-lockfile` in the checkout before it starts; with
  nothing to install it answered in two to six seconds (goals/traits, PLAN.md).
- **Its database**, `.agents/traits/traits.sqlite`, is git-ignored.

## What it cannot see

- A file is shown to the model 200 lines at a time. A rule stated in one piece and broken in the next is judged
  piece by piece.
- It judges what the file shows. Whether a schema exists elsewhere, or what another file imports, it does not know.
- On the 24 files it was tried on, 30 of 32 findings were true, one wrong and one arguable; one of the ten files
  known to break a trait was not found. Those are two sub-agents' readings of a small sample
  ([research 04](../../explorations/traits/research/04-the-five-traits.md)).
