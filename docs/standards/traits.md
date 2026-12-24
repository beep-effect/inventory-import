---
type: Standard
title: Traits
description: A trait is a rule no law can decide, written in five fields and judged against changed files by a decision model; with the current rules, the review before commit and the approval to add one.
tags: [effect, schema, engineering, agents]
status: draft
reach: offered to beep-effect
---

A law refuses what it can match exactly: an import from the `effect` barrel, a `throw`, a raw `button`. Schema ownership can be checked when a factory and its owner resolve to known symbols. It still takes judgement to decide
whether a configuration is a canonical preset, or whether two booleans should have been one union. Those are
judgements, and until now they were applied only when an agent remembered the `crispen` skill. A trait states such a
rule once, and a small model whose only job is to classify reads the changed files against it.

## TR-1. A trait holds only a rule no law can decide

A rule `bun run check` can refuse exactly is a law, and is never also a trait: one home for each rule, and no model
paid to repeat the check. A trait that gains a law is deleted
([decision](../../explorations/traits/decisions/2026-12-03-judgement-rules-only.md)).

Judged: Benjamin, as he approves each trait (TR-5)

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

Judged: Benjamin, as he approves each trait (TR-5)

## TR-3. The traits there are

| Trait | Judges | Crispen rung |
| --- | --- | --- |
| [`schema-carries-the-invariant`](../../.agents/traits/schema-carries-the-invariant.md) | a rule about a decoded value's own fields that code tests again after decoding | 1 |
| [`absence-is-an-option-in-the-schema`](../../.agents/traits/absence-is-an-option-in-the-schema.md) | a missing, null or undefined field that code tests, where the schema should decode it to an `Option` | 3 |
| [`defaults-live-in-the-schema`](../../.agents/traits/defaults-live-in-the-schema.md) | a constant default applied in code and not on the schema field | 4 |
| [`behaviour-sits-on-its-schema`](../../.agents/traits/behaviour-sits-on-its-schema.md) | a pure function of one schema value that is a free function and not a static, in whichever file | 5 |
| [`schema-owns-its-views-and-presets`](../../.agents/traits/schema-owns-its-views-and-presets.md) | ownership of a named representation or canonical complete value | 4, 5 |
| [`one-union-per-question`](../../.agents/traits/one-union-per-question.md) | state branched on as two booleans, a joined tag or a chain of comparisons, where one tagged union answers | 7 |
| [`ci-claims-match-evidence`](../../.agents/traits/ci-claims-match-evidence.md) | whether a publication or CI triage claim follows from evidence for that head and base | — |
| [`literals-are-pascal-case`](../../.agents/traits/literals-are-pascal-case.md) | a literal or tag member that is not PascalCase, where a law cannot decide: a plain TypeScript string union, and whether a member kept as written is really a third party's | — |
| [`match-with-the-owning-union`](../../.agents/traits/match-with-the-owning-union.md) | whether dispatch on an existing tagged union uses its own matcher when available | — |
| [`collect-with-a-filter`](../../.agents/traits/collect-with-a-filter.md) | Collecting accepted values from a pure reader. | — |
| [`derive-traversal-results`](../../.agents/traits/derive-traversal-results.md) | Building a result from an empty seed in one traversal, including sequential effects. | — |
| [`preserve-dictionary-read-order`](../../.agents/traits/preserve-dictionary-read-order.md) | Whether a direct Record operation preserves observable reads during a copy, update or traversal. | — |
| [`match-on-the-extracted-value`](../../.agents/traits/match-on-the-extracted-value.md) | Ordered cases that parse or normalize an open input. | — |
| [`select-paths-with-path-filter`](../../.agents/traits/select-paths-with-path-filter.md) | Selecting files by a combination of include and exclude patterns. | — |
| [`temporal-values-stay-canonical`](../../.agents/traits/temporal-values-stay-canonical.md) | whether interpreted time values stay canonical through application logic until their consumer requires encoding | — |
| [`match-async-results`](../../.agents/traits/match-async-results.md) | a chain of guards or `if` statements over two or more states of one `AsyncResult`, where `AsyncResult.match` names them all | — |
| [`let-typed-failures-carry-exit-codes`](../../.agents/traits/let-typed-failures-carry-exit-codes.md) | whether a custom exit-code mapping needs the whole Effect exit | — |
| [`decode-the-active-form-submission`](../../.agents/traits/decode-the-active-form-submission.md) | whether a managed form or an active native step owns the action’s complete payload | — |
| [`compose-effect-reactivity-primitives`](../../.agents/traits/compose-effect-reactivity-primitives.md) | whether installed Effect primitives preserve the timing, cancellation and rollback behavior of custom atom coordination | — |
| [`compose-installed-ui-primitives`](../../.agents/traits/compose-installed-ui-primitives.md) | whether a feature reimplements an installed UI control or display component | — |

Rung 2 (reuse the schema `effect/Schema` ships) is not a trait: a classifier matches what the trait shows it and does
not know what ships. `bun run beep schema-idioms lookup <wire-type>` answers that
([decision](../../explorations/traits/decisions/2026-12-03-rung-two-is-not-a-trait.md)). Rungs 6 and 8 are laws.

Judged: the reviewer (`.claude/agents/reviewer.md`)

## TR-4. Checked before a commit, and a finding is advice

