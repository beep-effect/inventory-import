---
type: Standard
title: Imports
description: How every file's imports are ordered, which path reaches which file, and how React and the app's alias are written; Benjamin's rules of 2026-11-29, each with the check that holds it.
tags: [engineering, imports]
status: stable
reach: offered to beep-effect
---

My rules, 2026-11-29 (decision log: `explorations/ideal-architecture/DECISIONS.md`, "import organization", rounds
one to six, and round seven in its `decisions/` folder; the work is `goals/import-organization`). A reader sees what a file depends on, layer by layer, before
reading a line of it, and a path says whether it stays inside its package. The Effect rules (one path, one name) are
[effect-imports.md](effect-imports.md), EI-1 to EI-5; these sit beside them. Every rule's check is built, and the goal
closed on 2026-11-29. IM-9 came later, from its own decision (`explorations/ideal-architecture/decisions/`,
2026-11-29, a UI package exports one pattern key per kind), and its work is `goals/ui-grammar`.

## IM-1. Imports come in layers

oxfmt's `sortImports` orders every import block in seven layers, a blank line between each, each sorted by its path
with case counting:

1. Node and the platform: `node:*`, `cloudflare:*`, `bun:*`
2. Effect: `effect`, `effect/*`, `@effect/*`
3. Every other package, `@alchemy.run` among them
4. The kit: `@beep/*`
5. The contexts and the app's packages: `@inventory/*`
6. The app's own alias: `@/*`
7. Relative paths: `../` then `./`

Side-effect imports (`import "./index.css"`) come last and are never reordered among themselves. A type import sits
beside the value import of the same module. Because case counts, an Effect module comes before a folder of modules:

```ts
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"
import * as SqlClient from "effect/sql/SqlClient"

import * as Domain from "@alchemy.run/domain"

import { D1 } from "@beep/d1/D1"

import { Field } from "@inventory/catalog-contract/values/Field.value"
import { Member } from "@inventory/kernel/Member"

import { columnsOf } from "./internal/importColumns.ts"
```

The layers read top to bottom are the dependency direction `laws boundaries` holds. oxfmt is pinned exactly in the
root catalog (`"oxfmt": "0.80.0"`), so the order changes only in a pull request that upgrades it, and the Edit/Write
hook (`bun run beep hook edit`) formats each file an agent writes before its laws judge it (`bun run beep laws
format-hook` formats one file the same way, for a checkout that still calls it). The layers are `sortImports` in `.oxfmtrc.json`.
The check is part of `bun run check` (`bun run beep laws format`); `bun run format` repairs it.

Check: `bun run beep laws format`

## IM-2. A blank line after the module header

The JSDoc header of a module ([idioms.md](idioms.md), ID-2) is followed by a blank line before the first import.
oxfmt keeps a comment with the import under it, so a header with no blank line moves down when its first import
does. The law (`module-headers:check`) names the header's last line.

Check: `bun run beep laws module-headers`

## IM-3. The names in braces are sorted

