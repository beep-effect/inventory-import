/**
 * The test of `alchemy-domain/07-a-receipts-commits-are-at-least.patch`. Without the patch a receipt's `commits` (the
 * schema `Commit`, `sig?: string | undefined`) are not the library's own `AtLeast` (`sig?: string`) where optional keys
 * are exact, so a read handed them is a type error (TS2375) for a call that works. With the patch they are.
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

/** The project of the one file that hands a receipt's writes to a read, written as its tsconfig.json. */
const ProbeProject = S.fromJsonString(
  S.Struct({
    files: S.Array(S.String),
    compilerOptions: S.Struct({
      noEmit: S.Boolean,
      strict: S.Boolean,
      exactOptionalPropertyTypes: S.Boolean,
      skipLibCheck: S.Boolean,
      module: S.String,
      types: S.Array(S.String)
    })
  })
).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

layer(NodeServices.layer)("a command's receipt, handed back to a read", (it) => {
  it.effect(
    "names writes a read takes as atLeast, where optional keys are exact",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const require = createRequire(import.meta.url)
      // The package node finds from here: the installed one, or the copy `beep patches prove` puts beside this file.
      const domain = path.dirname(require.resolve("@alchemy.run/domain/package.json"))
      const dir = yield* fs.makeTempDirectoryScoped()
      const probe = path.join(dir, "probe.ts")
      yield* fs.writeFileString(
        probe,
        A.join(
          [
            `import type { Commit } from "${path.join(domain, "lib", "Command.js")}"`,
            `import type { AtLeastInput } from "${path.join(domain, "lib", "Query.js")}"`,
            "export const atLeast = (commits: ReadonlyArray<Commit>): AtLeastInput => commits",
            ""
          ],
          "\n"
        )
      )
      const config = path.join(dir, "tsconfig.json")
      const written = yield* ProbeProject.encodeEffect({
        files: [probe],
        compilerOptions: {
          noEmit: true,
          strict: true,
          exactOptionalPropertyTypes: true,
          skipLibCheck: true,
          module: "nodenext",
          types: []
        }
      })
      yield* fs.writeFileString(config, written)
      const api = yield* Effect.acquireRelease(
        Effect.sync(() => new API({ cwd: dir })),
        (opened) => Effect.sync(() => opened.close())
      )
      const project = api.updateSnapshot({ openProjects: [config] }).getProject(config)
      assertDefined(project)
      const errors = A.filter(project.program.getSemanticDiagnostics(), (diagnostic) => diagnostic.fileName === probe)
      expect(A.map(errors, (diagnostic) => diagnostic.text)).toEqual([])
    }),
    30_000
  )
})
