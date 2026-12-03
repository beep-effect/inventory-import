/**
 * Exercises the laws and their repairs on source with a value, its twins and a written category.
 * The second repair must leave every byte of the first intact.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { Repo } from "../src/Repo.service.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { checkDocRecords, fixDocRecords } from "../src/commands/Docs/DocMaintenance.task.ts"
import { leadFindings } from "../src/commands/Laws/DocAnnotationLeads.check.ts"
import { categoryFindings } from "../src/commands/Laws/DocCategories.check.ts"
import { inTree, json } from "./support/tree.ts"

const file = "packages/sample/src/Reading.ts"
const source = [
  'import * as Domain from "@alchemy.run/domain"',
  "/**",
  " * Old summary.",
  " *",
  " * **Details**",
  " *",
  " * Kept verbatim.",
  " *",
  " * @category schemas",
  " * @category constants",
  " */",
  'export class Reading extends Domain.Event("Reading", {}, { description: "A recorded reading" }) {}',
  "/** Kept   verbatim. */",
  "export interface Reading {}",
  "/** Extra words on the twin. */",
  "export declare namespace Reading {}",
  'export class Refusal extends Domain.Rejection("Refusal", {}, { description: "A refused reading" }) {}',
  "/** Taken from the interface. */",
  "export interface Refusal {}",
  "/** Unique namespace words. */",
  "export declare namespace Refusal {}",
  "/** The first reading. */",
  "export interface ReadingShape {}",
  "/** @category converting */",
  "export type Written = string",
  ""
].join("\r\n")

