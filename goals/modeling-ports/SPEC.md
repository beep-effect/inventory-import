---
type: Goal
title: "modeling-ports"
description: Fourteen of beep-effect's modeling packages (yaml, npm-spec, rdf, tsconfig, toml, semver, sbom, lockfiles, jsonl, jsonc, glob, github-reporting, github-references, github-commands) ported into packages/foundation/modeling as owned code, with the files they reach of five more packages and every test of every ported module, in one pull request.
status: done
from: explorations/ideal-architecture
---

# `modeling-ports`

Benjamin asked for it by name on 2026-12-05: "create a new goal packet to bring over" fourteen packages from
beep-effect's `packages/foundation/modeling`, "into this repository as we have a few others", in two pull requests,
"one for the packet" and "the other to bring them over". One round of four decisions settled the route, and the
port added four more (see Decisions). The earlier packages from beep-effect came two ways: `@beep/schema`,
`@beep/utils` and `@beep/types` are hash-locked copies kept by `bun run beep vendor sync`; `@beep/csv` and
`@beep/xlsx` are this repository's own. These fourteen are the second kind.

## Objective

Twenty workspace packages under `packages/foundation/modeling/<name>`, named `@beep/<name>`, ported from
beep-effect at commit `aeeca4c8146` (the source checkout's `HEAD` on 2026-12-05; a later commit only if the census
step records why), each made with `bun run beep create-package <name> --family foundation --kind modeling` and then
filled:

| Requested (whole) | | | |
| --- | --- | --- | --- |
| `@beep/semver` | `@beep/npm-spec` | `@beep/lockfiles` | `@beep/sbom` |
| `@beep/yaml` | `@beep/toml` | `@beep/jsonc` | `@beep/jsonl` |
| `@beep/tsconfig` | `@beep/glob` | `@beep/rdf` | `@beep/github-commands` |
| `@beep/github-references` | `@beep/github-reporting` | | |

| Reached (only the files the fourteen import) | | | |
| --- | --- | --- | --- |
| `@beep/spdx` | `@beep/text` | `@beep/package-json` | `@beep/managed-section` |
| `@beep/markdown` | | | |

| New (the IRI schema of the old identity package, which jsonc, text and rdf import) | | | |
| --- | --- | --- | --- |
| `@beep/iri` | | | |

Each behaves as it does upstream, which its ported tests prove in hosted CI, and each is this repository's own code
under every law: no `vendor.json`, no re-sync.

