import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { Project } from "ts-morph"

import { join } from "@beep/utils/Path"

const root = join(import.meta.dirname, "..", "..", "..")

// Why TS1470 ("import.meta ... CommonJS output") appears on a few files: TypeScript 6 under ts-morph gives a flagged
// file and an unflagged one of the same project no module format at all, and a file with none is read as CommonJS.
describe("node format", () => {
  it(
    "gives a flagged and an unflagged file no module format, and flags only the one that uses import.meta",
    () => {
      const project = new Project({ tsConfigFilePath: join(root, "packages/tooling/tool/cli/tsconfig.json") })
      const program = project.getProgram().compilerObject
      const flaggedFile = "packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts"
      const otherFile = "packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts"
      const format = (file: string) => {
        const source = program.getSourceFile(join(root, file))
        if (source === undefined) return "absent"
        return source.impliedNodeFormat === undefined ? "none" : String(source.impliedNodeFormat)
      }
      const codes = (file: string) =>
        A.map(program.getSemanticDiagnostics(program.getSourceFile(join(root, file))), (diagnostic) => diagnostic.code)
      expect(format(flaggedFile)).toBe("none")
      expect(format(otherFile)).toBe("none")
      expect(codes(flaggedFile)).toContain(1470)
      expect(codes(otherFile)).not.toContain(1470)
    },
    10 * 60_000
  )
})
