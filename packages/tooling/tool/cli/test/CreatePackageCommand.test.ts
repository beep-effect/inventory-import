/**
 * `create-package` refuses a `--layer` or `--kind` outside its closed list before anything runs, naming the values
 * there are, and a refused run writes nothing (goals/create-package, step 1).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import type { Scope } from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import { Repo } from "../src/Repo.service.ts"
import { createPackageCommand } from "../src/commands/CreatePackage/CreatePackage.command.ts"
import { json } from "./support/tree.ts"

const TestLayer = Layer.merge(TestConsole.layer, NodeServices.layer).pipe(Layer.provideMerge(Digest.layerWebCrypto))

const runCreatePackage = Command.runWith(createPackageCommand, { version: "0.0.0" })

// The files under a folder, in order: what a refused run must leave as it found.
const listing = Effect.fn(function* (
  root: string
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const names = yield* Effect.orDie(fs.readDirectory(root, { recursive: true }))
  return A.sort(names, Order.String)
})

layer(TestLayer)((it) => {
  for (const [args, said] of [
    [
      ["pricing", "--family", "context", "--layer", "bogus"],
      'Invalid value for flag --layer: "bogus". Expected: "contract" | "domain" | "host" | "web" | "review" | "library"'
    ],
    [
      ["money", "--family", "foundation", "--kind", "bogus"],
      'Invalid value for flag --kind: "bogus". Expected: "modeling" | "primitive" | "testing" | "typing"'
    ],
    [["pricing", "--family", "bogus"], 'Invalid value for flag --family: "bogus"']
  ] as const) {
    it.effect(
      `refuses ${A.join(args, " ")} and writes nothing`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError,
        Scope | Digest.Digest | Command.Environment
      > {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "create-package-" })
        yield* fs.writeFileString(path.join(root, "package.json"), json({ name: "root", workspaces: ["packages/*"] }))
        const before = yield* listing(root)
        const run = Layer.build(Repo.layer({ cwd: root })).pipe(
          Effect.flatMap((context) => Effect.provideContext(runCreatePackage(args), context)),
          Effect.scoped
        )
        yield* Effect.result(run)
        const errors = yield* TestConsole.errorLines
        const after = yield* listing(root)
        expect(A.join(A.map(errors, String), "\n")).toContain(said)
        expect(after).toStrictEqual(before)
      })
    )
  }
})
