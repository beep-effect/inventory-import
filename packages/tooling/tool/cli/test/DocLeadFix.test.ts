/**
 * Exercises annotation-lead and refused-tag fixes through the package maintenance entry point.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { docsFixCommand } from "../src/commands/Docs/DocMaintenance.command.ts"
import { fixDocRecords } from "../src/commands/Docs/DocMaintenance.task.ts"
import { inTree, json } from "./support/tree.ts"

const pkgDir = "packages/sample"
const first = `${pkgDir}/src/First.ts`
const second = `${pkgDir}/src/Second.ts`
const config = {
  [`${pkgDir}/package.json`]: json({ name: "@fixture/sample", scripts: { "docs:model": "model" } }),
  [`${pkgDir}/tsconfig.json`]: json({ include: ["src"] })
}
const fix = (write: boolean) => fixDocRecords({ kind: "leads", asked: O.some("@fixture/sample"), write })
const withExtractor = <Value, Error, Services>(test: Effect.Effect<Value, Error, Services>) =>
  DocExtractorLive.pipe(
    Layer.build,
    Effect.flatMap((extractor) => Effect.provideContext(test, extractor))
  )
const reading = ({ doc, lead }: { readonly doc: string; readonly lead: string }) =>
  A.join(
    [
      'import * as Domain from "@alchemy.run/domain"',
      doc,
      `export class Reading extends Domain.Event("Reading", {}, { description: "${lead}" }) {}`,
      ""
    ],
    "\n"
  )

it.effect(
  "copies code mentions and punctuation while keeping inline tags",
  () => {
    const lead = "The `@beep/*` package writes a `@category` tag."
    const original = reading({ doc: "/** Old. @category models @deprecated Keep this. */", lead })
    return inTree(
      { ...config, [first]: original },
      Effect.gen(function* () {
        const repo = yield* Repo
        const path = repo.join(repo.root, first)
        yield* repo.run("git", ["init", "-q"])
        const preview = yield* fix(false)
        const previewSource = yield* repo.text(path)
        expect(preview[0]?.text).toContain("1 places would change")
        expect(previewSource).toBe(original)
        const applied = yield* fix(true)
        const appliedSource = yield* repo.text(path)
        const repaired = reading({ doc: `/** ${lead} @category models @deprecated Keep this. */`, lead })
        expect(applied[0]?.text).toContain("1 places changed")
        expect(appliedSource).toBe(repaired)
        const repeated = yield* fix(true)
        const repeatedSource = yield* repo.text(path)
        expect(repeated[0]?.text).toContain("0 places changed")
        expect(repeatedSource).toBe(repaired)
      }).pipe(withExtractor),
      pkgDir
    )
  },
  60_000
)

it.effect(
  "previews and removes refused tags in headers, exports and members while preserving adjacent content",
  () => {
    const original = A.join(
      [
        "/**",
        " * Package prose.",
        " *",
        " * @packageDocumentation",
        " * @since 0.0.0",
        " */",
        "/**",
        " * Export prose.",
        " *",
        " * **Example** (An at sign in a fence)",
        " *",
        " * ```ts",
        " * const text = `",
        " * @returns template text",
        " * `",
        " * ```",
        " *",
        " * @author An author",
        " * @category models",
        " */",
        "export interface Reading {",
        "  /** Member prose. @param n Old argument prose. @deprecated Keep this. */",
        "  readonly n: number",
        "}",
        ""
      ],
      "\r\n"
    )
    const expected = pipe(
      original,
      Str.replace(" * @since 0.0.0\r\n", ""),
      Str.replace(" * @author An author\r\n", ""),
      Str.replace("@param n Old argument prose. ", "")
    )
    const fix = (write: boolean) => fixDocRecords({ kind: "tags", asked: O.some("@fixture/sample"), write })
    return inTree(
      { ...config, [first]: original },
      Effect.gen(function* () {
        const repo = yield* Repo
        const path = repo.join(repo.root, first)
        yield* repo.run("git", ["init", "-q"])
        const preview = yield* fix(false)
        expect(preview[0]?.text).toContain("3 places would change")
        const previewSource = yield* repo.text(path)
        expect(previewSource).toBe(original)
        const applied = yield* fix(true)
        expect(applied[0]?.text).toContain("3 places changed")
        const appliedSource = yield* repo.text(path)
        expect(appliedSource).toBe(expected)
        const repeated = yield* fix(true)
        expect(repeated[0]?.text).toContain("0 places changed")
      }).pipe(withExtractor),
      pkgDir
    )
  },
  60_000
)