describe("documentation record maintenance", () => {
  it.effect(
    "repairs a final period and preserves a lead that only wraps",
    () =>
      inTree(
        {
          "packages/sample/package.json": json({ name: "@fixture/sample" }),
          "packages/sample/tsconfig.json": json({ include: ["src"] }),
          [file]: [
            'import * as Domain from "@alchemy.run/domain"',
            "/** The first reading. */",
            'export class First extends Domain.Event("First", {}, { description: "The first reading" }) {}',
            "/** The second",
            " *   reading. */",
            'export class Second extends Domain.Event("Second", {}, { description: "The second reading." }) {}'
          ].join("\n")
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const path = repo.join(repo.root, file)
          const original = yield* repo.text(path)
          const asked = O.some("@fixture/sample")
          const report = yield* checkDocRecords({ kind: "leads", asked, initialize: false, ledgerOnly: false })
          expect(A.map(report, (line) => line.text)).toContain("doc-annotation-leads  lead: 1")
          const fix = fixDocRecords({ kind: "leads", asked, write: true })
          expect((yield* fix)[0]?.text).toContain("1 places changed")
          const repaired = original.replace("/** The first reading. */", "/** The first reading */")
          expect(yield* repo.text(path)).toBe(repaired)
          expect((yield* fix)[0]?.text).toContain("0 places changed")
          expect(yield* repo.text(path)).toBe(repaired)
        }).pipe(Effect.provide(DocExtractorLive))
      ),
    60_000
  )
  it.effect.each([
    {
      name: "a twin whose word only appears inside a longer word",
      kind: "categories",
      rule: "twin-words",
      before: 1,
      after: 1,
      original: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * The layers merged.",
        " *",
        " * @category layers",
        " */",
        "export const Merge = Layer.empty",
        "/** merge */",
        "export interface Merge {}"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * The layers merged.",
        " *",
        " * @category layers",
        " */",
        "export const Merge = Layer.empty",
        "/** merge */",
        "export interface Merge {}"
      ]
    },
    {
      name: "a grouped export with a shared block",
      kind: "categories",
      rule: "missing",
      before: 2,
      after: 0,
      original: [
        'import * as Layer from "effect/Layer"',
        "/** A shared layer. */",
        "export const A = Layer.empty, B = Layer.empty"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/** A shared layer. */",
        "export const /**",
        " * A shared layer.",
        " *",
        " * @category layers",
        " */",
        "A = Layer.empty, /**",
        " * A shared layer.",
        " *",
        " * @category layers",
        " */",
        "B = Layer.empty"
      ]
    },
    {
      name: "an annotation with a blank line",
      kind: "leads",
      rule: "lead",
      before: 1,
      after: 0,
      original: [
        'import * as Domain from "@alchemy.run/domain"',
        "/** Old. */",
        String.raw`export class First extends Domain.Event("First", {}, { description: "Read this.\n\nAlso read this." }) {}`,
        "/** Read this.",
        " *   Also read this. */",
        String.raw`export class Second extends Domain.Event("Second", {}, { description: "Read this.\n\nAlso read this." }) {}`
      ],
      expected: [
        'import * as Domain from "@alchemy.run/domain"',
        "/** Read this. Also read this. */",
        String.raw`export class First extends Domain.Event("First", {}, { description: "Read this.\n\nAlso read this." }) {}`,
        "/** Read this.",
        " *   Also read this. */",
        String.raw`export class Second extends Domain.Event("Second", {}, { description: "Read this.\n\nAlso read this." }) {}`
      ]
    },
    {
      name: "stacked twin blocks with redundant and distinct prose",
      kind: "categories",
      rule: "twin-words",
      before: 1,
      after: 1,
      original: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * Use merge here.",
        " *",
        " * @category layers",
        " */",
        "export const Merge = Layer.empty",
        "/** merge */",
        "/** Only the interface says this. */",
        "/** Use merge here. */",
        "export interface Merge {}",
        "/**",
        " * Use merge here.",
        " *",
        " * @category layers",
        " */",
        "export const Again = Layer.empty",
        "/** merge */",
        "/** Use merge here. */",
        "export interface Again {}"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * Use merge here.",
        " *",
        " * @category layers",
        " */",
        "export const Merge = Layer.empty",
        "/** Only the interface says this. */",
        "export interface Merge {}",
        "/**",
        " * Use merge here.",
        " *",
        " * @category layers",
        " */",
        "export const Again = Layer.empty",
        "export interface Again {}"
      ]
    },
    {
      name: "a category continuation on the closing line",
      kind: "categories",
      rule: "outside",
      before: 1,
      after: 0,
      original: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * A layer.",
        " *",
        " * @category layers",
        " * obsolete */",
        "export const A = Layer.empty"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * A layer.",
        " *",
        " * @category layers",
        " */",
        "export const A = Layer.empty"
      ]
    }
  ] as const)(
    "repairs $name in one pass and leaves the second pass byte-identical",
    ({ kind, rule, before, after, original, expected }) =>
      inTree(
        {
          "packages/sample/package.json": json({ name: "@fixture/sample" }),
          "packages/sample/tsconfig.json": json({ include: ["src"] }),
          [file]: A.join(original, "\n")
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const path = repo.join(repo.root, file)
          const asked = O.some("@fixture/sample")
          const law = kind === "categories" ? "doc-categories" : "doc-annotation-leads"
          const check = checkDocRecords({ kind, asked, initialize: false, ledgerOnly: false })
          const fix = fixDocRecords({ kind, asked, write: true })
          expect(A.map(yield* check, (line) => line.text)).toContain(`${law}  ${rule}: ${before}`)
          yield* fix
          expect(yield* repo.text(path)).toBe(A.join(expected, "\n"))
          expect(A.map(yield* check, (line) => line.text)).toContain(`${law}  ${rule}: ${after}`)
          expect((yield* fix)[0]?.text).toContain("0 places changed")
          expect(yield* repo.text(path)).toBe(A.join(expected, "\n"))
        }).pipe(Effect.provide(DocExtractorLive))
      ),
    60_000
  )
  it.effect(
    "holds missing, repeated, invalid and differing tags and repairs only generated roles and leads",
    () =>
      inTree(
        {
          "packages/sample/package.json": json({ name: "@fixture/sample" }),
          "packages/sample/tsconfig.json": json({ include: ["src"] }),
          [file]: source
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const path = repo.join(repo.root, file)
          const pkg = O.some("@fixture/sample")
          const extractor = yield* DocExtractor
          const check = Effect.gen(function* () {
            const [sample] = yield* extractor.packages
            const read = yield* extractor.packageReader
            const apis = sample ? (yield* read(sample)).apis : []
            return { categories: A.flatMap(apis, categoryFindings), leads: A.flatMap(apis, leadFindings) }
          })
          const before = yield* check
          expect(A.map(before.categories, (finding) => finding.rule)).toEqual([
            "duplicate",
            "outside",
            "different",
            "different",
            "missing",
            "missing"
          ])
          expect(before.leads).toHaveLength(2)
          const baseline = yield* checkDocRecords({
            kind: "categories",
            asked: O.none(),
            initialize: true,
            ledgerOnly: false
          })
          expect(A.map(baseline, (line) => line.text)).toContain("doc-categories  twin-words: 2")
          const ledger = repo.join(repo.root, "packages/sample/ledgers/doc-categories-twin-words.json")
          expect(yield* repo.text(ledger)).toContain(`"${file}": 2`)
          const fix = (kind: "leads" | "categories") => (write: boolean) => fixDocRecords({ kind, asked: pkg, write })
          for (const kind of ["categories", "leads"] as const) {
            yield* fix(kind)(false)
          }
          expect(yield* repo.text(path)).toBe(source)
          const category = yield* fix("categories")(true)
          expect(category[0]?.text).toContain("2 twin blocks removed; 2 twin blocks left")
          const afterCategories = yield* repo.text(path)
          expect((yield* fix("categories")(true))[0]?.text).toContain("0 places changed")
          expect(yield* repo.text(path)).toBe(afterCategories)
          yield* fix("leads")(true)
          const repaired = yield* repo.text(path)
          expect(repaired).toContain(" * A recorded reading\r\n *\r\n * **Details**\r\n *\r\n * Kept verbatim.")
          expect(repaired).toContain("/** @category converting */\r\nexport type Written")
          expect(repaired).toContain("@category errors")
          expect(repaired).toContain("/** Extra words on the twin. */\r\nexport declare namespace Reading")
          expect(repaired).not.toContain("/** Kept   verbatim. */")
          expect(afterCategories).toContain("Taken from the interface.")
          expect(afterCategories).not.toContain("/** Taken from the interface. */\r\nexport interface")
          expect(repaired).toContain("/** Unique namespace words. */\r\nexport declare namespace Refusal")
          const report = yield* checkDocRecords({
            kind: "categories",
            asked: pkg,
            initialize: false,
            ledgerOnly: false
          })
          expect(A.map(report, (line) => line.text)).toContain("doc-categories  twin-words: 2")
          for (const kind of ["categories", "leads"] as const) {
            expect((yield* check)[kind]).toEqual([])
            expect((yield* fix(kind)(true))[0]?.text).toContain("0 places changed")
          }
          expect(yield* repo.text(path)).toBe(repaired)
        }).pipe(Effect.provide(DocExtractorLive))
      ),
    60_000
  )
})
