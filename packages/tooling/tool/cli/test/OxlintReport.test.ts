/**
 * The one reader of oxlint's JSON report: a finding's file is a path from the root, whether oxlint wrote it so, as
 * an absolute path or as a `file://` address (what it writes in a JetBrains terminal).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { Repo } from "../src/Repo.service.ts"
import { fromRoot, oxlintReport } from "../src/commands/Laws/internal/oxlintReport.ts"
import { inTree, json } from "./support/tree.ts"

/** A report of one finding in `filename`, as oxlint writes it. */
const reportOf = (filename: string) =>
  json({
    diagnostics: [
      {
        message: "an export that is not a component",
        code: "eslint-plugin-react(only-export-components)",
        severity: "error",
        filename,
        labels: [{ span: { offset: 40, length: 5, line: 3, column: 14 } }]
      }
    ],
    number_of_files: 1,
    number_of_rules: 1
  })

describe("oxlint's report", () => {
  it.effect(
    "gives a finding's file from the root, however the report names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const files = (filename: string) =>
        Effect.map(S.decodeEffect(oxlintReport("/work/repo"))(reportOf(filename)), (report) =>
          A.map(report.diagnostics, (found) => found.filename)
        )
      const asHanded = yield* files("packages/review/src/Panel.tsx")
      const absolute = yield* files("/work/repo/packages/review/src/Panel.tsx")
      const address = yield* files("file:///work/repo/packages/review/src/Panel.tsx")
      expect([asHanded, absolute, address]).toEqual(A.replicate(["packages/review/src/Panel.tsx"], 3))
    })
  )

  it("reads an address's escapes, and keeps a path outside the root and a broken escape as they are", () => {
    const read = fromRoot("/work/repo")
    expect(read("file:///work/repo/packages/a%20b/x.ts")).toBe("packages/a b/x.ts")
    expect(read("file:///work/repository/x.ts")).toBe("/work/repository/x.ts")
    expect(read("file:///work/repo/100%.ts")).toBe("100%.ts")
  })

  // The laws' own tests set this variable to have the real oxlint hand them addresses. If a later oxlint stops
  // answering to it, this fails, and those tests need another way to be fed one.
  it.effect("the installed oxlint writes file:// addresses when TERMINAL_EMULATOR is set", () =>
    inTree(
      { "x.ts": "debugger\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const oxlint = repo.resolve(import.meta.dirname, "../../../../..", "node_modules/.bin/oxlint")
        const answer = yield* repo.run(oxlint, ["--format", "json", "x.ts"], {
          env: R.singleton("TERMINAL_EMULATOR", "JetBrains-JediTerm")
        })
        expect(answer.stdout).toContain('"filename": "file://')
        const report = yield* S.decodeEffect(oxlintReport(repo.root))(answer.stdout)
        expect(A.map(report.diagnostics, (found) => found.filename)).toEqual(["x.ts"])
      })
    )
  )
})
