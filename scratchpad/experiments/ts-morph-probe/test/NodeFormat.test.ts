import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Path from "effect/Path"

import { Project, ts } from "ts-morph"

// TS1470 ("import.meta ... CommonJS output") is raised on a file read as CommonJS, and a file with no module format is
// read so. ts-morph takes the format from the nearest package.json, so a file of an ES module package has no TS1470.
layer(Path.layer)("node format", (it) => {
  it.effect(
    "reads the files of an ES module package as ES modules, so import.meta is allowed in them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { join } = yield* Path.Path
      const root = join(import.meta.dirname, "..", "..", "..", "..")
      const project = new Project({ tsConfigFilePath: join(root, "packages/tooling/tool/cli/tsconfig.json") })
      const program = project.getProgram().compilerObject
      const importMetaFile = "packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts"
      const otherFile = "packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts"
      const usesImportMeta = program.getSourceFile(join(root, importMetaFile))
      const other = program.getSourceFile(join(root, otherFile))
      assertDefined(usesImportMeta)
      assertDefined(other)
      expect(usesImportMeta.impliedNodeFormat).toBe(ts.ModuleKind.ESNext)
      expect(other.impliedNodeFormat).toBe(ts.ModuleKind.ESNext)
      const codes = (source: NonNullable<typeof usesImportMeta>) =>
        A.map(program.getSemanticDiagnostics(source), (diagnostic) => diagnostic.code)
      expect(codes(usesImportMeta)).not.toContain(1470)
      expect(codes(other)).not.toContain(1470)
    }),
    { timeout: 10 * 60_000 }
  )
})
