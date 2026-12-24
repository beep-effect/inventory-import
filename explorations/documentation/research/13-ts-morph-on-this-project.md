---
type: Research
title: "ts-morph on this project: can TypeScript 6 read a TypeScript 7 workspace"
description: "A probe of ts-morph 28.0.0 (TypeScript 6.0.2) over every own source file of every package under packages/ and apps/, the kit's hashed files left out: all 1,540 files load and are read, with 9,404 exports, their doc blocks, 3,644 call signatures (every one of 435 exported duals has two or more), and 171 links of which 170 are read to their declaration, 5 of them through an import alias; the only errors are 10 TS1470 on 9 files, because ts-morph gives every file no module format."
---

# ts-morph on this project

First run on 2026-12-03 in the worktree `.claude/worktrees/doc-standard-3` at `d7a33b60`, and run again the same day on
the branch `doc-standard/step-3-model-schema` (its commit `4cb47e6b` with the review's fixes, which add one file,
`DocModel.schema.ts`), after a review found that the first run counted a link as resolved when the checker gave its
name any symbol at all. The figures below are the second run's. It was for step 3 of
[doc-standard](../../../goals/doc-standard/PLAN.md). The brief's first rabbit hole asked whether ts-morph 28, which
bundles TypeScript 6 and is already a dependency of the CLI (`SchemaIndexExtract.task.ts` uses it on `effect`'s own
sources), reads every file of this project, which type-checks with tsgo (TypeScript 7). The goal stops if it cannot.

**It can.** Every file was loaded and read; nothing failed. The extractor of step 4 can be built on ts-morph as the
brief sketched.

## How it was run