Measured at `aeeca4c8146` (import closure of the fourteen's `src`): the fourteen hold 234 source files, about
88,800 lines, and about 95,000 lines of tests; the reached files of the five are 89 files and about 32,000 lines.

## Non-goals

- No caller. Nothing in the app, a context or the tooling uses the packages in this goal; a use is a goal of its own.
- No module of the five reached packages beyond what the fourteen import, and no other beep-effect package
  (`@beep/data`, the old `@beep/identity` modules, beep-effect's test helpers) comes over as a package.
- No change to `@beep/identity`'s one-file API and none to `@beep/vocabulary`.
- No edit to beep-effect, and no note upstream.
- No re-sync route: a later upstream change reaches this repository only by a goal that ports it.
- No barrel `index.ts`, no `./*` or `./internal/*` export, no `README.md` or `AGENTS.md` per package.

## Constraints

- Owned code from the first commit: each declaration takes its name from the package's `src/internal/identity.ts`
  composer (`bun run beep laws identity`); every `@beep/identity/packages`, `Registry`, `Iri`, `Term` and `PnLocal`
  import is rewritten.
- File names carry their role suffix outside `internal/` (`*.schema.ts`, `*.errors.ts` and the rest of
  `docs/standards/`), a file inside `internal/` is camel case, and the exports are exact
  (`bun run beep laws exports`, `bun run beep laws internals`).
- Imports follow `docs/standards/effect-imports.md` and `docs/standards/imports.md`; a bare `@beep/schema` or
  `@beep/utils` barrel import becomes the subpath it needs, so the closure never reaches `@beep/data`'s catalogs.
- The kit modules the ports need from `@beep/schema`, `@beep/utils` and `@beep/types` that this repository does not
  vendor yet (at the census: `ContentHash`, `CanonicalHashSet`, `Conformance`, `IeeeNumber`, `PatternOntology`,
  `URL`, `WellFormedText` and more of `@beep/utils`) are added as entries to
  `packages/tooling/tool/cli/src/commands/Vendor/VendorSubset.data.ts` and brought by `bun run beep vendor sync`,
  patched to the new identity in the sync as
  [the identity decision](../../explorations/identity/decisions/2026-12-03-the-vendored-schema-and-utils-are-patched-in-the-sync.md)
  has it.
- `@beep/iri` holds the IRI schema module of the old identity package; `@beep/rdf` holds the registry, `PnLocal` and
  term modules it reaches from it as its own.
- Where a file came from is written in this goal's history, never in a comment (`bun run beep laws provenance`).
- Effect 4 as pinned in the catalog, every API checked in `node_modules/effect/src`; Effect collections, never `Map`
  or `Set`; `Effect.fn` or `Effect.fnUntraced` for generators (`docs/standards/schema-first.md` binds every schema).
- Every law with no new exception: no override in a `tsconfig`, and no line added to a law's ledger. A law the port
  cannot meet is a question for Benjamin, asked with the ask tool, never a silent ledger line. The two he answered:
  reader files take the csv defaults exemption by name, and the ported folders join the locale laws' English-only
  list. One more, decided by the orchestrator under his delegation: each ported package's own `test/fixtures/**`
  is an `ignorePatterns` entry in `.oxfmtrc.json`, so upstream's conformance fixtures stay byte for byte, but for
  toml-test's `common-17`, whose Windows home-folder path Benjamin had respelled for the private-paths law rather
  than excepted, and one more under the same delegation: public manifest and SBOM contact `email` metadata fields
  in `package-json` (`Person.schema.ts`) and `sbom` (`SbomDocument.ts`) take explicit `secretFieldsSpec.exceptions`
  entries so published metadata stays clear (see Decisions).
- Proof is hosted CI; bun only.

## Acceptance

- [x] The twenty packages exist, each registered as `bun run beep create-package` registers one (workspaces,
      `.fallowrc.jsonc`, root references), and `bun run beep laws fallow-projects` passes.
- [x] No `package.json` of the twenty exports `./*`, `./internal/*` or an `index` key, and
      `bun run beep laws exports` and `bun run beep laws internals` pass.
- [x] `git grep -E '@beep/identity/(packages|Registry|Iri|Term|PnLocal)'` finds nothing, and
      `bun run beep laws identity` passes.
- [x] No package named `@beep/data` and no import of one: `git grep '@beep/data'` finds nothing.
- [x] `bun run beep vendor check` passes with the kit's new entries, each recorded in `vendor.json` by the sync.
- [x] Every upstream test of every ported module is present: the census history lists each test file with its
      ported path, and the hosted CI run of the porting pull request passes them.
- [x] `bun run check:full` passes on the porting pull request's head in hosted CI, with no `tsconfig` override and
      no ledger line added (`git diff origin/main -- '**/ledgers/**'` adds no line).
- [x] The packet's pull request and the porting pull request are merged into `main` through
      `bun run beep pr merge <n> --wait --head <sha>`, and `bun run beep goals done modeling-ports` prints
      `goals/modeling-ports: complete`.

## Decisions

In [the exploration's decisions](../../explorations/ideal-architecture/decisions/):

- [The fourteen modeling packages are owned ports](../../explorations/ideal-architecture/decisions/2026-12-05-the-fourteen-modeling-packages-are-owned-ports.md)
- [Only the files they reach of five more packages](../../explorations/ideal-architecture/decisions/2026-12-05-the-modeling-ports-bring-only-the-files-they-reach-of-five-more-packages.md)
- [@beep/rdf keeps its IRIs and registry itself](../../explorations/ideal-architecture/decisions/2026-12-05-rdf-keeps-its-iris-and-registry-itself.md)
- [Every test of every ported module](../../explorations/ideal-architecture/decisions/2026-12-05-the-modeling-ports-bring-all-their-tests.md)
- [IRI gets its own small package](../../explorations/ideal-architecture/decisions/2026-12-05-iri-gets-its-own-small-package.md), which supersedes the IRI part of the rdf decision
- [The port stays one pull request](../../explorations/ideal-architecture/decisions/2026-12-05-the-modeling-port-stays-one-pull-request.md)
- [Readers take the csv defaults exemption](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-port-readers-take-the-csv-defaults-exemption.md)
- [The modeling libraries stay English](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-libraries-stay-english.md)
- [Ported conformance fixtures skip the formatter](../../explorations/ideal-architecture/decisions/2026-12-09-ported-conformance-fixtures-skip-the-formatter.md)
- [yaml's modification paths tag every segment](../../explorations/ideal-architecture/decisions/2026-12-09-yaml-modification-paths-tag-every-segment.md)
- [yaml's option words take PascalCase](../../explorations/ideal-architecture/decisions/2026-12-09-yaml-option-words-take-pascal-case.md)
- [toml-test's common-17 path is respelled](../../explorations/ideal-architecture/decisions/2026-12-09-toml-fixture-path-respelled.md)
- [Ported guard and TOML errors use their class names](../../explorations/ideal-architecture/decisions/2026-12-09-ported-guard-and-toml-errors-use-their-class-names.md)
- [YAML structured scalar keys use compact JSON](decisions/2026-12-10-yaml-structured-scalar-keys-use-compact-json.md)
- [JSON-LD property value tags only the decoded side](../../explorations/ideal-architecture/decisions/2026-12-10-rdf-jsonld-property-value-tags-decoded-only.md)
- [ProvBundle tags only the decoded side for ProvO](../../explorations/ideal-architecture/decisions/2026-12-10-rdf-prov-bundle-tags-decoded-only.md)
- [Modeling ports lands each package when it is green](../../explorations/ideal-architecture/decisions/2026-12-10-modeling-ports-lands-each-package-when-it-is-green.md), which supersedes the one-pull-request decision
- [Public package.json and SBOM contact emails stay clear](decisions/2026-12-10-public-manifest-and-sbom-contact-emails-stay-clear.md)

From before: [create-package round one](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-one.md),
[exact exports](../../explorations/ideal-architecture/decisions/2026-12-03-exact-exports-holds-where-no-later-decision-gives-pattern-keys.md),
[what an exact-key library does not export lives under internal](../../explorations/ideal-architecture/decisions/2026-12-03-what-an-exact-key-library-does-not-export-lives-under-internal.md),
[a file inside internal is camel case](../../explorations/ideal-architecture/decisions/2026-12-03-a-file-inside-internal-is-named-in-camel-case.md)
and [the vendored schema and utils are patched in the sync](../../explorations/identity/decisions/2026-12-03-the-vendored-schema-and-utils-are-patched-in-the-sync.md).
