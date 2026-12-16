---
type: Research
title: "The change-class census: what kinds of change 4,920 commits made, and the Change-Class values they suggest"
description: "Every commit main reaches, merges left out, classified by the paths it changed with the new `beep changes census` command; the proposed Change-Class values, each mapped to the checks it needs, and the questions on them for Benjamin."
---

# The change-class census

Run on 2026-12-05 with `bun run beep changes census` at `origin/main` = `69818ec91`. The command reads `git log
--no-merges --name-only` and the workspace list, and writes nothing. It is the first step research 03 named for the
scope decision ("a read-only census before anything is enforced") and the one
[the 2026-12-05 decision](../decisions/2026-12-05-census-now-renames-after-ci-plan.md) asked for. Every number below
is its output; the command is in `packages/tooling/tool/cli/src/commands/Changes/`.

## Method

Each changed path gets one **path class**, the first rule that fits (`classOf` in `Changes.rules.ts`):

| Class | What it is |
| --- | --- |
| Decision | a file of a `decisions/` folder, a `DECISIONS.md` or `VERDICTS.md` |
| Packet | the rest of `explorations/` and `goals/` |
| Agent | `.agents/`, `.claude/`, `.codex/`, `AGENTS.md`, `CLAUDE.md` |
| Generated | a ledger, a model's `.lock.json`, `defaults-baseline.json`, `Encoded.types.test.ts`, Turtle, `docs/commands.md`, `docs/map.md`, `docs/glossary.md` |
| Docs | other Markdown |
| Scratch | `scratchpad/` |
| Ci | `.github/` |
| Dependency | `bun.lock`, any `package.json`, `patches/`, `vendor/` |
| Config | `turbo.json`, a `tsconfig`, JSONC, `lefthook.yml`, a dot file |
| Migration | a file under `migrations/` |
| Test | a `.test.ts(x)` or a file under `test/` |
| Ui | `.tsx`, CSS, an `.atoms.ts` |
| Schema | a module kind that declares a schema: `id`, `value`, `schema`, `read`, `payload`, `catalog`, `contract`, `rejection`, `event`, `union`, `sealed` (from the module-kinds registry, `docs/map.md`) |
| Tooling | the rest of `packages/tooling/` and the old `scripts/` |
| Source | other `.ts`, `.mts`, `.js`, `.mjs`, `.sql` |
| Other | anything else: sample spreadsheets, packed tarballs, YAML outside `.github/`, the shell and Python scripts the commands-only goal ported |

A commit's **class set** is the classes of its paths, each once. Its **place** set is the workspace that holds each
path, named without its npm scope (`catalog-domain`), or `goal:<slug>`, `exploration:<slug>`, `ci`, `repo`.

## What the history says

4,920 commits changed a file between 2026-11-18 and 2026-12-05; 4,787 (97%) have a conventional header.

| Class | Commits touching it | Touching it alone |
| --- | ---: | ---: |
| Test | 2,490 (51%) | 328 |
| Packet | 1,836 (37%) | 484 |
| Source | 1,735 (35%) | 150 |
| Tooling | 1,193 (24%) | 141 |
| Generated | 1,021 (21%) | 80 |
| Schema | 957 (19%) | 25 |
| Decision | 907 (18%) | 185 |
| Docs | 864 (18%) | 48 |
| Ui | 647 (13%) | 42 |
| Dependency | 547 (11%) | 21 |
| Config | 406 (8%) | 13 |
| Scratch | 270 (5%) | 188 |
| Agent | 258 (5%) | 18 |
| Other | 247 (5%) | 11 |
| Ci | 138 (3%) | 5 |
| Migration | 48 (1%) | 0 |

**Classes a commit touches:** one 1,739 (35%), two 1,146, three 696, four or more 1,339 (27%).

**Declared type against the class sets it comes with** (the four most common sets):

| Type | Commits | Most common class sets |
| --- | ---: | --- |
| docs | 1,400 | Packet 448, Decision+Packet 220, Decision 179, Packet+Docs 50 |
| fix | 1,104 | Test+Source 118, Test+Tooling 93, Scratch 76, Source 55 |
| refactor | 854 | Test+Source 54, Tooling 50, Source 49, Test+Schema+Source 33 |
| feat | 703 | Scratch 69, Test+Source 26, Packet+Generated+Test+Schema+Tooling 15, Test+Schema+Tooling 14 |
| test | 424 | Test 247, Packet+Test 21, Generated+Test 19, Scratch 17 |
| chore | 200 | Generated 45, Scratch 8, Dependency 7, Source 6 |
| style, ci, perf, build, wip, revert, merge | 102 | no set above 9 |

