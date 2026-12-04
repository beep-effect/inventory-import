---
type: Note
title: "For beep-effect: where the four vendored packages depart from Effect's internal/ pattern"
description: The text of a note to send to beep-effect. What an audit of inventory-import against Effect's public-surface pattern found in @beep/identity, @beep/schema, @beep/utils and @beep/types as vendored from 27cb31276e3, what beep-effect would change for each, and what needs no change there.
tags: [tooling, dependencies, vendored]
---

# For beep-effect: where the four vendored packages depart from Effect's `internal/` pattern

Not sent. Sending it is Benjamin's
([decision](../explorations/ideal-architecture/decisions/2026-12-03-the-vendored-packages-internals-breaks-go-upstream-as-a-note.md)).
It is step 11 of [goals/public-surface](../goals/public-surface/PLAN.md), written 2026-12-03 from [the
census](../explorations/ideal-architecture/research/06-public-surface-census.md).

At the time of this audit, inventory-import vendored `@beep/identity`, `@beep/schema`, `@beep/utils` and `@beep/types` from beep-effect at
`27cb31276e3` (`bun run beep vendor sync`; each package's `vendor.json`). An audit of every package here against
Effect v4's pattern of a small public surface over a private `internal/` folder (Effect at `685a5aec5a`) read those
four as well. No vendored file was edited. What follows is what the audit found in them, each with what beep-effect
would change. The paths are the same in both repositories. Each was checked again at beep-effect's head,
`48cf5852175`.

The repository now owns its identity package. The findings below describe the upstream snapshot.

## 1. `./index` is reachable

`@beep/identity`, `@beep/utils` and `@beep/types` export `"."`, `"./*": "./src/*.ts"` and `"./internal/*": null`. With
no `"./index": null`, `./*` opens `src/index.ts` a second time: `@beep/utils/index` resolves beside `@beep/utils`.
Effect closes it in every library package:

```json
"./*": "./src/*.ts",
"./internal/*": null,
"./index": null,
"./*/index": null
```

(`packages/effect/package.json:81,100-102`.) Here the sync writes one exact key for each vendored module, so the
second way in shows as a key of its own: `./index` in three packages. `@beep/schema`'s
`"./SchemaUtils/*"` does the same one folder down: `@beep/schema/SchemaUtils/index` resolves beside
`@beep/schema/SchemaUtils`.

**Change:** add `"./index": null` and `"./*/index": null` to the three packages, `"./SchemaUtils/index": null` to
`@beep/schema`, and the first two to what `create-package` writes, which today writes `./*` and
`"./internal/*": null` only. Five places in beep-effect import through the second way in and would change with it:
`schema/test/SchemaUtils.test.ts:2` and `schema/test/LiteralKit.test.ts:10` (`@beep/schema/SchemaUtils/index`), and
three JSDoc examples of `observability/src/server/DevTools.ts` (lines 25, 48, 197: `@beep/utils/index`). Nothing
imports `@beep/identity/index` or `@beep/types/index`. inventory-import's vendored subset names
`SchemaUtils/index` once and would follow.

## 2. `@beep/schema`'s nested `internal/` folder is open

`@beep/schema` exports `"./SchemaUtils/*": "./src/SchemaUtils/*.ts"` and nothing closes
`src/SchemaUtils/internal/`. A pattern's `*` crosses `/`, so this resolves:

```ts
import { staticDescriptorInstaller } from "@beep/schema/SchemaUtils/internal/staticDescriptors"
```

`test/SchemaUtils.test.ts:3` imports it that way. Effect gives every `internal/` folder at any depth its own
`null` entry (`"./http/FindMyWay/internal/*": null`, 19 of them in `packages/effect/package.json:82-100`), and its
tests reach internals by a path of the test tsconfig, never through `exports`. `LiteralKit/internal/` is closed
already, by `"./LiteralKit/*": null`.

`@beep/schema` also has a key onto an internal file: `"./test/Markdown": "./src/internal/test/Markdown.test-kit.ts"`
(`publishConfig` sets it to `null`; the workspace's `exports` leave it open). `test/Markdown.test.ts:3` imports it,
and `TsconfigSync.schemas.ts:227` names it. Effect never points a key at `internal/`; its test helpers sit in
`src/testing/`.

**Change:** add `"./SchemaUtils/internal/*": null`, and import `staticDescriptors` in the test by its relative
path; the generated root `paths` and vitest aliases for `@beep/schema/SchemaUtils/*` follow the new entry, or the
import still resolves under TypeScript and vitest. Move the Markdown test kit out of `internal/`, or reach it by a
path.

## 3. A public module re-exports from `internal/`

`packages/foundation/modeling/utils/src/Struct.ts`:

```ts
import type { PathLookup as InternalPathLookup, PathInput } from "./internal/StructPath.ts";
export { PathInput } from "./internal/StructPath.ts";      // line 40
export type PathLookup = InternalPathLookup;                // line 127
```

`Option.ts:15` takes `PathInput` from the same internal file for the signature of `propFromNullishOr`. Effect never
re-exports from `internal/`: the public module declares the type, and the internal file imports it from there
(`packages/effect/src/internal/core.ts:1-13` imports its types from the public modules).

A second case reaches a public signature without a re-export. `packages/foundation/modeling/identity/src/Id.ts`:

```ts
import * as SchemaStatics from "./internal/schemaStatics.ts";                                  // line 46
export type AnnotatedSchema<Schema extends S.Top> = SchemaStatics.Preserved<Schema>;            // line 907
```

The public type `AnnotatedSchema` is an alias of a type declared in `internal/`, so a reader of the declaration is
sent into the private folder.

Two more are in `@beep/identity`:

- `Registry.ts:78` is `export { RegistryVocab } from "./internal/generated/Registry.data.ts"`. The subset vendored
  here leaves `Registry.ts` out.
- `Id.ts:61` declares `type DefaultVocab = typeof RegistryVocab`, from the same internal file, and `DefaultVocab`
  is the default type argument of exported types (`OntologyKeyOptions` at line 687, and six more).

**Change:** declare `PathInput` and `PathLookup` in `Struct.ts`, and have `internal/StructPath.ts` import them as
types; declare `Preserved` where `AnnotatedSchema` is, or in a public module both files import; have `Id.ts` take
`RegistryVocab` from the public `Registry.ts`, which then declares it or is the one generated public file.

## 4. Folder barrels, and a module with no file of its own

`@beep/schema/LiteralKit` and `@beep/schema/SchemaUtils` are keys onto `src/LiteralKit/index.ts` and
`src/SchemaUtils/index.ts`, hand-written files of `export *`. Most of Effect's barrels are generated (`// @barrel`,
`pnpm codegen`; `AGENTS.md:47-50`), though not all: `packages/effect/src/ui/kit/index.ts` is a hand-written one behind
`./ui/kit`. So the barrel itself is within Effect's practice. What departs is the module's place: a module with
private parts is one file beside its folder: `FindMyWay.ts` and `FindMyWay/internal/`
(`packages/effect/src/http/FindMyWay.ts:7`).

- `LiteralKit` has a module file, `LiteralKit/LiteralKit.schema.ts`, but it sits inside the folder, so the public
  path is the folder's barrel and the two files it passes on (`LiteralKit.schema.ts`, `LiteralKit.errors.ts`) have
  no key of their own.
- `SchemaUtils` has no file named for it at all: the barrel is the module.

272 files of inventory-import import `@beep/schema/LiteralKit` or `@beep/schema/SchemaUtils`.

**Change, if beep-effect holds Effect's form:** `src/LiteralKit.ts` beside `src/LiteralKit/internal/`, and for
`SchemaUtils` either the same or a generated barrel. The public paths `@beep/schema/LiteralKit` and
`@beep/schema/SchemaUtils` stay as they are. For `SchemaUtils` only the generated barrel keeps every importer: one
file beside `internal/` would close the keys under `./SchemaUtils/*`, which 62 files of beep-effect and 33 imports
here use.

## 5. Names inside `internal/`

Effect names an internal file in camelCase for the module it serves (`internal/effect.ts`, `internal/dateTime.ts`).
The vendored internal files are PascalCase: `identity/src/internal/Segment.ts`, `schema/src/internal/SchemaId.ts`,
`utils/src/internal/StructPath.ts`. Across beep-effect, about 765 of 1154 internal files start with a capital.

**Change:** none asked. Whether inventory-import asks camelCase of its own internal files is still open here; this
is listed so the count is known.

## What needs no change

- **The root barrels.** `"."` onto `src/index.ts` in `@beep/identity`, `@beep/utils` and `@beep/types` is Effect's
  own form. inventory-import has no barrel of its own by a decision of its own, and imports each module by its
  path.
- **`export * from "effect/…"`.** Twelve modules of `@beep/utils` (`Array.ts`, `Bool.ts`, `Data.ts`, `DateTime.ts`,
  `Equal.ts`, `Number.ts`, `Option.ts`, `Predicate.ts`, `Record.ts`, `Str.ts`, `Struct.ts`, `Utils.ts`) pass on an
  Effect module whole and add to it. That is the module's purpose, not a barrel.

## Not beep-effect's

The fifth vendored set here, the shadcn registry components and hooks of `@inventory/ui`, comes from the shadcn
registry and not from beep-effect. Its 254 imports of the kit by its own name are the aliases `components.json`
writes, which inventory-import keeps by its own rule. Nothing in it is asked of beep-effect.

## How it was counted

`bun run beep laws internals` in inventory-import reads every workspace's `exports`, every file under `src/` and
`test/` and each file's imports, and resolves an export key as Node does. Its lines for these packages end
`(vendored)`. The two resolutions in sections 1 and 2 were also run with Node's own resolver in beep-effect at
`48cf5852175`: `@beep/utils/index`, `@beep/schema/SchemaUtils/index` and
`@beep/schema/SchemaUtils/internal/staticDescriptors` resolve;
`@beep/schema/LiteralKit/internal/builders`, `@beep/schema/internal/SchemaId` and `@beep/identity/internal/Segment`
give `ERR_PACKAGE_PATH_NOT_EXPORTED`.
