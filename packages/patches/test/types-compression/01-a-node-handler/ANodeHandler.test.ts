/**
 * The test of `types-compression/01-a-node-handler.patch`. Without the patch `@types/compression` says the middleware
 * is Express's `RequestHandler`, whose request and response carry Express's own members, so handing it to a server
 * that gives it Node's request and response (Vite's Connect, in `apps/inventory/vite.config.ts`) is a type error
 * (TS2345) though the middleware reads nothing of Express's. With the patch it is a handler of Node's request and
 * response, which Express's handlers are too.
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

/** The project of the one file that hands the middleware to a Node handler, written as its tsconfig.json. */
const HandlerProject = S.fromJsonString(
  S.Struct({
    files: S.Array(S.String),
    compilerOptions: S.Struct({
      noEmit: S.Boolean,
      strict: S.Boolean,
      esModuleInterop: S.Boolean,
      module: S.String,
      types: S.Array(S.String),
      typeRoots: S.Array(S.String)
    })
  })
).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

layer(NodeServices.layer)("compression's middleware, as its typings say it", (it) => {
  it.effect(
    "is a handler of Node's request and response, so a Connect server takes it with no claim",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const require = createRequire(import.meta.url)
      // The typings node finds from here: the installed ones, or the copy `beep patches prove` puts beside this file.
      const typings = path.dirname(require.resolve("@types/compression/package.json"))
      const typeRoots = path.dirname(path.dirname(require.resolve("@types/node/package.json")))
      const dir = yield* fs.makeTempDirectoryScoped()
      const probe = path.join(dir, "probe.ts")
      yield* fs.writeFileString(
        probe,
        A.join(
          [
            'import type { IncomingMessage, ServerResponse } from "node:http"',
            `import compression from "${path.join(typings, "index.js")}"`,
            "type Handle = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void",
            "export const use = (handle: Handle): Handle => handle",
            "export const used = use(compression())",
            ""
          ],
          "\n"
        )
      )
      const config = path.join(dir, "tsconfig.json")
      const written = yield* HandlerProject.encodeEffect({
        files: [probe],
        compilerOptions: {
          noEmit: true,
          strict: true,
          esModuleInterop: true,
          module: "nodenext",
          types: ["node"],
          typeRoots: [typeRoots]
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