it.effect(
  "applies nested tag repairs through the public command and leaves fenced Markdown byte for byte",
  () => {
    const lines = [
      "/**",
      " * Callback prose.",
      " *",
      " * @callback Y",
      " * @param p first",
      " * @returns the result",
      " * @category models",
      " */",
      "export const callback = 1",
      "/**",
      " * Quote prose.",
      " * @since old",
      " * > ```",
      " * > @returns is example text",
      " * > ```",
      " *",
      " * After the quote.",
      " * @deprecated Use the callback.",
      " */",
      "export const quote = 2",
      "/**",
      " * Fence prose.",
      " * @callback Y",
      " * @param p first",
      " * ```",
      " * @attr preserve",
      " * @property {string} y foo",
      " * ```",
      " * - ~~~text",
      " *   First example line.",
      " *",
      " *   @returns list example",
      " *   ~~~",
      " *",
      " * -  ~~~text",
      " * \t@returns literal code",
      " *    ~~~",
      " *",
      " * After the list.",
      " * @category models",
      " */",
      "export const fence = 3",
      "/** Inline prose. @callback Y @param p first @returns the result @category models */",
      "export const inline = 4",
      ""
    ]
    const original = A.join(lines, "\n")
    const expected = pipe(
      A.filter(
        lines,
        (line) => !A.contains([" * @callback Y", " * @param p first", " * @returns the result", " * @since old"], line)
      ),
      A.join("\n"),
      Str.replace("@callback Y @param p first @returns the result ", "")
    )
    const cli = Command.runWith(docsFixCommand, { version: "0.0.0" })
    const args = ["tags", "--package", "@fixture/sample"]
    return inTree(
      { ...config, [first]: original },
      Effect.gen(function* () {
        const repo = yield* Repo
        const path = repo.join(repo.root, first)
        yield* repo.run("git", ["init", "-q"])
        yield* cli(args)
        const previewSource = yield* repo.text(path)
        expect(previewSource).toBe(original)
        yield* cli([...args, "--write"])
        const appliedSource = yield* repo.text(path)
        expect(appliedSource).toBe(expected)
        const repeated = yield* fixDocRecords({ kind: "tags", asked: O.some("@fixture/sample"), write: true })
        const repeatedSource = yield* repo.text(path)
        expect(repeated[0]?.text).toContain("0 places changed")
        expect(repeatedSource).toBe(expected)
      }).pipe(withExtractor),
      pkgDir
    )
  },
  60_000
)

it.effect(
  "keeps list fence content and removes only real tags through the CLI executable",
  () => {
    const lines = [
      "/**",
      " * - ~~~text",
      " *  \t \t~~~",
      " *  \t@returns literal",
      " *   ~~~",
      " * @since real",
      " */",
      "export const overindented = 1",
      "/**",
      " * - List item",
      " *",
      " *   ~~~text",
      " *   @returns literal",
      " *",
      " * @since real",
      " */",
      "export const unclosed = 2",
      "/**",
      " * A nested example.",
      " *",
      " * > - List item",
      " * >",
      " * >   1. ~~~text",
      " * > \t   @returns literal",
      " * >      ~~~",
      " *",
      " * @see overindented",
      " * @category models",
      " * @deprecated Use the first example.",
      " * @default 3",
      " */",
      "export const nested = 3",
      "/**",
      " * Indented code.",
      " *",
      " *     @returns literal",
      " *",
      " * This text follows the indented example.",
      " * @since real",
      " */",
      "export const indented = 4",
      ""
    ]
    const original = A.join(lines, "\n")
    const expected = A.join(
      A.filter(lines, (line) => line !== " * @since real"),
      "\n"
    )
    const entry = fileURLToPath(new URL("../src/bin.main.ts", import.meta.url))
    const args = [entry, "docs", "fix", "tags", "--package", "@fixture/sample"]
    return inTree(
      { ...config, [first]: original },
      Effect.gen(function* () {
        const repo = yield* Repo
        const path = repo.join(repo.root, first)
        yield* repo.run("git", ["init", "-q"])
        const preview = yield* repo.run("bun", args)
        expect(preview.stderr).toBe("")
        expect(preview.code).toBe(0)
        expect(preview.stdout).toContain("3 places would change")
        const previewSource = yield* repo.text(path)
        expect(previewSource).toBe(original)
        const applied = yield* repo.run("bun", [...args, "--write"])
        expect(applied.stderr).toBe("")
        expect(applied.code).toBe(0)
        expect(applied.stdout).toContain("3 places changed")
        const appliedSource = yield* repo.text(path)
        expect(appliedSource).toBe(expected)
        const repeated = yield* repo.run("bun", [...args, "--write"])
        expect(repeated.stderr).toBe("")
        expect(repeated.code).toBe(0)
        expect(repeated.stdout).toContain("0 places changed")
        const repeatedSource = yield* repo.text(path)
        expect(repeatedSource).toBe(expected)
      })
    )
  },
  60_000
)

it.effect(
  "keeps earlier files intact when a malformed tag would expose another tag after removal",
  () => {
    const original = "/** Prose. @since old */\nexport const first = 1\n"
    const unsafe = "/** @ before @bad @param {a /** nested\n * @returns answer */\nexport const second = 2\n"
    return inTree(
      { ...config, [first]: original, [second]: unsafe },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["init", "-q"])
        const error = yield* Effect.flip(fixDocRecords({ kind: "tags", asked: O.some("@fixture/sample"), write: true }))
        const firstSource = yield* repo.text(repo.join(repo.root, first))
        const secondSource = yield* repo.text(repo.join(repo.root, second))
        expect(error.path).toBe(`./${second}`)
        expect(error.message).toContain("would require another pass")
        expect(firstSource).toBe(original)
        expect(secondSource).toBe(unsafe)
      }).pipe(withExtractor),
      pkgDir
    )
  },
  60_000
)

it.effect(
  "keeps earlier files intact when a later lead cannot be represented",
  () => {
    const original = reading({ doc: "/** Old. */", lead: "A new lead." })
    const refused = reading({ doc: "/** Old. */", lead: "A comment delimiter */ ends a block." })
    return inTree(
      { ...config, [first]: original, [second]: refused },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["init", "-q"])
        const error = yield* Effect.flip(fix(true))
        const firstSource = yield* repo.text(repo.join(repo.root, first))
        const secondSource = yield* repo.text(repo.join(repo.root, second))
        expect(error.path).toBe(`./${second}`)
        expect(error.message).toContain("cannot be written verbatim as a JSDoc paragraph")
        expect(firstSource).toBe(original)
        expect(secondSource).toBe(refused)
      }).pipe(withExtractor),
      pkgDir
    )
  },
  60_000
)
