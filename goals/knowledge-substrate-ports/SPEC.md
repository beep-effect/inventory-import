---
type: Goal
title: "knowledge-substrate-ports"
description: Thirty-six beep-effect packages ported in as owned code, in six waves, all in one pull request. They are Benjamin's six drivers (exiftool, github, github-actions, libpff, n3, nlp-mcp), their modeling and capability closure, the core ingestion, NLP, semantic-web and model drivers, and the media and enterprise connectors. Together they are the substrate for provenance-grounded agent memory, ontology and ingestion.
status: active
from: explorations/ideal-architecture
---

# `knowledge-substrate-ports`

Benjamin asked for this goal on 2026-12-09. His brief: bring over "the foundation packages and drivers" from
beep-effect that support "the provenance-grounded, bitemporal, offline-first agent memory, ontology, ingestion, and
dreaming architecture". It starts from his six drivers and their dependency closure, adds a list of complementary
drivers, and asks for "phased, independently verifiable waves". One round of four decisions settled the route, and
Benjamin then asked for the whole goal in one pull request (see Decisions).

## Objective

Thirty-six workspace packages, each named `@beep/<name>`, each ported from beep-effect at commit `4ea81404b8e`
(the source checkout's `HEAD` on 2026-12-09). A later commit is used only if the census step records why. Each
package is made with `bun run beep create-package` and then filled:

| Wave | Packages | Where |
| --- | --- | --- |
| A, modeling | `annotation`, `epistemics`, and the `@beep/text` modules they and wave B import beyond what `goals/modeling-ports` brings | `packages/foundation/modeling/<name>` |
| B, capability | `file-processing`, `mcp-kit`, `walker`, `semantic-web`, `nlp-processing`, `langextract`, `config-file`, `xdg` | `packages/foundation/capability/<name>` |
| C, the six (less github-actions) | `commands`, `exiftool`, `github`, `libpff`, `n3`, `wink`, `nlp-mcp` | `packages/drivers/<name>` |
| D, core drivers | `doc-text`, `tika`, `firecrawl`, `git`, `oxigraph`, `shacl`, `rdf-canonize`, `anthropic`, `openai` | `packages/drivers/<name>` |
| E, Actions | `github-actions` | `packages/drivers/github-actions` |
| F, connectors | `tesseract`, `poppler`, `pdf-tools`, `ffmpeg`, `m365`, `m365-mcp`, `hubspot`, `box`, `phoenix` | `packages/drivers/<name>` |

`commands` is not in the brief. It is in the closure because exiftool and pdf-tools import it. `wink` comes in wave
C because nlp-mcp imports it.

Each package behaves as it does upstream, and its ported tests prove that in hosted CI. Each is this repository's
own code under every law.

Measured at `4ea81404b8e`, the thirty-six hold about 180,000 lines of source and 109,000 lines of tests.
`box` (about 21,700 source lines, most of them the generated API) is the largest. The full table is in
[the census at planning](history/2026-12-09-planning-census.md).

## Non-goals

- No caller. Nothing in the app, a context or the tooling uses these packages in this goal. Each use is a goal of
  its own: memory, ontology, ingestion and dreaming.
- None of what `goals/modeling-ports` ports is ported again: rdf, jsonc, jsonl, semver, glob, npm-spec, sbom,
  github-commands, toml, yaml, tsconfig, lockfiles, iri, the github reference and reporting packages, and its
  reached files of text, spdx, package-json, managed-section and markdown. This goal imports them as they land on
  `main`.
- beep-effect's `@beep/observability`, `@beep/colors` and `@beep/runtime-env` stay out
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-09-ported-nlp-uses-this-repositorys-observability.md)).
- `@beep/data` stays out, as modeling-ports already has it. Its one use here, `MimeTypes.lookup` in m365-mcp, is
  rewritten. If it cannot be, that is a question for Benjamin.
- The brief's exclusions stay out: eyecite, uspto, pacer, govinfo, ecfr, freshbooks, sanity, occt and obs.
- No edit to beep-effect, and no re-sync route.
- No barrel `index.ts`, no `./*` or `./internal/*` export, and no `README.md` or `AGENTS.md` per package.

## Constraints