`import { MemberId, OrganizationId } from "@inventory/kernel/Ids"`, case first, as the lines are. oxlint's
`sort-imports` (`ignoreDeclarationSort`: the lines are IM-1's) in `.oxlintrc.sort-imports.jsonc` holds it
(`bun run beep laws sort-imports`; `bun run beep laws sort-imports --fix` repairs it), part of `bun run check`. A comment inside the
braces stops `--fix`, which then leaves the import for a person. oxfmt's `sortImports` orders the lines and leaves the names in braces alone.
`test/SortImports.test.ts` of the repository's CLI runs the profile on `{ OrganizationId, MemberId }`.

Check: `bun run beep laws sort-imports`

## IM-4. A test imports its package by name

A test imports what its package exports by the package's name, so it proves the exports a consumer reads:

```ts
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
```

A file the package does not export (`src/**/internal/`, and in a UI package any file its `exports` leaves out: there
`src/internal/` holds `identity.ts` and nothing else, and `laws block-files` refuses any other file there) is imported by its relative path,
and so is an app's `src`, which exports nothing; `apps/model` alone keeps the keys another workspace reads
([internals.md](internals.md) PS-1). `bun run beep laws imports --write` writes the name.

Modules import the package composer by relative path from `src/internal/identity.ts`.

Check: `bun run beep laws imports`

## IM-5. Inside a package, a relative path

A file of a package's `src` reaches another file of the same package by a relative path, never by the package's own
name; the name is for its consumers and its tests. The kit's components and hooks of `@inventory/ui`
(`src/components/`, `src/hooks/`) keep reaching each other by the package's name
(`@inventory/ui/components/button`), which the law lets them do. `bun run beep laws imports --write` writes the path.

Check: `bun run beep laws imports`

## IM-6. No relative path leaves its package

A relative path never climbs out of the package it is written in into another one. What another package's file offers
comes through that package's exports, by its name: the gallery imports `@inventory/review/fixtures/jobs`, which the
package exports from its `test/fixtures/`. A file no package owns (the root's `vitest.shared.ts`, a document of
`docs/` or `explorations/` read as text with `?raw`) has no name to be imported by and keeps its path (round seven).

Check: `bun run beep laws boundaries`

## IM-7. React and react-dom are imported whole

```ts
import * as React from "react"
import type * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import * as ReactDOMServer from "react-dom/server"
import * as ReactDOMStatic from "react-dom/static"
```

written `React.lazy`, `React.ReactNode`, `ReactDOMClient.createRoot`: one module, one name, as EI-1 holds for Effect and as the kit's components
write it. `bun run beep laws imports --write` writes each use through the module's name. The hooks the
atoms rule refuses are refused where they are used, `React.useEffect` and a hook taken out of `React` by
destructuring, by `no-restricted-properties` in `.oxlintrc.atoms.jsonc` (round seven); an exception says why on the
line above the use.

Check: `bun run beep laws imports`

## IM-8. In the app, `@/` when an import leaves its folder

In the app's web code (`apps/inventory/src/web`), an import that leaves its own folder is written from `@/` (the
app's `tsconfig.json` path), with no extension, as a package path is written (`@/Runtime/Api.runtime`);
a file beside it is `./`, with its extension. A path below its folder may be written either way.
`bun run beep laws imports --write` writes the path.

Check: `bun run beep laws imports`

## IM-9. A UI package exports one pattern key for each kind it opens

What a UI package offers another is opened by kind, never file by file: one key for each kind its layer opens, as a
domain and a contract do (`"./*.port": "./src/*.port.ts"`), with the extension of the kind's files:

```json
"./*.component": "./src/*.component.tsx"
```

An import then names the file by its path under `src` and its kind: `@inventory/catalog-web/Notices/KeptNotices.component`.
Which kinds a layer opens is the registry's `exportedBy` (`Kinds.schema.ts`); a slice's web package may open screen,
component, atoms, runtime, rules, data and state, each only once another package reads a file of that kind
(explorations/ideal-architecture, 2026-11-30), and value and browser too since step 11 of goals/ui-grammar, where the
app reads access-web's `SessionView` and its sign-in and storage calls (explorations/module-taxonomy, 2026-12-02);
the client,
the review region, the kit and the form package each open the kinds other packages read of them, counted at each
one's step (the same log, 2026-11-30; the kit and the form package at step 8 of goals/ui-grammar, the client at
step 9: atoms, runtime, rules, browser and schema; the review region at step 10: value, rules, component, data, atoms,
hook and browser). A key that names one
file stays only where a decision names it (the kit's stylesheets and `StorageTwin`, the client's `TestWorld`, the test fixtures of catalog-web
and review, the kit's vendored components and hooks) or where the package's `ledgers/pattern-keys.json` lists it
today. `laws pattern-keys` holds a UI package's keys; `laws boundaries` holds a domain's and a contract's.

Check: `bun run beep laws pattern-keys`, `bun run beep laws boundaries`
