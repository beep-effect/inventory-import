/**
 * Exercises the laws and their repairs on source with a value, its twins and a written category.
 * The second repair must leave every byte of the first intact.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import type { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { fixDocRecords } from "../src/commands/Docs/DocMaintenance.task.ts"
import { docsModel } from "../src/commands/Docs/DocModel.task.ts"
import { leadFindings } from "../src/commands/Laws/DocAnnotationLeads.check.ts"
import { categoryFindings } from "../src/commands/Laws/DocCategories.check.ts"
import { DocPackageFindings } from "../src/commands/Laws/DocLaw.schema.ts"
import { documentationLaw, documentationLedgers } from "../src/commands/Laws/DocLaw.task.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const pkgDir = "packages/sample"
const file = `${pkgDir}/src/Reading.ts`
const extractFindings = Effect.fn("DocMaintenanceTest.extractFindings")(function* (
  law: "doc-categories" | "doc-annotation-leads"
): Effect.fn.Return<
  DocPackageFindings,
  CheckFailed | CheckRunFailed | RepoError,
  Repo | DocExtractor | FileSystem.FileSystem | HostBudget | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const repo = yield* Repo
  yield* docsModel({ package: O.some("."), force: true })
  yield* documentationLaw(law)({ local: true, list: false, write: false })
  return yield* repo.json(DocPackageFindings)(repo.join(repo.cwd, `.data/docs/${law}.json`))
})
const withExtractor = <Value, Error, Services>(test: Effect.Effect<Value, Error, Services>) =>
  DocExtractorLive.pipe(
    Layer.build,
    Effect.flatMap((extractor) => Effect.provideContext(test, extractor))
  )

const source = A.join(
  [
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
  ],
  "\r\n"
)

describe("documentation record maintenance", () => {
  it.effect(
    "repairs a final period and preserves a lead that only wraps",
    () =>
      inTree(
        {
          "packages/sample/package.json": json({ name: "@fixture/sample", scripts: { "docs:model": "model" } }),
          "packages/sample/tsconfig.json": json({ include: ["src"] }),
          [file]: A.join(
            [
              'import * as Domain from "@alchemy.run/domain"',
              "/** The first reading. */",
              'export class First extends Domain.Event("First", {}, { description: "The first reading" }) {}',
              "/** The second",
              " *   reading. */",
              'export class Second extends Domain.Event("Second", {}, { description: "The second reading." }) {}'
            ],
            "\n"
          )
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const path = repo.join(repo.root, file)
          const original = yield* repo.text(path)
          const asked = O.some("@fixture/sample")
          expect((yield* extractFindings("doc-annotation-leads")).places).toHaveLength(1)
          const fix = fixDocRecords({ kind: "leads", asked, write: true })
          expect((yield* fix)[0]?.text).toContain("1 places changed")
          const repaired = Str.replace("/** The first reading. */", "/** The first reading */")(original)
          const afterFirst = yield* repo.text(path)
          expect(afterFirst).toBe(repaired)
          expect((yield* fix)[0]?.text).toContain("0 places changed")
          const afterSecond = yield* repo.text(path)
          expect(afterSecond).toBe(repaired)
        }).pipe(withExtractor),
        pkgDir
      ),
    60_000
  )
  it.effect.each([
    {
      name: "categories beside Markdown lists and noncanonical code fences",
      kind: "categories",
      rule: "duplicate",
      before: 1,
      after: 0,
      original: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * @category old",
        " * - Unique wording.",
        " * > Another note.",
        " * ~~~ts",
        " * @category preserved",
        " * ~~~",
        " * ````ts",
        " * ```",
        " * @category preserved too",
        " * ````",
        " * @category duplicate",
        " */",
        "export const A = Layer.empty"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * @category layers",
        " * - Unique wording.",
        " * > Another note.",
        " * ~~~ts",
        " * @category preserved",
        " * ~~~",
        " * ````ts",
        " * ```",
        " * @category preserved too",
        " * ````",
        " */",
        "export const A = Layer.empty"
      ]
    },
    {
      name: "twin blocks with list or fence content after a category",
      kind: "categories",
      rule: "twin-words",
      before: 2,
      after: 2,
      original: [
        'import * as Layer from "effect/Layer"',
        "/** A layer. @category layers */",
        "export const A = Layer.empty",
        "/**",
        " * @category old",
        " * - Unique wording.",
        " */",
        "export interface A {}",
        "/** A layer. @category layers */",
        "export const B = Layer.empty",
        "/**",
        " * @category old",
        " * ~~~ts",
        " * @category preserved",
        " * ~~~",
        " */",
        "export interface B {}"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/** A layer. @category layers */",
        "export const A = Layer.empty",
        "/**",
        " * @category old",
        " * - Unique wording.",
        " */",
        "export interface A {}",
        "/** A layer. @category layers */",
        "export const B = Layer.empty",
        "/**",
        " * @category old",
        " * ~~~ts",
        " * @category preserved",
        " * ~~~",
        " */",
        "export interface B {}"
      ]
    },
    {
      name: "missing categories beside unclosed fences",
      kind: "categories",
      rule: "missing",
      before: 2,
      after: 0,
      original: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * A layer.",
        " * ```ts",
        " * @category preserved",
        " */",
        "export const A = Layer.empty",
        "/** ~~~ts",
        " * @category also preserved",
        " */",
        "export const B = Layer.empty"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * A layer.",
        " * @category layers",
        " * ```ts",
        " * @category preserved",
        " */",
        "export const A = Layer.empty",
        "/** @category layers",
        " * ~~~ts",
        " * @category also preserved",
        " */",
        "export const B = Layer.empty"
      ]
    },
    {
      name: "inline categories beside prose and other tags",
      kind: "categories",
      rule: "outside",
      before: 3,
      after: 0,
      original: [
        'import * as Layer from "effect/Layer"',
        "/** @category old   @deprecated Keep this. */",
        "export const A = Layer.empty",
        "/** A layer. @category old */",
        "export const B = Layer.empty",
        "/** A layer. @category old @category layers @see {@link A} for its defaults */",
        "export const C = Layer.empty"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/** @category layers   @deprecated Keep this. */",
        "export const A = Layer.empty",
        "/** A layer. @category layers */",
        "export const B = Layer.empty",
        "/** A layer. @category layers @see {@link A} for its defaults */",
        "export const C = Layer.empty"
      ]
    },
    {
      name: "categories before headings or fenced examples",
      kind: "categories",
      rule: "outside",
      before: 2,
      after: 0,
      original: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * A layer.",
        " * @category old",
        " * **Details**",
        " * Keep this.",
        " */",
        "export const A = Layer.empty",
        "/**",
        " * @category old",
        " * ```ts",
        " * @category in a fence",
        " * ```",
        " */",
        "export const B = Layer.empty"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/**",
        " * A layer.",
        " * @category layers",
        " * **Details**",
        " * Keep this.",
        " */",
        "export const A = Layer.empty",
        "/**",
        " * @category layers",
        " * ```ts",
        " * @category in a fence",
        " * ```",
        " */",
        "export const B = Layer.empty"
      ]
    },
    {
      name: "twin tags and sections about the alias",
      kind: "categories",
      rule: "twin-words",
      before: 2,
      after: 2,
      original: [
        'import * as Layer from "effect/Layer"',
        "/** A layer. @category layers */",
        "export const A = Layer.empty",
        "/** @category old @deprecated This alias is obsolete. */",
        "export interface A {}",
        "/** A layer. @category layers */",
        "export const B = Layer.empty",
        "/**",
        " * @category old",
        " * **Details**",
        " * Only the alias does this.",
        " */",
        "export interface B {}"
      ],
      expected: [
        'import * as Layer from "effect/Layer"',
        "/** A layer. @category layers */",
        "export const A = Layer.empty",
        "/** @category old @deprecated This alias is obsolete. */",
        "export interface A {}",
        "/** A layer. @category layers */",
        "export const B = Layer.empty",
        "/**",
        " * @category old",
        " * **Details**",
        " * Only the alias does this.",
        " */",
        "export interface B {}"
      ]
    },
    {
      name: "category removal when a twin supplies an undocumented value's block",
      kind: "categories",
      rule: "missing",
      before: 3,
      after: 3,
      original: [
        "export const A = 1",
        "/** @category old @deprecated This alias is obsolete. */",
        "export interface A {}",
        "export const B = 2",
        "/** A value. @category old @category obsolete */",
        "export interface B {}",
        "export const C = 3",
        "/**",
        " * A value.",
        " * @category old",
        " * **Details**",
        " * Keep these words.",
        " */",
        "export interface C {}"
      ],
      expected: [
        "/** @deprecated This alias is obsolete. */",
        "export const A = 1",
        "export interface A {}",
        "/** A value. */",
        "export const B = 2",
        "export interface B {}",
        "/**",
        " * A value.",
        " * **Details**",
        " * Keep these words.",
        " */",
        "export const C = 3",
        "export interface C {}"
      ]
    },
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
          "packages/sample/package.json": json({ name: "@fixture/sample", scripts: { "docs:model": "model" } }),
          "packages/sample/tsconfig.json": json({ include: ["src"] }),
          [file]: A.join(original, "\n")
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const path = repo.join(repo.root, file)
          const asked = O.some("@fixture/sample")
          const law = kind === "categories" ? "doc-categories" : "doc-annotation-leads"
          const check = Effect.map(extractFindings(law), ({ places }) =>
            A.filter(places, ({ key }) => rule === "lead" || Str.endsWith(`#@${rule}`)(key))
          )
          const fix = fixDocRecords({ kind, asked, write: true })
          const initial = yield* check
          expect(initial).toHaveLength(before)
          yield* fix
          const afterFirst = yield* repo.text(path)
          expect(afterFirst).toBe(A.join(expected, "\n"))
          const remaining = yield* check
          expect(remaining).toHaveLength(after)
          expect((yield* fix)[0]?.text).toContain("0 places changed")
          const afterSecond = yield* repo.text(path)
          expect(afterSecond).toBe(afterFirst)
        }).pipe(withExtractor),
        pkgDir
      ),
    60_000
  )
  it.effect(
    "holds missing, repeated, invalid and differing tags and repairs only generated roles and leads",
    () =>
      inTree(
        {
          "packages/sample/package.json": json({ name: "@fixture/sample", scripts: { "docs:model": "model" } }),
          "packages/sample/tsconfig.json": json({ include: ["src"] }),
          [file]: source
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const path = repo.join(repo.root, file)
          const pkg = O.some("@fixture/sample")
          const extractor = yield* DocExtractor
          const check = Effect.gen(function* () {
            const [sample] = yield* extractor.packages
            const apis =
              sample !== undefined ? (yield* extractor.model({ packages: [sample], generatedAt: O.none() })).apis : []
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
          const baseline = yield* extractFindings("doc-categories")
          expect(A.filter(baseline.places, (place) => place.key === `${file}#@twin-words`)).toHaveLength(2)
          yield* documentationLedgers({ law: O.some("doc-categories"), write: true, list: false })
          yield* documentationLedgers({ law: O.some("doc-categories"), write: false, list: false })
          const ledger = repo.join(repo.root, "packages/sample/ledgers/doc-categories-twin-words.json")
          const held = yield* repo.text(ledger)
          expect(held).toContain(`"${file}": 2`)
          const fix = (kind: "leads" | "categories") => (write: boolean) => fixDocRecords({ kind, asked: pkg, write })
          for (const kind of ["categories", "leads"] as const) {
            yield* fix(kind)(false)
          }
          const previewed = yield* repo.text(path)
          expect(previewed).toBe(source)
          const category = yield* fix("categories")(true)
          expect(category[0]?.text).toContain("2 twin blocks removed; 2 twin blocks left")
          const afterCategories = yield* repo.text(path)
          expect((yield* fix("categories")(true))[0]?.text).toContain("0 places changed")
          const categoriesAgain = yield* repo.text(path)
          expect(categoriesAgain).toBe(afterCategories)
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
          const report = yield* extractFindings("doc-categories")
          expect(A.map(report.places, ({ key }) => key)).toEqual([`${file}#@twin-words`, `${file}#@twin-words`])
          for (const kind of ["categories", "leads"] as const) {
            expect((yield* check)[kind]).toEqual([])
            expect((yield* fix(kind)(true))[0]?.text).toContain("0 places changed")
          }
          const afterSecond = yield* repo.text(path)
          expect(afterSecond).toBe(repaired)
        }).pipe(withExtractor),
        pkgDir
      ),
    60_000
  )
})