- Every constraint of [goals/modeling-ports](../modeling-ports/SPEC.md#constraints) holds here as written:
  - Identity comes from the package's own `src/internal/identity.ts` composer.
  - File names carry their role suffix.
  - Exports are exact.
  - Effect imports follow the effect-imports standard, and `@beep/schema` and `@beep/utils` are imported by
    subpath.
  - Missing kit modules are brought by `bun run beep vendor sync`.
  - Provenance goes in history, never in a comment.
  - Effect collections are used, never `Map` or `Set`.
  - Generators use `Effect.fn` or `Effect.fnUntraced`.
  - No new law exception is added without Benjamin's answer.
  - Schemas follow the [schema-first standard](../../docs/standards/schema-first.md) (SF-1 to SF-10).
- Worker and browser purity:
  - Nothing under `apps/model`, `apps/inventory/src/web` or a context's `web` or `contract` layer imports a
    capability or driver package of this goal.
  - Modeling packages (wave A) import no `node:` module and no package that does.
  - A capability package may use Node. One that does is never imported by Worker or browser code; the acceptance
    grep checks it, not a law.
- Each npm dependency the ports bring is pinned once in the root catalog and reached through `catalog:`, with
  `.syncpackrc.json` and `bun run version-sync` agreeing. At planning, the only npm dependencies of the
  thirty-six already in the catalog were `@noble/hashes`, `@effect/platform-node` and
  `@effect/platform-node-shared`. The rest, `n3` and `oxigraph` among them, are listed by package in
  [the census at planning](history/2026-12-09-planning-census.md).
- Some driver tests need a native binary on the runner: exiftool, `pffexport`, Tika, tesseract, poppler or ffmpeg.
  Step 2's census lists each one. A test that cannot run in hosted CI is a question for Benjamin. It is never skipped in
  silence.
- Commands only: nothing is added as a script (`docs/standards/commands-only.md`).
- Proof is hosted CI or a linked worker, never a local run on DankStation (Benjamin's compute rule of 2026-12-09).
  Use bun only.
- The packet merged in #1509, and Wave A's `text` and `annotation` checkpoint merged in #1674. Remaining waves
  (`epistemics` and Waves B to F) continue in follow-up pull requests. See the
  [checkpoint decision](../../explorations/ideal-architecture/decisions/2026-12-14-knowledge-substrate-wave-a-checkpoint-merges-now.md).

## Acceptance

- [ ] `bun run beep create-package <name> --family foundation --kind capability` makes
      `packages/foundation/capability/<name>`, and the command's parity test covers the new kind.
- [ ] The thirty-six packages exist, each registered as `create-package` registers one, and
      `bun run beep laws fallow-projects` passes.
- [ ] No `package.json` of the thirty-six exports `./*`, `./internal/*` or an `index` key, and
      `bun run beep laws exports` and `bun run beep laws internals` pass.
- [ ] `git grep -E '@beep/identity/(packages|Registry|Iri|Term|PnLocal)'` and `git grep '@beep/data'` find nothing
      in the thirty-six, and `bun run beep laws identity` passes.
- [ ] No file of the thirty-six imports beep-effect's observability helpers, and no package named `@beep/colors` or
      `@beep/runtime-env` exists.
- [ ] No file under `apps/model`, `apps/inventory/src/web` or a context's `web` or `contract` layer imports a
      capability or driver package of this goal, and no wave A package imports a `node:` module.
- [ ] Every new npm dependency is a root catalog entry, and `bun run version-sync` and `bun run config-sync` leave
      the tree unchanged.
- [ ] Every upstream test of every ported module is present. The census history lists each test file with its
      ported path, and the pull request's hosted CI run passes them. Any test that needs a native binary is settled by
      Benjamin's answer.
- [ ] `bun run check:full` and `bun run beep docs check` pass on the pull request's head in hosted CI, with no `tsconfig`
      override and no ledger line added.
- [ ] Every pull request of the goal (#1674 for Wave A's `text` and `annotation` checkpoint and follow-up pull
      requests for `epistemics` and Waves B to F) is merged into `main` through
      `bun run beep pr merge <n> --wait --head <sha>`, and `bun run beep goals done knowledge-substrate-ports`
      prints `goals/knowledge-substrate-ports: complete`.

## Decisions

In [the exploration's decisions](../../explorations/ideal-architecture/decisions/):

- [The knowledge-substrate packages are owned ports](../../explorations/ideal-architecture/decisions/2026-12-09-the-knowledge-substrate-packages-are-owned-ports.md)
- [The goal takes the whole brief](../../explorations/ideal-architecture/decisions/2026-12-09-the-knowledge-substrate-goal-takes-the-whole-brief.md),
  chosen against the recommendation
- [create-package gains a capability kind](../../explorations/ideal-architecture/decisions/2026-12-09-create-package-gains-a-capability-kind.md)
- [Ported NLP code uses this repository's observability](../../explorations/ideal-architecture/decisions/2026-12-09-ported-nlp-uses-this-repositorys-observability.md)
- [file-processing's FileExtension and MimeType sets come from npm mime-db](../../explorations/ideal-architecture/decisions/2026-12-14-file-processing-mime-sets-come-from-mime-db.md)
- [semantic-web ports without its identity/ folder](../../explorations/ideal-architecture/decisions/2026-12-14-semantic-web-ports-without-its-identity-folder.md)
- [Wave A (`text` and `annotation`) merges now as #1674; `epistemics` and Waves B to F continue in follow-up pull requests](../../explorations/ideal-architecture/decisions/2026-12-14-knowledge-substrate-wave-a-checkpoint-merges-now.md)
- [A capability package may run anywhere; Node ones stay out of the Worker](../../explorations/ideal-architecture/decisions/2026-12-09-a-capability-package-may-run-anywhere-node-ones-stay-out-of-the-worker.md)
- [The Worker boundary is an acceptance grep](../../explorations/ideal-architecture/decisions/2026-12-09-the-worker-boundary-for-ported-node-packages-is-an-acceptance-grep.md)

Carried from modeling-ports, and binding here as there:

- [Readers take the csv defaults exemption](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-port-readers-take-the-csv-defaults-exemption.md)
- [The modeling libraries stay English](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-libraries-stay-english.md)
- [Every test of every ported module](../../explorations/ideal-architecture/decisions/2026-12-05-the-modeling-ports-bring-all-their-tests.md)
