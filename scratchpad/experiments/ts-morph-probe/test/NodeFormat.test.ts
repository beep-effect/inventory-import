import { expect, layer } from "@effect/vitest"
import { assertDefined, assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import { Project } from "ts-morph"

// Why TS1470 ("import.meta ... CommonJS output") appears on a few files: TypeScript 6 under ts-morph gives a flagged
// file and an unflagged one of the same project no module format at all, and a file with none is read as CommonJS.
layer(Path.layer)("node format", (it) => {
  it.effect(
    "gives a flagged and an unflagged file no module format, and flags only the one that uses import.meta",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { join } = yield* Path.Path
      const root = join(import.meta.dirname, "..", "..", "..", "..")
      const project = new Project({ tsConfigFilePath: join(root, "packages/tooling/tool/cli/tsconfig.json") })
      const program = project.getProgram().compilerObject
      const flaggedFile = "packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts"
      const otherFile = "packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts"
      const flagged = program.getSourceFile(join(root, flaggedFile))
      const unflagged = program.getSourceFile(join(root, otherFile))
      assertDefined(flagged)
      assertDefined(unflagged)
      assertNone(O.fromUndefinedOr(flagged.impliedNodeFormat))
      assertNone(O.fromUndefinedOr(unflagged.impliedNodeFormat))
      const codes = (source: NonNullable<typeof flagged>) =>
        A.map(program.getSemanticDiagnostics(source), (diagnostic) => diagnostic.code)
      expect(codes(flagged)).toContain(1470)
      expect(codes(unflagged)).not.toContain(1470)
    }),
    { timeout: 10 * 60_000 }
  )
})
