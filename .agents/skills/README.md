# Skills in this repo

`.claude/skills/` and `.codex/skills/` link to these folders, so Claude Code and Codex read one copy.

## Benjamin's own

`deps-update`: this repository’s dependency update, Alchemy repin, checks and pull request through merge.

`create-beep-app`: how to use his project starter tool, which made this repository (`beep.json` records the modules).

`stack-evidence`: this repository's own, for `bun run beep map stack` (goals/app-mapping-tools): the public records to read
about a target app's stack and how each finding cites its evidence.

`map-test-planner`, `map-test-generator` and `map-test-healer`: Playwright 1.65.2's planner, generator and healer
agents (`playwright init-agents`), ported by hand for `bun run beep map test` (goals/app-mapping-tools, step 23): their
tools come from the guarded test MCP server (`map test --mcp`), their pinned model is dropped, and the generated agent
files are never committed. A Playwright update is followed by a re-port.

`explorer`: this repository's own, for `bun run beep map state` and `bun run beep map routes` (goals/app-mapping-tools):
how an agent walks a target app inside the guarded browser and writes its state graph.

`map-keeper`: this repository's own, for `bun run beep map validate` and `bun run beep map query`
(goals/app-mapping-tools): how an agent keeps a target's map store whole and questions it with DuckDB SQL.

`orchestrate`: this repository's own, for `bun run beep orchestrator` (goals/orchestrate): take over, run and hand
off the orchestrator role, adapted from beep-effect's `/orchestrate` as `goals/orchestrate/MAPPING.md` lists.

`documentation`: this repository's own, written here. It teaches the documentation standard
(`docs/standards/documentation.md`) with worked examples from `packages/catalog/domain`, and that standard wins where
the two disagree.

`verify-import`: this repository's own, written to the contract of pstack's `create-verification-skill` (Lauren Tan,
MIT; no file of it copied) in trial 3 of `explorations/verification-ladder`. It launches a fresh Dev stack, drives the
import of the sample with `bun run beep app journey import-sample`, keeps the evidence in `.scratch/shots/` and stops
what it started; `features/` maps the top five features and the journey of each.

The procedures written for the original timed build (intake, lead, references, next, qa, verify, decisions, ship)
were removed with that build's tooling; git history has them.

## From beep-effect

Copied as they stand from Benjamin's own monorepo, [beep-effect](https://github.com/beep-effect/beep-effect)
(Apache-2.0), at commit `ef2886e94dd`: `adhd`, `effect-first-development`, `grill-with-docs`, `grilling`, `grill-me`,
`teach`, `portless`, `turborepo`, `quality-review-fix-loop` and `unslop`. `crispen` and `schema-first-development`
are from commit `2fb6ca05b3a` (copied again on 2026-11-29); the second holds
`references/schema-index/`, which is generated here from the installed effect
(`bun run beep schema-idioms index --write`) and never edited by hand. `effect-first-development` is from commit
`9c1076987b4` (copied again on 2026-11-29), with rule 61's `.behavior.ts` read as `.rules.ts` and a line naming its
`references/module-index/`, generated here by `bun run beep effect-idioms index --write` and never edited by hand.
They still name beep-effect's standards and paths in places; those are corrected as this repository takes on that
layout. The `effect-first-development` and `schema-first-development` entrypoints adapt their identity examples to
this repository's owned `@beep/identity/Identity` composer. Keep those adaptations when refreshing either skill
from beep-effect. Preserve the local SF-8 guidance for schema-owned codecs, views and presets when refreshing these skills or crispen. See the [package composer and its three verbs](../../docs/standards/identity.md).

The paths they name that are not here, and what stands in (checked 2026-11-23):