An agent that changed TypeScript calls `check_traits` on the files it changed before it commits, reads each finding
against the code, fixes the ones it confirms in its own files, and says in its hand-back what was found, what it
fixed and what it left. A chunk's `startLine` is where its 200 lines begin, not where the breach is. A finding fails
nothing: not `bun run check`, not CI. A rejected finding gets a sentence in the hand-back, never a
`traits-ignore-file` comment. A check that did not run is said as "traits not checked", never as a pass
([decision](../../explorations/traits/decisions/2026-12-03-checked-before-commit-advisory.md)).

Judged: the reviewer (`.claude/agents/reviewer.md`), from the agent's hand-back

## TR-5. A trait is added or changed only on Benjamin's approval

An agent that hears a reusable preference drafts the five fields and asks him with the ask tool. On yes it writes the
trait's file, a decision file that names it in `explorations/traits/decisions/`, and its row in TR-3.
`derive_trait` may be called with `approved` unset to test a draft for overlap with the stored traits; it is never
called with `approved: true`. A sub-agent or a headless run hands the draft up under **Needs Benjamin**
([decision](../../explorations/traits/decisions/2026-12-03-a-trait-is-saved-by-dialog.md)). A new trait is held to the
bar the first five met before it is trusted: of the files known to break it, at least three in four flagged; at most one
violation finding in four wrong on a hand check; a second run agreeing on at least nine chunks in ten; inconclusives
counted apart ([decision](../../explorations/traits/decisions/2026-12-03-pass-bar.md)).

Judged: Benjamin, who approves each trait by dialog

## The check

`check_traits`, a tool of the `traits` MCP server ([Traits](https://traits.sh) 0.5.17, the version the root catalog
pins). There is no command: a check runs when an agent calls the tool.

- **Where it is set up.** `.mcp.json` for Claude Code and `.codex/config.toml` for Codex start
  the package's server file, `node_modules/traits/dist/main.js`, from the repository's root, on the node the repository pins. The skill is
  `.agents/skills/traits`, linked for both.
- **Its configuration** is the root `traits.ts`: the decision model, the language model, and `excludes`, the files
  a check should never read (`.repos`, `.claude`, scratch folders, built files, generated files and the vendored
  kit).
- **`excludes` is not applied yet.** Traits 0.5.17 hands the list to Effect's `FileSystem.glob` as an `exclude`
  option, and Effect 4.2.2's glob has no such option, so the list is dropped without a word. Only git-ignored files
  are left out, by Traits itself. A copy of a file known to break a trait, put in the kit's `hooks` folder, was
  judged and found ([setup notes](../../goals/traits/history/2026-12-03-setup.md)). So an `include` never covers
  the vendored kit (`packages/foundation/ui-system/ui/src/components` and `hooks`, and each package with a
  `vendor.json`), a `generated` folder or `.claude/`: name the files you changed, never a folder above them
  ([decision](../../explorations/traits/decisions/2026-12-03-excludes-not-applied-said-and-shipped.md)).
- **The language model** is `openai/gpt-6.1-sol` at low reasoning effort, the setup guide's default, on the same
  key. Only `derive_trait` calls it, the overlap test of TR-5 included; `check_traits` never does.
- **The model** is `perplexity/pplx-decider-v1.2`, named by its version, because it gives the same answer on every
  call. The setup guide's default, `~typesafe/jev-latest`, does not: one identical request ten times gave a violation
  probability from 0.49 to 0.70. Never return to it because a guide or an update suggests it
  ([decision](../../explorations/traits/decisions/2026-12-03-decision-model-is-pplx-decider.md)).
- **The key** is a 1Password reference in the server's entry, turned into the key by `op run` for that process only.
  Nothing is written to a file ([decision](../../explorations/traits/decisions/2026-12-03-existing-key-standing.md)).
- **What starting costs.** It answered `tools/list` in 1.3 s on each of three starts. The entries start the server
  file, not the package's launcher `node_modules/.bin/traits`: the launcher runs `bun install --frozen-lockfile` in
  the checkout before every start (2.2 s to 6.4 s), the root's `prepare` included and the key in that process
  ([decision](../../explorations/traits/decisions/2026-12-03-server-starts-without-the-launcher.md),
  [setup notes](../../goals/traits/history/2026-12-03-setup.md)). An upgrade of `traits` re-checks that path. A new
  worktree needs `bun install` once before the server can start in it.
- **How long a start may take.** Two minutes: `MCP_TIMEOUT` in `.claude/settings.json`, which covers every server
  Claude Code starts here, and `startup_timeout_sec` on the entry in `.codex/config.toml`. Before it answers, the
  server opens its database and waits for the disk to confirm several writes, and each wait can take seconds while
  the machine is busy. On such a day a new worktree took 23.8 s, and one start was ready 2 s after Claude Code had
  stopped waiting at its default of 30 s. Claude Code does not try that server again, so the session runs without
  `check_traits` and T3 Code lists the server under "Needs attention". Neither client holds back its first answer for
  a server that is still starting. T3 Code drops the row once a later session on the same account reports the server
  connected.
- **Its database**, `.agents/traits/traits.sqlite`, is git-ignored.

## What it cannot see

- A file is shown to the model 200 lines at a time. A rule stated in one piece and broken in the next is judged
  piece by piece.
- It judges what the file shows. Whether a schema exists elsewhere, or what another file imports, it does not know.
- On the 24 files it was tried on, 30 of 32 findings were true, one wrong and one arguable; one of the ten files
  known to break a trait was not found. One sub-agent judged every finding and nobody checked its
  verdicts; the file not found is one whose label two sub-agents did not agree on. It is a small sample
  ([research 03](../../explorations/traits/research/03-why-the-trial-missed.md),
  [research 04](../../explorations/traits/research/04-the-five-traits.md)).
