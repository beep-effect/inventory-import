/**
 * The locale laws refuse new places. Fixing a place lowers its ledger and raising both source and ledger fails.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { directionSpecFor, formatSpec, messageSpec, pluralSpec } from "../src/commands/Laws/Locale.check.ts"
import { LawRead, foundIn } from "../src/commands/Laws/internal/budget.ts"
import { ListedFinding, listedLaw, readListed } from "../src/commands/Laws/internal/listed.ts"
import { UiPackage } from "../src/commands/Laws/internal/uiPackages.ts"
import { inTree, json, ledgerOf, onMain } from "./support/tree.ts"

describe("locale laws", () => {
  const file = "packages/views/src/Sample.screen.tsx"
  const directionSpec = directionSpecFor([
    UiPackage.make({ dir: "packages/views/", folder: "packages/views/", layer: "web" })
  ])
  const fixtures = [
    { spec: formatSpec, code: "new Intl.NumberFormat(tag)" },
    { spec: pluralSpec, code: 'count === 1 ? "row" : "rows"' },
    { spec: messageSpec, code: 'import * as S from "effect/Schema"; S.annotate({ message: "Required" })' },
    { spec: directionSpec, code: 'cn("hover:ml-2")' }
  ]
  for (const { code, spec } of fixtures) {
    it.effect(
      spec.rule,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const path = ledgerOf(spec)
        yield* inTree(
          { [path]: json(R.singleton(file, 1)), [file]: code },
          Effect.gen(function* () {
            yield* onMain()
            const repo = yield* Repo
            const ledger = repo.join(repo.root, path)
            const source = repo.join(repo.root, file)
            const held = yield* listedLaw(spec)
            expect(held).toEqual([ListedFinding.cases.Clean.make({})])
            yield* repo.write(source, code + "\n" + Str.replace(code, /^import[^;]+; /, ""))
            const grew = yield* listedLaw(spec)
            expect(grew).toContainEqual(ListedFinding.cases.Broken.make({}))
            yield* repo.write(ledger, json(R.singleton(file, 2)))
            const inflated = yield* listedLaw(spec)
            expect(A.some(inflated, ListedFinding.guards.Ledger)).toBe(true)
            yield* repo.write(source, "")
            yield* repo.write(ledger, json({}))
            const lowered = yield* listedLaw(spec)
            expect(lowered).toEqual([ListedFinding.cases.Clean.make({})])
            yield* repo.write(source, code)
            const fresh = yield* listedLaw(spec)
            expect(fresh).toContainEqual(ListedFinding.cases.At.make({ place: file + ":1" }))
          })
        )
      })
    )
  }

  it.effect(
    "checks reader plurals and formatting in context packages and skips English tooling output",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const context = "packages/catalog/domain/src/Report.ts"
      const source = 'const rows = (n: number) => n === 1 ? "row" : "rows"\nnew Intl.NumberFormat()'
      yield* inTree(
        {
          [context]: source,
          "packages/tooling/tool/agent-record/src/Report.ts": source,
          "packages/infra/src/Report.ts": source,
          "apps/inventory/cli/src/Report.ts": source
        },
        Effect.gen(function* () {
          yield* onMain()
          for (const [spec, line] of [
            [pluralSpec, 1],
            [formatSpec, 2]
          ] as const) {
            const findings = yield* listedLaw(spec)
            expect(findings).toEqual([
              ListedFinding.cases.Broken.make({}),
              ListedFinding.cases.At.make({ place: `${context}:${line}` })
            ])
          }
        })
      )
    })
  )

  const reviewCases = [
    {
      name: "catalog spreads",
      spec: formatSpec,
      source:
        'const raw = { A: "{$price :number}", Extra: "wrong" }; const en = { ...raw } satisfies Catalog<typeof Cases>',
      lines: [1, 1]
    },
    {
      name: "Intl constructor bindings",
      spec: formatSpec,
      source:
        "new (Intl.NumberFormat)(); const I = Intl; new I.NumberFormat(); const { NumberFormat: F } = Intl; new F(); Intl.NumberFormat(tag)",
      lines: [1, 1, 1, 1]
    },
    {
      name: "tag bindings and spelling",
      spec: formatSpec,
      source:
        'const tag = "fr"; const tags = ["de", "en-us", `it`]; const id = "fr"; const css = "sr-only"; const slug = "my-long-password"',
      lines: [1, 1, 1, 1]
    },
    {
      name: "schema option literals and references",
      spec: messageSpec,
      source:
        'import * as S from "effect/Schema"; S.makeFilter(fn, { ...{ message: "x" } }); S.String.pipe(S.annotateEncoded({ message: "x" })); const opts = { message: "x" }; S.String.annotate(opts)',
      lines: [1, 1, 1]
    },
    {
      name: "money formatter destructuring",
      spec: formatSpec,
      source:
        'const en = { A: "{$fee :number}" } satisfies Catalog<typeof Cases>; const book = { cases: Cases, en, parameters: { fee: ({ value, formatters: { money } }) => money(value, currency) } } satisfies Book<typeof Cases>',
      lines: [1]
    },
    {
      name: "ordinary numeric parameters",
      spec: formatSpec,
      source: 'const en = { A: "{$costume :number}" } satisfies Catalog<typeof Cases>',
      lines: []
    },
    {
      name: "physical class utilities",
      spec: directionSpec,
      source:
        'cn("float-right", "clear-left", "scroll-ml-2", "left-[length:var(--x)]", {"hover:[margin-left:1rem]": active})',
      lines: [1, 1, 1, 1, 1]
    },
    {
      name: "indexed plural choice",
      spec: pluralSpec,
      source: 'const rows = n => ["rows", "row"][Number(n === 1)]; const forms = ["row", "rows"]',
      lines: [1]
    },
    {
      name: "layout and filename choices",
      spec: pluralSpec,
      source:
        'const width = n === 1 ? "h-3.5 w-1/2" : "h-3.5 w-4/5"; const file = `${stem}${n === 1 ? "" : `-${n}`}.md`',
      lines: []
    },
    {
      name: "directional prose",
      spec: directionSpec,
      source:
        'const description = "left-hand"; cn("left-hand"); const faces = { numeric: "text-right" }; <span className={faces[look]} />',
      lines: [1]
    },
    { name: "unrelated annotation methods", spec: messageSpec, source: 'tracer.annotate({ message: "x" })', lines: [] },
    {
      name: "catalog metadata",
      file: "Sample.catalog.tsx",
      spec: formatSpec,
      source: "const casesMetadata = { version: 1 }",
      lines: []
    }
  ]
  for (const { name, spec, source, lines, file: fixtureFile } of reviewCases) {
    it(name, () => {
      expect(readListed({ file: fixtureFile ?? file, source }, spec.offsets)).toEqual(LawRead.Read({ found: lines }))
    })
  }

  it("detects formatting calls, locale tags and inline two-form words", () => {
    const source =
      'new Intl.ListFormat("fr-CA"); day.toLocaleDateString(); day["toLocaleTimeString"](); n.toLocaleString()'
    expect(foundIn(readListed({ file, source }, formatSpec.offsets))).toEqual([1, 1, 1, 1, 1])
    const plural =
      'function rows(n) { if (1 === n) return "row"; return "rows" }\nconst suffix = n !== 1 ? "s" : ""\nconst index = n === 1 ? 0 : 2\nconst pick = (n: number, a: string, b: string) => n === 1 ? a : b\nfunction phrase(n) { switch (n) { case 1: return "row"; default: return "rows" } }'
    expect(foundIn(readListed({ file, source: plural }, pluralSpec.offsets))).toEqual([1, 2, 4, 5])
  })

  it("lets the locale package implement its formatters and checks a catalog even there", () => {
    const root = "packages/foundation/primitive/locale/src/"
    const source =
      'new Intl.NumberFormat("en-US"); export const table: Catalog<typeof Cases> = { Price: "{$price :number}" }'
    expect(formatSpec.readsFile?.(root + "Formatters.ts")).toBe(false)
    const file = root + "Prices.catalog.ts"
    expect(formatSpec.readsFile?.(file)).toBe(true)
    expect(foundIn(readListed({ file, source }, formatSpec.offsets))).toEqual([1, 1])
  })

  it("reads annotation arguments and physical utilities without counting message fields or logical utilities", () => {
    const source =
      'import * as S from "effect/Schema"; import { $I } from "../internal/identity.ts"; S.Struct({ message: S.String }); S.isMinLength(2, { message: "too short" }); $I.annotate("X", { message: "X" })'
    expect(foundIn(readListed({ file, source }, messageSpec.offsets))).toEqual([1, 1])
    const classes = "const styles = `hover:-mr-2 ${active} md:text-left border-r rounded-tl-lg ps-2 text-end`"
    expect(foundIn(readListed({ file, source: classes }, directionSpec.offsets))).toEqual([1, 1, 1, 1])
    expect(directionSpec.readsFile?.("packages/api/src/service.ts")).toBe(false)
    expect(directionSpec.readsFile?.("packages/views/test/Sample.test.tsx")).toBe(false)
  })

  it("checks each catalog literal against its cases and keeps money as formatted text", () => {
    const source = A.join(
      [
        'export const en = { Rows: "{$count :number} at {$price}" } satisfies Catalog<typeof Cases>',
        'export const unchecked = { Rows: "Rows" }',
        'export const widened: Catalog<typeof Cases> = { Rows: "Rows" }',
        'export const wrong: Catalog<typeof Cases> = { Rows: "{$price :currency} / {$amount :number}" } satisfies Record<string, string>',
        'export const es = { Rows: { text: "{$count :number}" } } satisfies Translation<typeof Cases>',
        'export const book = { cases: Cases, en: fees, es, "es-MX": unchecked, parameters: { fee: ({ value, formatters }) => formatters.money(value, currency) } } satisfies Book<typeof Cases>',
        'export const fees = { Rows: "{$fee :number}" } satisfies Catalog<typeof Cases>'
      ],
      "\n"
    )
    expect(foundIn(readListed({ file: "Rows.catalog.ts", source }, formatSpec.offsets))).toEqual([2, 3, 4, 4, 4, 7])
  })
  it("checks the local tables a book names and reads money through MF2 local declarations", () => {
    const source = A.join(
      [
        'const en = { Price: "{$price}" }',
        'export const book = { cases: Cases, en, es: {}, "es-MX": {} } satisfies Book<typeof Cases>',
        'const translated = { Price: ".local $x = {$price}\\n{{{$x :number}}}" } satisfies Catalog<typeof Cases>',
        'const quoted = { Price: "{|{$price :currency}|}" } satisfies Catalog<typeof Cases>'
      ],
      "\n"
    )
    expect(foundIn(readListed({ file: "Pricing.ts", source }, formatSpec.offsets))).toEqual([1, 3])
  })
})
