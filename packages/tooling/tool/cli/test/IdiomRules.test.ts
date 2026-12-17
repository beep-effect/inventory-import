/**
 * The idiom-rules laws (I2 and I3): each refuses a broken case and passes the form it asks for.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  emptyChecks,
  emptyChecksSentence,
  emptyChecksSpec,
  moduleHeaders,
  moduleHeadersSentence,
  moduleHeadersSpec,
  nativeArrays,
  nativeArraysSentence,
  nativeArraysSpec
} from "../src/commands/Laws/IdiomRules.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import {
  emptinessTests,
  headersBroken,
  isSourceModule,
  nativeArrayCalls
} from "../src/commands/Laws/internal/idiomsCode.ts"
import { ListedFinding, listedEdit, listedLawOf, readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

const sampleFiles = [
  "packages/catalog/domain/src/Import/Imports.handler.ts",
  "packages/catalog/domain/test/Imports.test.ts",
  "apps/inventory/src/web/a.spec.tsx",
  "apps/inventory/vite.config.ts",
  "packages/foundation/ui-system/ui/src/components/data-table/data-table-state.ts"
]

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n\n"

const empties = (source: string) => foundIn(readListed({ file: "packages/x/src/a.ts", source }, emptinessTests))

const headers: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> =>
  foundIn(readListed({ file, source }, headersBroken))
)

const natives: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> =>
  foundIn(readListed({ file, source }, nativeArrayCalls))
)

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
    expect(empties(source)).toEqual([8, 9, 10, 11, 12, 13])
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
    expect(empties(source)).toEqual([8, 9, 10, 11, 12, 13])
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
    expect(empties(source)).toEqual([11, 12, 13, 14])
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
    expect(
      headers("packages/foundation/ui-system/ui/src/components/button.tsx", "/* A button. */\nexport {}\n")
    ).toEqual([1])
  })

  it("refuses a source module with no header, or with a JSDoc block that has no @packageDocumentation", () => {
    expect(headers("packages/x/src/a.ts", "export const a = 1\n")).toEqual([1])
    expect(headers("packages/x/src/b.ts", "/** The first export's doc. */\nexport const b = 1\n")).toEqual([1])
  })

  it("refuses a header after use client, in any file", () => {
    expect(headers("packages/x/src/a.tsx", `"use client"\n${header}export {}\n`)).toEqual([2])
    expect(
      headers("packages/foundation/ui-system/ui/src/components/a.tsx", `"use client"\n// A grid.\nexport {}\n`)
    ).toEqual([2])
  })

  it("refuses a header with no blank line after it, in any file, and passes one that ends the file (IM-2)", () => {
    const tight = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"
    expect(headers("packages/x/src/a.ts", `${tight}import * as A from "effect/Array"\n`)).toEqual([5])
    expect(headers("packages/x/test/a.test.ts", `${tight}export {}\n`)).toEqual([5])
    expect(headers("packages/x/src/b.tsx", `${tight}"use client"\n`)).toEqual([5])
    expect(headers("packages/x/src/c.ts", tight)).toEqual([])
  })

  it("lets a test, a config and a vendored component go without a header", () => {
    expect(headers("packages/x/test/a.test.ts", "export {}\n")).toEqual([])
    expect(headers("packages/x/vitest.config.ts", "/** The first export's doc. */\nexport default {}\n")).toEqual([])
    expect(headers("packages/foundation/ui-system/ui/src/hooks/use-a.ts", `"use client"\nexport {}\n`)).toEqual([])
    expect(A.map(sampleFiles, isSourceModule)).toEqual([true, false, false, false, false])
  })
})

describe("laws native-arrays (ID-3)", () => {
  it("refuses each array method preferEffectArray leaves alone, Array.from and Array.of, through an optional chain", () => {
    const source = `${header}declare const xs: Array<number>
declare const ys: ReadonlyArray<number> | undefined
export const a = xs.includes(1)
export const b = xs.slice(1)
export const c = xs.at(-1)
export const d = xs.indexOf(1) + xs.lastIndexOf(1)
export const e = xs.sort((l, r) => l - r)
export const f = xs.reverse()
export const g = xs.concat([1])
export const h = Array.from(xs)
export const i = Array.of(1)
export const j = ys?.includes(1)
`
    expect(natives("packages/x/src/a.ts", source)).toEqual([9, 10, 11, 12, 12, 13, 14, 15, 16, 17, 18])
  })

  it("passes a namespace import's functions, a tagged union's guards, a computed member and a plain script", () => {
    const source = `${header}import * as A from "effect/Array"
import * as Str from "effect/String"
declare const xs: ReadonlyArray<number>
declare const s: string
declare const View: { readonly guards: { readonly sort: (u: unknown) => boolean } }
export const a = A.sort(xs, (l: number, r: number) => (l < r ? -1 : l > r ? 1 : 0))
export const b = Str.slice(1)(s) + Str.includes("a")(s)
export const c = View.guards.sort(xs)
export const d = xs["at"](0)
`
    expect(natives("packages/x/src/a.ts", source)).toEqual([])
    expect(natives("apps/x/scripts/a.mjs", "const a = [1].includes(1)\n")).toEqual([])
  })
})

