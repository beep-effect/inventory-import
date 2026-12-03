import { describe, expect, it } from "@effect/vitest"
import { join } from "node:path"
import { Project, ts } from "ts-morph"

const root = join(import.meta.dirname, "..", "..", "..")

// Why TS1470 ("import.meta ... CommonJS output") appears on a few files: which module format TypeScript 6 gives a
// flagged file and an unflagged one of the same project.
describe("node format", () => {
  it(
    "reads the implied module format of a flagged and an unflagged file",
    () => {
      const project = new Project({ tsConfigFilePath: join(root, "packages/tooling/tool/cli/tsconfig.json") })
      const program = project.getProgram().compilerObject
      const format = (file: string) => {
        const source = program.getSourceFile(join(root, file))
        return source === undefined ? "absent" : String(source.impliedNodeFormat === ts.ModuleKind.ESNext ? "esm" : source.impliedNodeFormat)
      }
      const flagged = format("packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts")
      const other = format("packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts")
      const diagnostics = program
        .getSemanticDiagnostics(program.getSourceFile(join(root, "packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts")))
        .map((d) => `${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)
      console.log(JSON.stringify({ flagged, other, diagnostics }))
      expect(flagged).not.toBe("absent")
    },
    10 * 60_000
  )
})