**`docs` commits that touch code:** 306 of 1,400 (22%). The code classes they touch: Source 181, Tooling 100, Schema
99, Test 64, Ui 49, Config 11, Dependency 5, Ci 2, Other 2. Read by hand, the samples are doc blocks in source
(`docs: lead NetworkArchive's doc block with its annotation description`, `docs(cli): put the ask hook's decision line
under its Details heading`). The type `docs` today means two things: a Markdown document, and a doc comment inside a
`.ts` file. The second is code to every check: a doc block's `ts` fences are type-checked and its ledgers are counted.

**Scopes:** 3,262 commits declare one. 1,045 (32%) name a place the commit touched, 240 (7%) name that place's family
(`catalog` for `catalog-domain`), and 1,977 (61%) name neither. 1,525 conventional commits have no scope. The scopes
that name no place touched, the most first: `scratchpad` 245, `cli` 175, `auth` 132, `decisions` 92, `goals` 88,
`tool` 85, `docs` 75, `laws` 69, `tooling` 55, `ci` 54, `explorations` 41, `ui-grammar` 32, `ui` 30, `drizzle` 28,
`check-footprint` 22, `catalog` 21, `review` 20, `inventory` 19, `catalog-model` 18, `reference-grade` 18. They fall
into three groups:

- **Synonyms of a place:** `cli`, `tool`, `tooling` for `repo-cli`; `scratchpad` for the scratchpad; `inventory` for
  `app`.
- **Kinds of change, not places:** `decisions`, `goals`, `explorations`, `docs`, `laws`, `ci`.
- **Goal slugs:** `ui-grammar`, `drizzle`, `check-footprint`, `reference-grade`: the why, which belongs in an
  `Advances:` trailer.

**Places touched, the most first:** `repo` 1,858, `repo-cli` 1,400, `app` 783, `catalog-web` 590,
`exploration:ideal-architecture` 414, `catalog-domain` 314, `review` 292, `catalog-host` 244, `access-web` 239,
`access-host` 232.

## What it means

1. **One class per commit is the exception.** 65% of commits touch two classes or more and 27% touch four or more. A
   single `Change-Class` value written by the author would lose most of what a commit did. The class set has to be
   derived from the paths, as beep-effect learned (research 01); what the author can add is what the paths cannot
   say.
2. **Paths cannot tell a doc comment from code.** 306 `docs` commits touched source. Telling them apart needs the
   diff's hunks: a `.ts` file whose every changed line is inside a comment. That is a class the census cannot count
   yet.
3. **About 850 commits need only the documentation laws.** The `docs` commits whose set is Packet, Decision+Packet or
   Decision alone (847) run no package task under today's `beep check profile` (`Documents`), and that is right.
4. **The scratchpad is its own world.** 188 commits touched only the scratchpad, and hosted CI runs nothing there.
5. **The scope field is 61% noise against places**, but most of the noise is recoverable: synonyms map by an alias
   table, kind words move to the class, goal slugs move to `Advances:`.

## Proposed Change-Class values

The values a commit's derived class set is made of, each with the checks a change of that class needs. The checks are
named by today's CI jobs (`.github/workflows/ci.yml` at `69818ec91`) and by the kinds `beep check profile` already
decides (`CheckProfile.schema.ts`: `Documents`, `Code`, `Rules`, `Unknown`, `Unreadable`). The job names are not
proposed here: they wait for ci-plan step 3.

| Change-Class | From path class | `check profile` kind today | Checks it needs |
| --- | --- | --- | --- |
| `decision` | Decision | Documents | the documentation laws (decision frontmatter, freeze, links) |
| `packet` | Packet | Documents | the documentation laws (plan status, packet links) |
| `guidance` | Agent | Documents | the documentation laws; the hook tests when `.claude/` settings or hooks change |
| `docs` | Docs | Documents | the documentation laws; the static reference when `apps/docs` reads it |
| `doc-comment` | Source, Schema, Ui or Tooling whose hunks are all comment (not derivable from paths yet) | Code | that package's type-check and doc ledgers; no runtime tests |
| `schema` | Schema | Code | the package and every dependent: check, test, build; the model's proofs when a model reads it |
| `ui` | Ui | Code | the package's check and test, the catalog's screens job, and a look on screen |
| `logic` | Source | Code | the package and its dependents: check, test, build |
| `test` | Test | Code | the tests changed, in their package |
| `migration` | Migration | Code | the host package, the slow tests (D1) and the model's proofs |
| `tooling` | Tooling | Code | the repo CLI's check and test, and the root laws it runs |
| `generated` | Generated | Code | the law or command that writes the file; it rides with the change that caused it |
| `build` | Dependency, Config, Ci | Rules | everything |
| `scratch` | Scratch | none | nothing hosted |
| `other` | Other | Unknown | everything, until the path is given a class |

