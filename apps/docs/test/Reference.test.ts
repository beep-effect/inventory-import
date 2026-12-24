/**
 * The public reference includes exported module entrypoints even when they expose no declaration records. A signature
 * coloured in pieces keeps its text and the colour of its quoted words.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Highlighter } from "shiki"
import { createHighlighter } from "shiki"

import { DocModel } from "@beep/doc-model/DocModel.schema"

import type { CodeToken } from "../src/Highlight.rules.ts"
import { tokenize } from "../src/Highlight.rules.ts"
import { markdownOf, packageLlms, referenceOf, rootLlms } from "../src/Reference.rules.ts"

const base = {
  packageName: "@fixture/docs",
  hash: Str.repeat(64)("a"),
  kind: null,
  description: { lead: "A module entrypoint.", whenToUse: null, details: null, gotchas: null },
  examples: [],
  tags: { category: null, deprecated: null, default: null },
  see: [],
  links: [],
  diagnostics: []
}

const grammars = Effect.acquireRelease(
  Effect.promise(() => createHighlighter({ themes: ["github-light"], langs: ["typescript", "bash"] })),
  (highlighter) => Effect.sync(() => highlighter.dispose())
)

const textOf = (line: ReadonlyArray<CodeToken>): string =>
  A.join(
    A.map(line, ({ text }) => text),
    ""
  )

// Every kind of quoted text, each holding separators and another kind's quote or its own, escaped. The order turns from
// member to member, so each kind comes to stand where a piece is long enough to end.
const quoted = [`"left, right; \\" both | none"`, `'one, two; don\\'t | four'`, "`it's, so; far | on`"]
const unions = A.makeBy(20, (index) => A.rotate(quoted, index))
const members = A.map(unions, (union, index) => `readonly field${index}: ${A.join(union, " | ")}`)
const signature = `type Long = { ${A.join(members, "; ")}; }`

it.effect(
  "publishes the root and the public subpath, with a twin and an agent index",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const model = yield* DocModel.decodeEffect({
      version: 1,
      generatedBy: "@beep/repo-cli",
      generatedAt: "2026-12-04T12:00:00.000Z",
      inputHash: null,
      signatures: "Every",
      modules: [
        { ...base, id: "module:@fixture/docs", moduleName: "@fixture/docs", file: "src/index.ts", public: true },
        {
          ...base,
          id: "module:@fixture/docs/Other",
          moduleName: "@fixture/docs/Other",
          file: "src/Other.ts",
          public: true
        },
        { ...base, id: "module:@fixture/docs/internal", moduleName: "@fixture/docs/internal", file: "src/internal.ts" }
      ],
      apis: []
    })
    const reference = referenceOf(model)
    expect(A.map(reference.modules, ({ path }) => path)).toEqual([
      "/reference/@fixture/docs/modules/",
      "/reference/@fixture/docs/modules/Other/"
    ])
    const [pkg] = reference.packages
    const [page] = reference.modules
    const origin = "https://example.invalid"
    expect(rootLlms({ reference, origin })).toContain("/reference/@fixture/docs/llms.txt")
    assertDefined(pkg)
    assertDefined(page)
    expect(packageLlms({ pkg, origin })).toContain("/reference/@fixture/docs/modules/Other/index.md")
    expect(markdownOf({ page, hrefs: reference.hrefs })).toContain("# @fixture/docs\n\nA module entrypoint.")
  })
)

it.effect(
  "hands the grammar no long line of a signature, gives its text back, and colours as quoted only what is quoted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const highlighter = yield* grammars
    const watched: Highlighter = {
      ...highlighter,
      codeToTokens: (code, options) => {
        expect(options.tokenizeTimeLimit).toBe(0)
        expect(A.filter(Str.split("\n")(code), (line) => line.length > 400)).toEqual([])
        return highlighter.codeToTokens(code, options)
      }
    }
    const next = `type Next = "left"`
    const lines = tokenize({ highlighter: watched, lang: "ts", code: `${signature}\n${next}` })
    expect(A.map(lines, textOf)).toEqual([signature, next])
    expect(A.map(lines, (line) => textOf(A.filter(line, ({ syntax }) => syntax === "literal")))).toEqual([
      A.join(A.flatten(unions), ""),
      `"left"`
    ])
  })
)

it.effect(
  "colours a signature unbroken when its pieces do not give its text back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const highlighter = yield* grammars
    const losing: Highlighter = {
      ...highlighter,
      codeToTokens: (code, options) =>
        highlighter.codeToTokens(code === signature ? code : Str.slice(0, -1)(code), options)
    }
    const lines = tokenize({ highlighter: losing, lang: "ts", code: signature })
    expect(A.map(lines, textOf)).toEqual([signature])
  })
)

it.effect(
  "colours a long comment as a comment to its end, in TypeScript and in a language it does not break",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const highlighter = yield* grammars
    const words = Str.repeat(40)("don't, stop; ")
    for (const { lang, code } of [
      { lang: "ts", code: `// ${words}` },
      { lang: "bash", code: `# ${words}` }
    ]) {
      const lines = tokenize({ highlighter, lang, code })
      expect(A.map(lines, textOf), lang).toEqual([code])
      expect(A.dedupe(A.map(A.flatten(lines), ({ syntax }) => syntax)), lang).toEqual(["comment"])
    }
  })
)