The probe is the scratch experiment `scratchpad/experiments/ts-morph-probe/` (`bun run scratch:test ts-morph-probe`;
its result is written to the experiment's git-ignored `.state/result.json`). For each folder under `packages/` and
`apps/` with a `package.json` and a `tsconfig.json` (34; `packages/patches` has no TypeScript project and no source),
it takes the files git tracks under a `src/` folder ending `.ts` or `.tsx`, not `.d.ts`, leaves out every file a
`vendor.json` lists (the kit's hashed files, 95 entries across four kit packages) and a nested package's files (the
app's CLI is its own package). It opens the package's `tsconfig.json` with `new Project({ tsConfigFilePath })`, and,
when a file is not in that program, each project the config references in turn (the app's `tsconfig.json` is a list
of seven references). For each file it reads:

- the exports, by `getExportedDeclarations()`, keeping a declaration only when it is in the file itself (a
  re-export is counted where it is declared);
- whether each export has a doc block (`getJsDocs()`; on a `const`, the block of its variable statement);
- the call signatures of each export's type, and whether each signature's declaration carries a block of its own;
- for each `export const x = dual(...)`, whether its type has two or more call signatures;
- every `{@link X}`, `{@linkcode X}` and `{@linkplain X}` in the file's doc blocks, and the name of every `@see` tag,
  read to the declaration it means: `getSymbolAtLocation` on the name, then, when that symbol is an import alias
  (`SymbolFlags.Alias`), `getAliasedSymbol`, then the first of `getDeclarations()`; the declaration's file is recorded,
  and a link is counted as resolved only when a declaration is found;
- the type-checker's errors on the file (`getPreEmitDiagnostics`, category error).

## What it found

| Measure | Count |
| --- | --- |
| TypeScript in ts-morph | 6.0.2 (ts-morph 28.0.0) |
| Packages with a TypeScript project | 34 |
| Projects opened (references included) | 37 |
| Own source files | 1,540 |
| Files read | 1,540 |
| Files that failed to load or read | **0** |
| Files in no project of their package | **0** |
| Exports | 9,404 |
| Exports with a doc block | 8,400 (89.3%) |
| Exports with two or more call signatures | 454 |
| Call signatures on exports | 3,644 |
| Call signatures with a block of their own | 156 |
| Exported `dual(...)` consts | 435 |
| Of those, with two or more call signatures | **435** |
| Links (`{@link}` and `@see` names) | 171 |
| Links read to a declaration | 170 |
| Of those, through an import alias (`getAliasedSymbol`) | 5 |
| Of those, declared in another file of the repository | 5 (the same five) |
| Of those, declared in a dependency | 0 |
| Names with a symbol but no declaration | 0 |
| Names with no symbol | 1 |
| Errors from the type-checker | 10, on 9 files, all TS1470 |
| Time, all packages, one process | 167.6 s and 172.3 s (first runs); 140.4 s (this run) |

The 171 links match a text count: `git grep -o '{@link(code|plain)? '` over the same files (whole kit packages left
out) finds 170, and the 171st is the `@see` of `packages/foundation/ui-system/ui/src/components/tour.tsx:122`. That
one is the only link that does not resolve, and it is not a link: it is `@see https://github.com/...`, which
TypeScript parses as a name reference to `https`. Effect's checker reports the same case as `url-link`.

The symbol at a link's name is not always the declaration. For a name the file imports, it is the import alias, whose
declaration is the `ImportSpecifier` in the same file: `{@link RdfVocab}` in
`packages/foundation/modeling/vocabulary/src/Model.schema.ts` gives an alias symbol declared in that file, and only
`getAliasedSymbol` reaches the `const` in `src/Rdf.vocab.ts`. Five of the 170 links are such (`RdfVocab`;
`EFFECT_MODULE_TABLES` in `EffectIdioms.task.ts`; `jsDocSummary` in `EffectIdiomsExtract.task.ts`;
`isSchemaIdiomHintPath` and `idiomHookOutput` in `SchemaIdiomsHook.task.ts`), and each is declared in another file;
the other 165 name a declaration of their own file. So the extractor of step 4 follows an alias before it fills
`DocLinkSymbol` (the declaration's file and stretch) and looks up `Resolved.apiId`; read without that step, those five
would name the import line. The probe records the declaration's file, not its stretch, and does not map it to a
record's id: that is the extractor's work.

The dual count says the type-checker reads a dual's type, not `any`: had a package's import of `@beep/utils` or
`effect/Function` failed, `dual(...)` would type as `any` with no call signature. The text count of `= dual(` lines
in the same `src` folders is 1,504; the other 1,069 are not exported consts (statics on a class, a `dual` local to a
file, a member of an object).

## The one error: TS1470 on nine files

```
TS1470: The 'import.meta' meta-property is not allowed in files which will build into CommonJS output.
```

| File | Project |
| --- | --- |
| `apps/inventory/cli/src/App.service.ts` | `apps/inventory/cli/tsconfig.json` |
| `apps/inventory/cli/src/commands/Parity/Record.command.ts` | `apps/inventory/cli/tsconfig.json` |
| `apps/model/src/ModelWorker.main.ts` | `apps/model/tsconfig.json` |
| `packages/drivers/d1/src/D1.test-layer.ts` | `packages/drivers/d1/tsconfig.json` |
| `packages/infra/src/Inventory.stack.ts` | `packages/infra/tsconfig.json` |
| `packages/infra/src/InventoryLocal.stack.ts` (2) | `packages/infra/tsconfig.json` |
| `packages/infra/src/OpReferences.stack.ts` | `packages/infra/tsconfig.json` |
| `packages/ontology/src/commands/Write.command.ts` | `packages/ontology/tsconfig.json` |
| `packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts` | `packages/tooling/tool/cli/tsconfig.json` |

Each package says `"type": "module"`, and tsgo raises no such error. A second test of the experiment
(`NodeFormat.test.ts`) reads the module format TypeScript 6 gives a file in the CLI's program, and fails unless
`impliedNodeFormat` is `undefined` for `Hook.task.ts` and for an unflagged file alike, and TS1470 is on the first only. So ts-morph's host gives every file no module format,
and under `module: NodeNext` a file with no format is taken as CommonJS. Only a file that uses `import.meta` in code
says so. The other 47 files that mention `import.meta` were not read one by one; the two looked at use it only in a
string (`CreatePackage.rules.ts`) or sit in a project with another `module` setting (the app's browser project).

It does not touch what the extractor reads. Exports, blocks, signatures and links are read from the syntax tree and
the checker's symbols, and those nine files were read in full like the rest. The extractor should leave TS1470 out
of what it reports, or give each source file its format from its `package.json` (not tried).

**With ts-morph 29.1.0 (2026-12-23) the error is gone from the CLI's program.** Its document registry
(`@ts-morph/common` 0.30.0, `#resolveImpliedNodeFormat`) asks TypeScript for the format of each file, which reads the
nearest `package.json`; 28.0.0 left the format out. `Hook.task.ts` and `CreatePackage.rules.ts` now have the format
`ESNext` and neither has TS1470, which `NodeFormat.test.ts` holds. The other eight files were not read one by one.

## What this does not show

- A link's **record**: the probe reads the declaration's file, not its stretch, and finds no record id for it; a link
  to a re-export or to a member (`{@link X.y}`) was not looked at apart, since none of the five aliases is one.
- That ts-morph reads a **test** file: only `src/` was probed, since only exports are documented.
- Overload **blocks**: the 156 signatures with a block of their own are counted, not read; which of them are a dual's
  is not split out. Under the decision on duals, today's count of a dual's overload with its own block is expected
  to be near zero.
- Whether TypeScript 6 and tsgo agree on every **type**: the probe compared nothing with tsgo but its error count (no
  error but TS1470). A signature printed by TypeScript 6 may differ in text from what tsgo would print.
- **Twins** (`type X` beside `const X`) and **annotations**: not read here; the export count holds a value and its
  twin as two exports.
- **Cost**: 140 s to 172 s for all 34 packages in one process, about 90 to 110 ms a file with the error check. The extractor of
  step 4 runs per package, and the check of errors may be left out; neither was timed.

## Reproduce

```sh
bun run scratch:test ts-morph-probe
# writes scratchpad/experiments/ts-morph-probe/.state/result.json: counts per file, the errors, the unresolved links
# and each resolved link's declaration file; the test fails if a file fails, a dual has one signature, a name other
# than tour.tsx's `https` resolves to nothing, or `{@link RdfVocab}` is not read to Rdf.vocab.ts
```