Read with research 03: the derived set is the change profile a selector reads; the declared type (`feat`, `fix`,
`refactor`, ...) stays the author's word for why; the scope names the place.

## Needs Benjamin

All four answered on 2026-12-05, each as recommended; each answer is a file in [decisions/](../decisions/).

1. **Who writes the `Change-Class` trailer?** 65% of commits touch two classes or more.
   - *Pre-filled from the paths; the author confirms* (recommended): `beep commits check` writes the derived set, and
     the author may add `doc-comment`, the one class paths cannot see. Nothing to remember, nothing to get wrong.
   - *The author writes the one main class*, checked against the derived set.
   - *No trailer; the class set is derived when history is read*: nothing in the message at all.
2. **What a `docs` commit may touch.** 306 of 1,400 changed doc comments in source.
   - *A `doc-comment` class; the type stays `docs`* (recommended): the class tells the selector it is code, the type
     still says why.
   - *`docs` for Markdown only*: a doc-comment change is typed `refactor` or `style`.
   - *Leave it*: the selector reads paths only and treats any `.ts` as code.
3. **The scope aliases.**
   - *Aliases for synonyms; kind words and goal slugs leave the scope* (recommended): `cli`, `tool`, `tooling` →
     `repo-cli`, `inventory` → `app`, `scratchpad` → `scratch`; `decisions`, `goals`, `explorations`, `docs`, `laws`,
     `ci` become classes; goal slugs become `Advances:`. History is read through the same table.
   - *Aliases for synonyms only*: kind words stay valid scopes.
   - *No aliases*: old history keeps its scopes as written.
4. **How many classes.**
   - *The fifteen above* (recommended): fine enough for a selector to skip a lane, each traceable to a path rule.
   - *Five, as `check profile` decides today* (documents, code, rules, scratch, unknown): no new granularity, nothing
     for a selector to skip.

## Read through the answers

Run again on 2026-12-05 at the same `origin/main` (`69818ec91`), after Benjamin's four answers were built into the
command: each path's class gives its commit a `Change-Class` (`PathClass.changeClass`), and a scope is read through
the alias table before it is compared with the places touched (`placeOfScope`). A workflow's place is now `repo` and
the scratchpad's `scratch`, since `ci` is a class and `scratch` the scratchpad's scope.

**Commits touching each change class:** test 2,490, packet 1,836, logic 1,735, tooling 1,193, generated 1,021,
schema 957, decision 907, docs 864, build 801, ui 647, scratch 270, guidance 258, other 247, migration 48,
doc-comment 0 (no path shows it). **The most common sets:** packet 484, test 328, decision+packet 225, logic+test 221,
scratch 188, decision 185, logic 150, tooling 141, test+tooling 125, generated 80, schema+logic+test 71,
ui+logic+test 61.

**Scopes, read through the aliases:**

| The scope names | Before | After |
| --- | ---: | ---: |
| a place the commit touched | 1,045 | 1,609 |
| that place's family | 240 | 238 |
| a kind of change (now a class) | (in neither) | 427 |
| a goal (now an `Advances:` trailer) | (in neither) | 341 |
| none of these | 1,977 (61%) | 647 (20%) |

The 647 left, the most first: `auth` 132, `ui` 30 (a scope used for screens in many workspaces), `catalog` 21,
`review` 20, `catalog-model` 18, `secrets` 17, `deps` 15, `security` 15, then exploration slugs (`erp-ontology`,
`alchemy-domain`) and words such as `dev`, `test`, `schema`, `qa`. `auth` is most of it: the work that became
`access-*` and `better-auth`, a candidate for the alias table. Exploration slugs, like goal slugs, are the why.

## Not measured

- Hunk-level classes (`doc-comment`) and a schema's encoded side changing: both need the diff's lines, not its paths.
- Whether the checks in the table are the minimum: that needs the check-necessity ledger of research 02 (which check
  failed, for which class), from hosted run history. The goal `check-selection` measures runs; this census does not.
- The command was not checked locally (DankStation runs no local checks); hosted CI checks it on its pull request.
