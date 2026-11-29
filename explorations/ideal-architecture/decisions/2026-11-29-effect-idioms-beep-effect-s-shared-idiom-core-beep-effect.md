---
type: Decision
title: "effect idioms: beep-effect's shared idiom core, `beep effect-idioms` and its module index"
date: 2026-11-29
state: answered
---

beep-effect's #3671 (`9c1076987b4`) moved the schema-idiom hook's payloads, seen-hint state and print program into a
shared `commands/IdiomHook` core behind an `IdiomScanner` contract (the edited file parsed once for every scanner;
output, state key and wrapper unchanged) and the generated-folder diff and rewrite into `commands/IdiomIndex`, then
added `beep effect-idioms index|lookup`: every public module of the installed `effect` and `@effect/*` packages,
grouped by 22 needs, generated into the effect-first skill's `references/module-index/`. Its hook still runs only the
schema scanner. This repository had the schema-idiom port of `2fb6ca05b3a` (`../DECISIONS.md`, "2026-11-29 — schema
idioms: beep-effect's two skills, its hint hook and its session prompt").

1. **How much comes over?** Answer: "All of #3671, ported (Recommended)". I chose; the agent recommended the same.
   The shared core, the effect-idioms command and its generated index, in this repository's file kinds, as the
   schema-idioms entry ported it. The curated needs table holds only the modules installed here (the generator refuses
   one that is not). The hook keeps running in Claude Code alone. Rejected: effect-idioms beside an unchanged schema
   hook, which keeps two index generators; the generated files without the command, stale at the next Effect bump.
2. **What does the index's repo-home column name?** Answer: "Re-curate for this repo (Recommended)". I chose; the
   agent recommended the same. The table is keyed by Effect module, so a module names this repository's own
   wrapper where one wraps it (`@effect/sql-d1` `@beep/d1`, `@effect/ai-openrouter` `@beep/openrouter`,
   `effect/encoding/Csv` `@beep/csv`, `effect/Schema` `@beep/schema`, and any other the port finds by its imports),
   blank elsewhere; `@beep/xlsx` wraps no Effect module, so it has no row. Rejected: no column, which sends an agent
   to raw `effect/sql`; beep-effect's names, 20 of 22 absent here.
   Port note (the agent's, applying this answer): the imports found one more wrapper, `effect/sql/Statement`
   `@beep/d1` (`D1.statement` binds and decodes them). A package that only re-exports or uses a module is not its
   wrapper, so it gets no row. That covers `@beep/utils` over `effect/Array`, `Option`, `String` and nine more,
   since `effect/Array` is still imported from `effect/Array`. It also covers `@beep/better-auth` over
   `effect/http/HttpRouter` and `@beep/openrouter` over `effect/ai/LanguageModel`. Five rows in all.
   Confirmed (2026-11-29), asked as "Only real wrappers, 5 rows (Recommended)" against "Codex's wider list, 21
   rows": I chose; the agent recommended the same.
3. **Names.** Answer: "Keep beep's names, add a gloss (Recommended)". I chose; the agent recommended the same.
   `IdiomHook`, `IdiomIndex` and `effect-idioms` stay as beep-effect has them, so a later port is a diff.
   `docs/laws.md` and `docs/standards/idioms.md` say the difference: the idiom rules are laws that refuse an edit;
   the idiom hints and indexes advise and never fail. Rejected: renaming here, which every later port repeats.
4. **The effect-first skill.** Answer: "Re-copy, adapted (Recommended)". I chose; the agent recommended the same.
   `effect-first-development` is copied as it stands at beep-effect `9c1076987b4`, with rules 60 and 61 (EF-8b,
   EF-35c) that `crispen` and `schema-first-development` already teach; rule 61's `.behavior.ts` reads `.rules.ts`,
   this repository's kind for pure functions, and one line points at `bun run beep effect-idioms lookup <need>`.
   Rejected: the index folder alone, leaving the three skills in disagreement; a verbatim copy naming a file kind
   not used here.

Reverse: 1, fold `IdiomHook` and `IdiomIndex` back into `SchemaIdioms`, unregister `effectIdiomsCommand` from
`packages/tooling/tool/cli/src/Root.command.ts`, and delete `EffectIdioms`, its tests and `module-index`; 2, blank the homes table; 3, rename the folders and the command; 4, restore the skill from
`ef2886e94dd`.