| Named in the skill | Here |
| --- | --- |
| `standards/effect-first-development.md` (`effect-first-development`, `schema-first-development`, `crispen`) | `docs/building.md` "Effect (version 4)" and `docs/standards/effect-imports.md` |
| `standards/schema-first.inventory.jsonc`, an inventory of accepted exceptions | none on purpose: `defaults-baseline.json`, whose numbers only fall, and the law's `exemptions` (`packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts`), each Benjamin's decision |
| `packages/tooling/tool/cli/src/commands/Lint/SchemaFirst.ts`, the schema-first lint | `bun run beep laws defaults` (`defaults:check` in `bun run check`), with `docs/standards/schema-first.md` (SF-1 to SF-10) for the standard |
| `beep lint schema-first`, `beep lint effect-schema-inventory` and the other `beep lint` and `beep laws` commands the two skills name | `bun run beep laws defaults` and `bun run check`; `bun run beep schema-idioms` (`lookup`, `hint`, `index`) and `bun run beep effect-idioms` (`lookup`, `index`) are here as named |
| `standards/architecture/DECISIONS.md` | `explorations/ideal-architecture/DECISIONS.md` for architecture, `DECISIONS.md` at the root for product |

`quality-review-fix-loop` differs from beep-effect's copy in one place on purpose: its `publish_policy` ends a loop
with the branch pushed and its pull request opened by `bun run beep pr open`, as `CLAUDE.md` asks, where beep-effect's
keeps commits local unless asked (Benjamin, 2026-11-29). `references/templates.md`'s publish status line follows it.

`sparql-expert`, the ontology set (`ontology-scout`, `ontology-requirements`, `ontology-conceptualizer`,
`ontology-architect`, `ontology-mapper`, `ontology-validator`, `ontology-curator`, `ontology-foundational-auditor`)
and the `_shared` folder they read are from beep-effect at commit `3933c9da187` (its branch
`fix/ontology-skills-review`, where their commands and facts were corrected), and are then adapted for this
repository. The adaptation is additive so the copies stay comparable: each `SKILL.md` has its own description and an
"In this repository" section, a step that does not apply here opens with a `> Here:` line, and three files are this
repository's own (`_shared/project-profile.md`, which every ontology skill reads first and which wins over skill
text; `_shared/gist-categories.md`; and the references the longer skills were split into). The review behind both
steps is `explorations/erp-ontology/research/03-skills-review.md`.
`grilling`, `grill-me` and `unslop` began as the vendored skills in the table below and keep their licences.

ui-sdk's skill, for the kit's components, is here twice. The copy in `ui-sdk/` is upstream's at the commit in the table
below, so an agent finds it by name. The one that ships with the installed `@ui-sdk/core`, at
`node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md`, matches the version in use and wins where the two differ: the copy
is newer than 0.1.0-beta.24 and also describes Angular. `AGENTS.md` and `docs/kit.md` point at the installed one and at
ui-sdk's docs in `node_modules/@ui-sdk/react/docs/`.

## Vendored, with their licences

Each folder carries the upstream `LICENSE`. Better Auth's skills are the exception: their repository has no licence
file. So is `drizzle`: the drizzle-kit package it comes from ships no licence file, and its `package.json` says MIT. They are copied as published, so they can be compared with upstream, except that their install and run commands
are written for `bun` and `bunx`.
The "Skills" section of `docs/agents.md` (moved there from `CLAUDE.md`) says how each is used here, and where this repo's own rules win.

