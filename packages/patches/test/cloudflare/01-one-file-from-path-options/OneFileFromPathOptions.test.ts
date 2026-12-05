/**
 * The test of `cloudflare/01-one-file-from-path-options.patch`. Without the patch the Cloudflare SDK's
 * `_shims/index.d.ts` declares the type `FileFromPathOptions` twice, and TypeScript's binder reports "Duplicate
 * identifier 'FileFromPathOptions'." (TS2300) at each of the two. Those are the diagnostics fallow's type-aware pass
 * stops on, in every project whose files reach wrangler's types.
 *
 * @packageDocumentation
 */

import { createRequire } from "node:module"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { API } from "typescript/unstable/sync"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

/** TypeScript's code for a name declared twice in one scope. */
const duplicateIdentifier = 2300

/** The project that holds the shims and nothing else, written as its tsconfig.json. */
const ShimsProject = S.fromJsonString(
  S.Struct({ files: S.Array(S.String), compilerOptions: S.Struct({ noEmit: S.Boolean }) })
).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

layer(NodeServices.layer)("the Cloudflare SDK's file shims, read by TypeScript's binder", (it) => {
  it.effect(
    "declare FileFromPathOptions once, so the binder reports no duplicate",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      // The package node finds from here: the installed one, or the copy `beep patches prove` puts beside this file.
      const shims = path.join(path.dirname(createRequire(import.meta.url).resolve("cloudflare")), "_shims/index.d.ts")
      const dir = yield* fs.makeTempDirectoryScoped()
      const config = path.join(dir, "tsconfig.json")
      const written = yield* ShimsProject.encodeEffect({ files: [shims], compilerOptions: { noEmit: true } })
      yield* fs.writeFileString(config, written)
      const api = yield* Effect.acquireRelease(
        Effect.sync(() => new API({ cwd: dir })),
        (opened) => Effect.sync(() => opened.close())
      )
      const project = api.updateSnapshot({ openProjects: [config] }).getProject(config)
      assertDefined(project)
      const duplicates = A.filter(
        project.program.getBindDiagnostics(),
        (diagnostic) => diagnostic.fileName === shims && diagnostic.code === duplicateIdentifier
      )
      expect(A.map(duplicates, (diagnostic) => diagnostic.text)).toEqual([])
    }),
    30_000
  )
})
