/**
 * The idiom-rules laws (goals/idiom-rules, I2 and I3): each refuses a broken case and passes the form it asks for.
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import {
  emptyChecks,
  emptyChecksSentence,
  emptyChecksSpec,
  moduleHeaders,
  moduleHeadersSentence,
  moduleHeadersSpec
} from "../src/commands/Laws/IdiomRules.check.ts"
import { emptinessTests, headersBroken, isSourceModule } from "../src/commands/Laws/internal/idiomsCode.ts"
import { listedLawOf, readListed } from "../src/commands/Laws/internal/listed.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

const sampleFiles = [
  "packages/catalog/domain/src/Import/Imports.handler.ts",
  "packages/catalog/domain/test/Imports.test.ts",
  "apps/inventory/src/web/a.spec.tsx",
  "apps/inventory/vite.config.ts",
  "packages/ui/src/components/data-table/data-table-state.ts"
]

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

const empties = (source: string) => readListed({ file: "packages/x/src/a.ts", source }, emptinessTests).found

const headers = (file: string, source: string) => readListed({ file, source }, headersBroken).found

describe("laws empty-checks (I2)", () => {
  it("refuses a .length compared with zero or one, either way round, and through an optional chain", () => {
    const source = `${header}declare const xs: ReadonlyArray<number>
export const a = xs.length === 0
export const b = xs.length > 0
export const c = 0 !== xs.length
export const d = xs.length >= 1
export const e = 1 > xs.length
export const f = xs?.length == 0
`
    expect(empties(source)).toEqual([7, 8, 9, 10, 11, 12])
  })

  it("refuses a .length negated and one used as a condition", () => {
    const source = `${header}declare const xs: ReadonlyArray<number>
export const a = !xs.length
if (xs.length) {}
export const b = xs.length ? 1 : 2
while (xs.length) {}
export const c = xs.length && 1
export const d = Boolean(xs.length)
`
    expect(empties(source)).toEqual([7, 8, 9, 10, 11, 12])
  })

  it('refuses A.length and Str.length against zero, and any equality with ""', () => {
    const source = `${header}import * as A from "effect/Array"
import * as Str from "effect/String"
declare const xs: ReadonlyArray<number>
declare const s: string
export const a = A.length(xs) === 0
export const b = Str.length(s) > 0
export const c = s === ""
export const d = "" != s
`
    expect(empties(source)).toEqual([10, 11, 12, 13])
  })

  it("passes the predicates, and counts other than zero and one", () => {
    const source = `${header}import * as A from "effect/Array"
import * as Str from "effect/String"
declare const xs: ReadonlyArray<number>
declare const ys: ReadonlyArray<number>
declare const s: string
export const a = A.isReadonlyArrayEmpty(xs) || A.isReadonlyArrayNonEmpty(ys)
export const b = Str.isEmpty(s) || Str.isNonEmpty(s)
export const c = xs.length === 2 || xs.length === ys.length || xs.length > 1
export const d = s === "a"
export const n = xs.length + 1
`
    expect(empties(source)).toEqual([])
  })
})

describe("laws module-headers (I3)", () => {
  it("passes a JSDoc header, after a hashbang and a tool's directive, and before use client", () => {
    expect(headers("packages/x/src/a.ts", `${header}export const a = 1\n`)).toEqual([])
    expect(
      headers(
        "packages/x/src/b.ts",
        `#!/usr/bin/env bun\n// @ts-nocheck\n/// <reference types="vite/client" />\n${header}export {}\n`
      )
    ).toEqual([])
    expect(headers("packages/x/src/c.tsx", `${header}"use client"\nexport const C = () => null\n`)).toEqual([])
  })

  it("refuses a // header and a /* */ header in any file", () => {
    expect(headers("packages/x/src/a.ts", "// What the module is for.\nexport const a = 1\n")).toEqual([1])
    expect(headers("packages/x/test/a.test.ts", "// The tests.\nexport {}\n")).toEqual([1])
    expect(headers("packages/ui/src/components/button.tsx", "/* A button. */\nexport {}\n")).toEqual([1])
  })

  it("refuses a source module with no header, or with a JSDoc block that has no @packageDocumentation", () => {
    expect(headers("packages/x/src/a.ts", "export const a = 1\n")).toEqual([1])
    expect(headers("packages/x/src/b.ts", "/** The first export's doc. */\nexport const b = 1\n")).toEqual([1])
  })

  it("refuses a header after use client, in any file", () => {
    expect(headers("packages/x/src/a.tsx", `"use client"\n${header}export {}\n`)).toEqual([2])
    expect(headers("packages/ui/src/components/a.tsx", `"use client"\n// A grid.\nexport {}\n`)).toEqual([2])
  })

  it("lets a test, a config and a vendored component go without a header", () => {
    expect(headers("packages/x/test/a.test.ts", "export {}\n")).toEqual([])
    expect(headers("packages/x/vitest.config.ts", "/** The first export's doc. */\nexport default {}\n")).toEqual([])
    expect(headers("packages/ui/src/hooks/use-a.ts", `"use client"\nexport {}\n`)).toEqual([])
    expect(A.map(sampleFiles, isSourceModule)).toEqual([true, false, false, false, false])
  })
})

