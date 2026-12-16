/**
 * A glossary migration preserves each complete entry and the page derives both directions of a term relation.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"

import { Repo } from "../src/Repo.service.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { glossaryHeader, glossaryPage, tradeEntries, tradeTermFile } from "../src/commands/Docs/Glossary.rules.ts"
import { docsGlossary, migrateGlossary, reviewedSource } from "../src/commands/Docs/Glossary.task.ts"
import { inTree, onMain } from "./support/tree.ts"

const lines = [
  glossaryHeader,
  "",
  "## Items",
  "",
  "- **Barcode** (GTIN, EAN, UPC). Mistake: storing it as a number.",
  "- **Base unit**: the one unit. Mistake:",
  "  swapping it for a case.",
  ""
]

/** Asserts the first reported stream without changing the expected value. */
const expectFirstStream = (input: {
  readonly lines: ReadonlyArray<{ readonly to: string }>
  readonly to: string
}): void => {
  expect(input.lines[0]?.to).toBe(input.to)
}

describe("trade glossary", () => {
  it.effect(
    "preserves wrapped mistakes, punctuation, labels and sections",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const [barcode, base] = yield* Effect.fromResult(tradeEntries(A.join(lines, "\r\n")))
      assertTrue(barcode !== undefined && base !== undefined)
      expect(barcode.term).toEqual({
        type: "Term",
        title: "Barcode",
        section: "Items",
        description: "(GTIN, EAN, UPC).",
        mistake: "storing it as a number."
      })
      expect(base.term.mistake).toBe("swapping it for a case.")
      expect(tradeTermFile(base)).toContain('description: "the one unit."')
      const rendered = glossaryPage([barcode, { ...base, term: { ...base.term, broader: "terms/barcode" } }])
      expect(rendered).toContain(
        "**[Barcode](terms/barcode.md)** (GTIN, EAN, UPC). Mistake: storing it as a number. Narrower: [Base unit](terms/base-unit.md)."
      )
      expect(rendered).toContain("Mistake: swapping it for a case. Broader: [Barcode](terms/barcode.md).")
    })
  )

  it.effect("preserves the original before cutover and requires a current page after it, even on main", () => {
    const original = A.join(lines, "\n")
    const page = "docs/glossary.md"
    const working = "---\ntype: Term\ntitle: Work\ndescription: Work.\nsection: Working\n---\n"
    return inTree(
      { [page]: original, "docs/terms/work.md": working },
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const file = repo.join(repo.root, page)
        const sameDigest = Repo.of({
          ...repo,
          sha256: Effect.fn("Test.sha256")((bytes: Uint8Array) =>
            new TextDecoder().decode(bytes) === original ? Effect.succeed(reviewedSource) : repo.sha256(bytes)
          )
        })
        const check = (write: boolean) =>
          Layer.build(CorpusLive).pipe(
            Effect.flatMap((ctx) => docsGlossary(write).pipe(Effect.provideContext(ctx))),
            Effect.provideService(Repo, sameDigest)
          )
        const before = yield* check(false)
        expectFirstStream({ lines: before, to: "Out" })
        const tampered = original + "<!-- Generated from the term files. -->\n"
        yield* repo.write(file, tampered)
        const refused = yield* check(true)
        expectFirstStream({ lines: refused, to: "Err" })
        const untouched = yield* repo.text(file)
        expect(untouched).toBe(tampered)
        yield* repo.write(file, original)
        const ctx = yield* Layer.build(CorpusLive)
        yield* migrateGlossary(true).pipe(Effect.provideContext(ctx), Effect.provideService(Repo, sameDigest))
        const complete = yield* check(false)
        expectFirstStream({ lines: complete, to: "Out" })
        const fs = yield* FileSystem.FileSystem
        const barcode = repo.join(repo.root, "docs/terms/barcode.md")
        const reviewed = yield* repo.text(barcode)
        yield* fs.remove(barcode)
        const missing = yield* check(false)
        expect(missing[0]?.text).toContain("must preserve the reviewed trade term barcode")
        yield* repo.write(barcode, reviewed)
        yield* repo.run("git", ["checkout", "-q", "main"])
        const commit = (label: string) =>
          repo.run("git", [
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-qm",
            label
          ])
        yield* repo.run("git", ["add", "--all"])
        yield* commit("cutover")
        const history = repo.join(repo.root, "goals/terms/history/2026-12-03-glossary-sweep.md")
        const receipt = yield* repo.text(history)
        yield* fs.remove(history)
        const deleted = yield* Effect.isFailure(check(false))
        expect(deleted).toBe(true)
        yield* repo.write(history, receipt)
        yield* repo.write(file, original)
        yield* repo.run("git", ["add", page])
        yield* commit("reintroduce old page")
        const stale = yield* check(false)
        expectFirstStream({ lines: stale, to: "Err" })
        yield* repo.write(repo.join(repo.root, "docs/terms/barcode.md"), working)
        const regenerated = yield* check(true)
        expectFirstStream({ lines: regenerated, to: "Out" })
        const current = yield* check(false)
        expectFirstStream({ lines: current, to: "Out" })
      })
    )
  })

  it("refuses an unknown row or a label that would overwrite another term", () => {
    const source = A.join(lines, "\n")
    assertFailure(
      tradeEntries(source + "An unparsed definition."),
      "unrecognized glossary entry: An unparsed definition."
    )
    assertFailure(
      tradeEntries(source + "- **Base-unit**: other. Mistake: other."),
      "duplicate or empty term identifier: Base-unit"
    )
  })
})