| Skill | From | Version | Licence | Why it is here |
| --- | --- | --- | --- | --- |
| `design-taste-frontend` | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) by Leon Lin | 2.1.5 | MIT | Its app-screen rules (measured from real product screens) and its zero-dependency browser inspector, which measures and photographs a screen at three widths |
| `grill-me`, `grilling` | [mattpocock/skills](https://github.com/mattpocock/skills) by Matt Pocock | commit `5863806` | MIT | Puts the open decisions to the person as numbered questions with a recommended answer each |
| `diagnosing-bugs` | mattpocock/skills | commit `5863806` | MIT | A disciplined loop for a bug that resists the first fix |
| `unslop` | [cursor/plugins, pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan | commit `6e359ce` | MIT | Cuts filler and vague phrases from the write-up, and rewrites a sentence that names a feeling so it names the mechanism or the number |
| `in-your-own-words` | cursor/plugins, pstack | commit `6e359ce` | MIT | The agent restates the goal before work starts, so a misunderstanding costs one message |
| `okf-open-knowledge-format` | [fabricioctelles/skills](https://github.com/fabricioctelles/skills/tree/main/skills/okf-open-knowledge-format) by ft.ia.br | commit `ec4099f` (skill version 2.0) | Apache-2.0 (the repository's `LICENSE`, copied into the folder) | Writes `docs/` in the Open Knowledge Format (v0.2). Its `scripts/validate.sh` is kept as published and no longer run: `bun run docs:check` holds the documents to OKF 0.3 with the repository's own check (goals/documents-graph, step 3) |
| `oauth` | [vercel-labs/portless](https://github.com/vercel-labs/portless/tree/2eea0bb766b477ecafe6217c93dc526a6c279493/skills/oauth) | commit `2eea0bb` | Apache-2.0, included in the skill | Local OAuth callbacks when using Portless |
| `better-auth-best-practices`, `create-auth`, `email-and-password-best-practices`, `organization-best-practices`, `two-factor-authentication-best-practices`, `better-auth-security-best-practices` | [better-auth/skills](https://github.com/better-auth/skills) by Better Auth, the pack its docs install (`bunx skills add better-auth/skills`) | commit `20c9e88` | No licence file in that repository (the Better Auth library itself is MIT) | Better Auth's own rules for sign-in, sessions, organisations, roles and their security settings. Sign-in is installed: `docs/auth.md` says how it is wired here and wins where they disagree |
| `better-ui` | [jakubkrehel/skills](https://github.com/jakubkrehel/skills) by Jakub Krehel | commit `2c72762` | MIT | Exact values for radius, optical alignment, shadows and icon states. The sibling skills it names (`better-typography`, `better-motion` and the others) are not here |
| `extract-taste` | [ibelick/skills](https://github.com/ibelick/skills) by Julien Thibeaut | commit `62ac2c7` | MIT | Measures a reference (a site, an image, an app) and rebuilds its palette, type and key pieces as a canvas. `refine-taste`, which it names, is not here |
| `improve` | [shadcn/improve](https://github.com/shadcn/improve) by shadcn | commit `cac56e1` | MIT | Audits a codebase read-only and writes plans another agent can carry out |
| `interface-design` | [Dammyjay93/interface-design](https://github.com/Dammyjay93/interface-design) by Damola Akinleye | commit `2f9be32` | MIT | Direction, hierarchy and states for dashboards and data screens |
| `ui-sdk` | [vercel-labs/ui](https://github.com/vercel-labs/ui), `packages/core/skills/ui-sdk` | commit `c6507be` | Apache-2.0 | ui-sdk's own skill for its components and behaviors; the installed copy wins (above) |
| `drizzle` | the `skills/drizzle` folder of the published [drizzle-kit](https://www.npmjs.com/package/drizzle-kit) package (`drizzle-kit skills` installs it) | 1.0.0-rc.6 (skill revision 15) | MIT (the package's `package.json`; no licence file) | drizzle-kit's own rules for schema code, migrations, hints and its JSON output. Removed with Drizzle on 2026-11-18 and copied back unchanged on 2026-12-03 ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-drizzle-skill-comes-back-without-its-mcp.md)), with one added section, "In this repository", that points to `docs/standards/tables.md`, which wins where they disagree. Its MCP server is not configured |

`skills-lock.json` at the root records the source, commit and hash of five of them (`better-ui`, `extract-taste`,
`improve`, `interface-design`, `ui-sdk`), as the skills installer wrote it. The `LICENSE` in each of those folders was
added by hand from the same commit.