describe("the idiom-rules laws over a repository", () => {
  it.effect("with no ledger, refuses every place and names the line with what to write", () =>
    Effect.gen(function* () {
      const said = yield* inTree(
        {
          "packages/x/src/a.ts": "// The module.\nexport const empty = (xs: ReadonlyArray<number>) => xs.length === 0\n"
        },
        Effect.gen(function* () {
          yield* onMain()
          const empty = yield* emptyChecks([])
          const headed = yield* moduleHeaders([])
          return [printed(render(emptyChecksSentence)(empty)), printed(render(moduleHeadersSentence)(headed))]
        })
      )
      expect(said[0]).toContain(`err: packages/x/src/a.ts:2  ${emptyChecksSpec.instead}`)
      expect(said[1]).toContain(`err: packages/x/src/a.ts:1  ${moduleHeadersSpec.instead}`)
    })
  )

  it.effect("passes a named exception at its number of places, and refuses one place more", () =>
    Effect.gen(function* () {
      const file = "packages/foundation/modeling/csv/src/internal/machine.ts"
      const source = (tests: string) => `${header}declare const cells: { readonly length: number }\n${tests}`
      const law = (tests: string) =>
        inTree(
          { [file]: source(tests) },
          Effect.gen(function* () {
            yield* onMain()
            const found = yield* emptyChecks([])
            return A.join(printed(render(emptyChecksSentence)(found)), "\n")
          })
        )
      const one = yield* law("export const a = cells.length === 0\n")
      const two = yield* law("export const a = cells.length === 0\nexport const b = cells.length > 0\n")
      expect(one).toContain("empty-checks:check OK")
      expect(two).toContain(`err: ${file}:8`)
    })
  )

  it.effect(
    "given files, reads only those, as an edit is answered: a new place is refused, a fallen number is not",
    () =>
      Effect.gen(function* () {
        const said = yield* inTree(
          {
            "packages/x/src/a.ts": `${header}export const empty = (xs: ReadonlyArray<number>) => xs.length === 0\n`,
            "packages/x/src/b.ts": `${header}export const one = (xs: ReadonlyArray<number>) => xs.length > 0\n`,
            "packages/x/src/c.ts": `${header}export const none = (s: string) => s === ""\n`
          },
          Effect.gen(function* () {
            const repo = yield* Repo
            // The law as it was while the sweep ran, with a ledger: one file held at two places.
            const spec = { ...emptyChecksSpec, ledger: O.some("packages/x/ledger.json") }
            yield* repo.write(repo.join(repo.root, "packages/x/ledger.json"), json({ "packages/x/src/b.ts": 2 }))
            yield* onMain()
            const law = (only: ReadonlyArray<string>) => listedLawOf({ spec, only })
            const named = yield* law(["packages/x/src/a.ts", repo.join(repo.root, "packages/x/src/b.ts")])
            const fell = yield* law(["packages/x/src/b.ts"])
            return {
              named: A.join(printed(render(emptyChecksSentence)(named)), "\n"),
              fell: A.join(printed(render(emptyChecksSentence)(fell)), "\n")
            }
          })
        )
        expect(said.named).toContain(`err: packages/x/src/a.ts:6  ${emptyChecksSpec.instead}`)
        expect(said.named).not.toContain("packages/x/src/b.ts")
        expect(said.named).not.toContain("packages/x/src/c.ts")
        expect(said.fell).toContain("empty-checks:check OK")
      })
  )
})
