---
type: Research
title: "Traits for inventory-import: what it is and where it meets this repository"
description: "Traits 0.5.17 read from its source at 76bb715: the trait file, the two MCP tools, how a check is assessed and what it costs to set up, held against this repository's laws, standards and the effect-first, schema-first and crispen skills."
from: explorations/traits
---

# Traits for inventory-import

Read from `~/YeeBois/references/effect/traits` at `76bb715` (the package `traits` 0.5.17, published 2026-11-24;
Apache-2.0). Nothing was installed or run: every statement below is from reading the source, the setup guide and
this repository's files. "Not verified" marks what a trial would have to show.

## What Traits is

A trait is one Markdown file, `.agents/traits/<name>.md`, whose frontmatter is the rule (`Trait.ts`):

| Field | What it holds |
| --- | --- |
| `name` | kebab-case, at most 80 characters, the file's stem and the trait's only identity |
| `subject` | the kind of thing to find and assess |
| `requirement` | what must be true of it: the one authoritative criterion |
| `applicability` (optional) | scope and exceptions |
| `purpose` | why it matters; adds no obligation |
| body (optional) | examples, diffs, references; never a hidden requirement |

The package is an MCP server (`traits`, which is `traits mcp`) with two tools:

- **`derive_trait`** takes a complete proposed trait. A decision model checks whether it is one rule or several, and
  whether stored traits already cover it or conflict with it; a language model rewrites on a split or a conflict. It
  writes nothing until the person approves that exact proposal (a native MCP form, or `approved: true` after an
  interactive question).
- **`check_traits`** takes paths or globs and optional trait names. Each file is read whole from disk (not a diff),
  cut into chunks, and each chunk is put to the decision model with up to 16 traits a request (24,000 bytes a
  request). Each trait gets one of `compliant`, `violation`, `not-applicable` or `inconclusive`, with probabilities.
  Only chunks with a violation or an inconclusive come back, grouped by file. A chunk's start line is not the
  violation's line.

The bundled skill (`skills/traits/SKILL.md`) tells the agent when to call each: propose a trait when the person
corrects an approach or states a reusable preference, and check the changed TypeScript files after editing and
before a commit. A file opts out of one trait with a leading `// traits-ignore-file <name>: <reason>`.

Two more commands exist, `traits run` and `traits reflection`: they record a child process's OpenTelemetry traces
and logs into `.agents/traits/traits.sqlite` and query them. The changelog says the reflection server is no longer
configured or recommended by setup.

## What it is not

- **Not a gate.** There is no `traits check` command: a check happens only when an agent calls the MCP tool. A check
  in `bun run check` or in CI would be a command of ours written against the package's exports (`./*` exposes
  `TraitEvaluation`, `TraitStore` and the rest; `./mcp`, `./TraitIndex` and others are closed). NET-NEW, and every
  run would cost model calls.
- **Not deterministic.** The same file can be assessed differently twice. The skill itself says probabilities are
  not calibrated and an empty report is not compliance.
- **Not a replacement for a law.** Everything `bun run check` refuses today is refused exactly, for nothing, in
  seconds.

## What setup asks for

| Need | Here | Standing |
| --- | --- | --- |
| `traits`, `effect` and `@effect/platform-node` resolvable from the root | effect and platform-node are 4.2.0 in the root catalog; traits peers on `^4.1.2` | fits; `traits` is one new catalog entry |
| traits' own dependencies | `@effect/sql-libsql`, `drizzle-orm`, `drizzle-kit`, `yaml` | new to this repository; not verified under bun's hoisted linker |
| `effect/ai` `DecisionModel` and `LanguageModel` | both ship in the installed effect 4.2.0 | fits |
| a decision model | OpenRouter's Decisions API (`~typesafe/jev-latest` is the guide's default) through `@effect/ai-openrouter` (4.2.0 is published), or `@effect/ai-typesafe` | Benjamin's 1Password item `BEEP_SECRETS` already holds `AI_OPENROUTER_API_KEY` and `TYPESAFE_AI_API_KEY` (field names read, no values); each check is billed to the key |
| a language model with structured output | the same OpenRouter key, or another Effect provider | used only when a trait is derived, never on a check |
| `traits.ts` at the worktree root | absent | a root config file; `excludes` would name `.repos/**`, the vendored kit and generated files |
| the key | `OPENROUTER_API_KEY` in the MCP process's environment, or a git-ignored `.env` (the worktree's, then the main clone's) | `.env` is ignored here; the house route is `op run` with an `op://` reference |
| the skill | `.agents/skills/traits`, linked into `.claude/skills` and `.codex/skills` as every skill is | fits `docs/agents.md` |
| the MCP server | one entry in `.mcp.json` and `.codex/config.toml`, started from the worktree root as fallow's is | fits |
| the store | `.agents/traits/*.md` committed, `traits.sqlite*` ignored | one file a trait: two lanes adding traits do not meet |
| node | traits runs on node (`#!/usr/bin/env node`, `NodeRuntime`) | this repository pins node 22; not verified on 22 or under bun |

Source files go to the provider on every check. This repository is checked with hosted models already, so that
changes nothing here.

## Where it meets this repository

This repository already states its rules three ways, each with an owner:

1. **Laws**: what `bun run check` refuses (`docs/laws.md`). Exact, free, and already cover much of what the
   reference repository keeps as traits: Effect imports, no `throw`, no `Effect.orDie`, `dual`, `Effect.fn`,
   no React state hooks, no raw elements or colours.
2. **Standards**: `docs/standards/` (35 files), each rule with its check; `schema-first.md` is SF-1 to SF-10.
3. **Skills**: `effect-first-development` (its Non-Negotiable Laws), `schema-first-development` and `crispen`
   came from beep-effect and still name its paths; `docs/agents.md` says this repository's files win where they
   differ. Crispen calls itself a lens, not a law source.

What none of the three does is **judge**. A law cannot tell that a helper wall should have been a schema default,
that a nullish field belonged in the schema as an `Option`, that an `O.match` had a flatter form, or that a new
schema re-invents one `effect/Schema` ships. Those are the crispen ladder and the judgement half of the two
development skills, and today they are applied only when an agent remembers the skill. That is the gap a trait
could fill: the rule, said once in five fields, assessed against the changed files by a model whose only job is to
classify.

Three places it could go wrong:

- **Two homes for one rule.** A rule written as a standard and again as a trait drifts. Either one is generated from
  the other, or each rule has exactly one home.
- **A second approval path.** `derive_trait` asks the person to approve a rule in the tool's own form. Here a
  standing rule is Benjamin's decision, asked through the ask tool and recorded as a decision file; a sub-agent or a
  headless run cannot ask. Who may save a trait, and whether a saved trait needs a decision file, is open.
- **Noise.** A check that reports what the laws already refuse, or that is wrong often, teaches agents to dismiss
  it. The reference repository's 123 traits are that author's taste: several contradict this repository's laws (its
  own code imports from the `effect` barrel, which `effect-imports.md` forbids), so they are examples of the form,
  not a seed.

## What a trial would measure

Not run. A trial in a worktree, nothing merged, would install the package, write a handful of traits and check
files whose answer is already known:

- whether it installs and starts under bun 1.4.4 with the hoisted linker and node 22;
- for each trial trait, files known to break it and files known to keep it (git history has both: each crispen
  refactor and each schema-first sweep has a before and an after), giving hits, misses and false alarms by hand;
- what one check of a typical pull request costs in requests, time and money;
- whether findings repeat on a second run.