describe("the idiom-rules laws over a repository", () => {
  it.effect(
    "with no ledger, refuses every place and names the line with what to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/src/a.ts":
            "// The module.\nexport const empty = (xs: ReadonlyArray<number>) => xs.length === 0\n",
          "packages/x/src/b.ts": `${header}export const has = (xs: ReadonlyArray<number>) => xs.includes(1)\n`,
          "packages/foundation/ui-system/ui/src/components/c.tsx": `${header}export const has = (xs: ReadonlyArray<number>) => xs.includes(1)\n`
        },
        Effect.gen(function* () {
          yield* onMain()
          const empty = yield* emptyChecks([])
          const headed = yield* moduleHeaders([])
          const native = yield* nativeArrays([])
          return {
            empty: printed(render(emptyChecksSentence)(empty)),
            headed: printed(render(moduleHeadersSentence)(headed)),
            native: printed(render(nativeArraysSentence)(native))
          }
        })
      )
      expect(said.empty).toContain(`err: packages/x/src/a.ts:2  ${emptyChecksSpec.instead}`)
      expect(said.headed).toContain(`err: packages/x/src/a.ts:1  ${moduleHeadersSpec.instead}`)
      expect(said.native).toContain(`err: packages/x/src/b.ts:7  ${nativeArraysSpec.instead}`)
      expect(said.native).toContain(
        `err: packages/foundation/ui-system/ui/src/components/c.tsx:7  ${nativeArraysSpec.instead}`
      )
    })
  )

  it.effect(
    "passes a named exception at its number of places, and refuses one place more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/foundation/modeling/csv/src/internal/machine.ts"
      const source = (tests: string) => `${header}declare const cells: { readonly length: number }\n${tests}`
      const law = (tests: string) =>
        inTree(
          R.singleton(file, source(tests)),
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
    "checks one literal path once across laws and takes a fresh snapshot on the next edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/x/src/[a].ts"
      const other = "packages/x/src/a.ts"
      const broken = "export const empty = (xs: readonly number[]) => xs.length === 0"
      yield* inTree(
        { [file]: broken, [other]: broken },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const target = repo.join(repo.root, file)
          const expected = yield* emptyChecks([target])
          const headers = yield* moduleHeaders([target])
          const checked: Array<string> = []
          const reads: Array<string> = []
          const measured = Repo.of({
            ...repo,
            exists: Effect.fn("Repo.exists")((path: string) => {
              checked.push(path)
              return repo.exists(path)
            }),
            text: Effect.fn("Repo.text")((path: string) => {
              reads.push(path)
              return repo.text(path)
            })
          })
          const ask = yield* listedEdit(target).pipe(Effect.provideService(Repo, measured))
          const first = yield* ask(emptyChecksSpec).pipe(Effect.provideService(Repo, measured))
          const second = yield* ask(moduleHeadersSpec).pipe(Effect.provideService(Repo, measured))
          expect(first).toEqual(expected)
          expect(second).toEqual(headers)
          expect(checked).toEqual([target])
          expect(reads).toEqual([target])
          yield* repo.write(target, `${header}export const n = 1`)
          const next = yield* listedEdit(file)
          const fixed = yield* next(emptyChecksSpec)
          expect(fixed).not.toEqual(first)
          const fullRead = yield* emptyChecks([file])
          expect(fixed).toEqual(fullRead)
        })
      )
    })
  )

  it.effect(
    "a failed source read lets the next law retry and share the recovered source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/x/src/a.ts"
      yield* inTree(
        { [file]: "export const empty = (xs: readonly number[]) => xs.length === 0" },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const target = repo.join(repo.root, file)
          const reads: Array<string> = []
          const transient = RepoError.make({ path: target, message: "temporarily unavailable" })
          const measured = Repo.of({
            ...repo,
            text: Effect.fn("Repo.text")((path: string) => {
              if (path !== target) return repo.text(path)
              reads.push(path)
              return reads.length === 1 ? Effect.fail(transient) : repo.text(path)
            })
          })
          const ask = yield* listedEdit(file).pipe(Effect.provideService(Repo, measured))
          const first = yield* ask(moduleHeadersSpec).pipe(Effect.provideService(Repo, measured), Effect.result)
          assertFailure(first, transient)
          const empty = yield* ask(emptyChecksSpec).pipe(Effect.provideService(Repo, measured))
          const header = yield* ask(moduleHeadersSpec).pipe(Effect.provideService(Repo, measured))
          expect(A.some(empty, ListedFinding.guards.At)).toBe(true)
          expect(A.some(header, ListedFinding.guards.At)).toBe(true)
          expect(reads).toEqual([target, target])
        })
      )
    })
  )

  it.effect(
    "given files, reads only those, as an edit is answered: a new place is refused, a fallen number is not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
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
      expect(said.named).toContain(`err: packages/x/src/a.ts:7  ${emptyChecksSpec.instead}`)
      expect(said.named).not.toContain("packages/x/src/b.ts")
      expect(said.named).not.toContain("packages/x/src/c.ts")
      expect(said.fell).toContain("empty-checks:check OK")
    })
  )
})
