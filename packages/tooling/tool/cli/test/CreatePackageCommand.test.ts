/**
 * `create-package` refuses a `--layer` or `--kind` outside its closed list before anything runs, naming the values
 * there are, and a `--module` missing for a package with module folders, given to any other, one laws module-folders
 * would refuse, or one too long to name the module's data file; a refused run writes nothing.
 *
 * **Details**
 *
 * decision: 2026-11-30-create-package-names-a-new-module-packages-first-module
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
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import type { Scope } from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import { Repo } from "../src/Repo.service.ts"
import { createPackageCommand } from "../src/commands/CreatePackage/CreatePackage.command.ts"
import { json } from "./support/tree.ts"

const TestLayer = Layer.merge(TestConsole.layer, NodeServices.layer).pipe(Layer.provideMerge(Digest.layerWebCrypto))

const runCreatePackage = Command.runWith(createPackageCommand, { version: "0.0.0" })

// A module name the law accepts whose data file's name, `<Module>.data.ts`, is longer than a file name may be.
const tooLong = Str.repeat(248)("A")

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
    [["stripe", "--family", "drivers"], "--description"],
    [["stripe", "--family", "drivers", "--description", "   "], "--description"],
    [
      ["pricing", "--family", "context", "--layer", "bogus"],
      'Invalid value for flag --layer: "bogus". Expected: "contract" | "domain" | "host" | "local" | "web" | "review" | "library"'
    ],
    [
      ["money", "--family", "foundation", "--kind", "bogus"],
      'Invalid value for flag --kind: "bogus". Expected: "browser" | "capability" | "modeling" | "primitive" | "testing" | "typing"'
    ],
    [["pricing", "--family", "bogus"], 'Invalid value for flag --family: "bogus"'],
    [
      ["pricing", "--family", "context", "--layer", "web"],
      "--family context --layer web makes a package with module folders, so it needs --module"
    ],
    [
      ["charts", "--family", "ui-system", "--layer", "review", "--module", "Charts/Bars"],
      '--module "Charts/Bars" cannot name a module\'s folder, and laws module-folders would refuse it in beep.modules'
    ],
    [["a-b-c-d-e", "--family", "drivers", "--module", "Stripe"], "--family drivers takes no --module (Stripe)"],
    [
      ["pricing", "--family", "context", "--layer", "web", "--module", tooLong],
      `--module "${tooLong}" is too long for the module's first file`
    ]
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
          Effect.flatMap((context) =>
            Effect.provideContext(
              runCreatePackage(args[0] === "stripe" ? args : [...args, "--description", "Calculate prices."]),
              context
            )
          ),
          Effect.scoped
        )
        // A flag outside its list is said on the console; a request the command refuses fails with its sentence.
        const result = yield* Effect.result(run)
        const refused = Result.match(result, {
          onSuccess: () => "",
          onFailure: (error) => (P.hasProperty(error, "message") ? String(error.message) : String(error))
        })
        const errors = yield* TestConsole.errorLines
        const after = yield* listing(root)
        expect(A.join(A.append(A.map(errors, String), refused), "\n")).toContain(said)
        expect(after).toStrictEqual(before)
      })
    )
  }
})
