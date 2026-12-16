import { assert, describe, it, vi } from "@effect/vitest"
import { assertExitFailure, assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { identity } from "effect/Function"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Markdown, MarkdownParseError, MarkdownParseOptions } from "@beep/markdown/Markdown"
import type { MarkdownNode } from "@beep/markdown/MarkdownNode"
import { Paragraph, Root } from "@beep/markdown/MarkdownNode"

import { MAX_NESTING_DEPTH } from "../src/internal/limits.ts"

const nestingBomb = `${Str.repeat(MAX_NESTING_DEPTH + 44)(">")} foo\n`

const delimitersPerNestingLevel = 2
const emphasisBomb = `${Str.repeat(delimitersPerNestingLevel * MAX_NESTING_DEPTH + 20)("*")}a${Str.repeat(delimitersPerNestingLevel * MAX_NESTING_DEPTH + 20)("*")}`

const walk = (args: { readonly node: MarkdownNode; readonly visit: (n: MarkdownNode) => void }): void => {
  args.visit(args.node)
  if ("children" in args.node && P.isNotUndefined(args.node.children)) {
    for (const child of args.node.children) {
      walk({ node: child, visit: args.visit })
    }
  }
}

const throwingOptions = (): MarkdownParseOptions =>
  new Proxy(MarkdownParseOptions.make({ dialect: "gfm" }), {
    get(target, key, receiver) {
      if (key === "dialect")
        return Result.getOrThrowWith(Result.fail(new Error("boom: a programmer error, not a carrier")), identity)
      return Reflect.get(target, key, receiver)
    }
  })

describe("Markdown.parseResult", () => {
  it("succeeds with a Root tree", () => {
    const result = Markdown.parseResult("# Title\n\nBody *text*.\n")
    const root = Result.getOrThrow(result)
    assertSuccess(result, root)
    assert(S.is(Root)(root))
    assert.strictEqual(root.type, "root")
    assert.deepStrictEqual(
      A.map(root.children, (child) => child.type),
      ["heading", "paragraph"]
    )
  })

  it("succeeds on the empty document", () => {
    const result = Markdown.parseResult("")
    const root = Result.getOrThrow(result)
    assertSuccess(result, root)
    assert.deepStrictEqual(root.children, [])
  })

  it("materializes a tripped guard as a typed MarkdownParseError", () => {
    const result = Markdown.parseResult(nestingBomb)
    const error = result.pipe(Result.flip, Result.getOrThrow)
    assertFailure(result, error)
    assert.instanceOf(error, MarkdownParseError)
    assert.strictEqual(error.diagnostic.code, "NestingDepthExceeded")
  })

  it("materializes an inline-pass guard trip the same way as a block-pass one", () => {
    const result = Markdown.parseResult(emphasisBomb)
    const error = result.pipe(Result.flip, Result.getOrThrow)
    assertFailure(result, error)
    assert.instanceOf(
      error,
      MarkdownParseError,
      "same typed outcome from a different throw site: the facade must not have learned only the block pass's carrier shape"
    )
    assert.strictEqual(error.diagnostic.code, "NestingDepthExceeded")
  })

  it("derives the position of an inline-pass guard trip from its offset", () => {
    const result = Markdown.parseResult(`para\n\n${emphasisBomb}`)
    const error = result.pipe(Result.flip, Result.getOrThrow)
    assertFailure(result, error)
    const { line, character, offset } = error.diagnostic
    assert.strictEqual(line, 2, "third line, zero-based 2")
    assert.isAbove(character, 0)
    assert.strictEqual(
      offset,
      character + "para\n\n".length,
      "the offset accounts for the two preceding lines while character is measured from the line start"
    )
  })

  it("populates line and character on the guard diagnostic", () => {
    const result = Markdown.parseResult(`a\n\n${nestingBomb}`)
    const error = result.pipe(Result.flip, Result.getOrThrow)
    assertFailure(result, error)
    const { offset, line, character } = error.diagnostic
    assert.strictEqual(
      line,
      2,
      "derived from the offset against the source, so the trip on line 3 (zero-based 2) reports there, not at the document start"
    )
    assert.isAbove(character, 0)
    assert.isAbove(offset, 0)
  })

  it("names the code, position and message in the error message", () => {
    const result = Markdown.parseResult(nestingBomb)
    const error = result.pipe(Result.flip, Result.getOrThrow)
    assertFailure(result, error)
    assert.include(error.message, "NestingDepthExceeded")
  })

  it("renders the message position 1-based while the diagnostic fields stay 0-based", () => {
    const result = Markdown.parseResult(`a\n\n${nestingBomb}`)
    const error = result.pipe(Result.flip, Result.getOrThrow)
    assertFailure(result, error)
    const { line, character } = error.diagnostic
    assert.strictEqual(line, 2)
    assert.isAbove(character, 0)
    assert.include(error.message, `NestingDepthExceeded at 3:${character + 1} `)
    assert.notInclude(error.message, `at ${line}:${character} `)
  })

  it("rethrows a non-carrier as a defect rather than converting it", () => {
    assert.throws(
      () => Markdown.parseResult("a paragraph\n", throwingOptions()),
      /boom: a programmer error/,
      undefined,
      "only the engine's own carriers become typed failures: a programmer error in the guarded block pass escapes untouched"
    )
    const positiveControlWithoutSeam = Markdown.parseResult("a paragraph\n")
    assertSuccess(positiveControlWithoutSeam, Result.getOrThrow(positiveControlWithoutSeam))
  })
})

describe("Markdown.parse", () => {
  it.effect(
    "succeeds with the same tree parseResult returns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, MarkdownParseError> {
      const source = "# Title\n\n- a\n- b\n\n[x]: /u\n"
      const viaEffect = yield* Markdown.parse(source)
      const viaResult = Markdown.parseResult(source)
      const expected = Result.getOrThrow(viaResult)
      assertSuccess(viaResult, expected)
      assert.deepStrictEqual(viaEffect, expected)
    })
  )

  it.effect(
    "fails with the same error parseResult fails with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const viaEffect = yield* Effect.exit(Markdown.parse(nestingBomb))
      const viaResult = Markdown.parseResult(nestingBomb)
      assertFailure(viaResult, viaResult.pipe(Result.flip, Result.getOrThrow))
      assertSuccess(Exit.findError(viaEffect), viaResult.failure)
    })
  )

  it.effect(
    "surfaces a non-carrier throw as a defect, not a typed failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Effect.exit(Markdown.parse("a paragraph\n", throwingOptions()))
      assertExitFailure(
        exit,
        exit.pipe(
          Exit.match({
            onFailure: identity,
            onSuccess: () => assert.fail("expected the options throw to fail")
          })
        )
      )
      const rendered = String(exit.cause)
      assert.include(rendered, "boom: a programmer error")
      assert.notInclude(
        rendered,
        "MarkdownParseError",
        "a die, not a typed fail: no MarkdownParseError anywhere in the cause"
      )
    })
  )
})

describe("MarkdownParseOptions", () => {
  const gfmOnlyStrikethrough = "~~struck~~\n"

  const firstChildTypes = (result: Result.Result<Root, MarkdownParseError>): ReadonlyArray<string> => {
    const root = Result.getOrThrow(result)
    const paragraph = root.children[0]
    assert(S.is(Paragraph)(paragraph))
    return A.map(paragraph.children, (child) => child.type)
  }

  it("defaults the dialect to gfm when options are omitted", () => {
    const implicit = Markdown.parseResult(gfmOnlyStrikethrough)
    const explicit = Markdown.parseResult(gfmOnlyStrikethrough, MarkdownParseOptions.make({ dialect: "gfm" }))
    const empty = Markdown.parseResult(gfmOnlyStrikethrough, MarkdownParseOptions.make({}))
    assert.deepStrictEqual(firstChildTypes(implicit), ["delete"])
    const implicitRoot = Result.getOrThrow(implicit)
    const explicitRoot = Result.getOrThrow(explicit)
    const emptyRoot = Result.getOrThrow(empty)
    assert.deepStrictEqual(explicitRoot, implicitRoot)
    assert.deepStrictEqual(emptyRoot, implicitRoot)
  })

  it("honors an explicit commonmark dialect by disabling every extension", () => {
    const commonmark = Markdown.parseResult(gfmOnlyStrikethrough, MarkdownParseOptions.make({ dialect: "commonmark" }))
    assert.deepStrictEqual(firstChildTypes(commonmark), ["text"])
  })

  it("admits both dialect literals and rejects anything else, typed", () => {
    const decode = S.decodeUnknownResult(MarkdownParseOptions)
    const gfm = decode({ dialect: "gfm" })
    const commonmark = decode({ dialect: "commonmark" })
    const invalid = decode({ dialect: "markdown-extra" })
    assertSuccess(gfm, Result.getOrThrow(gfm))
    assertSuccess(commonmark, Result.getOrThrow(commonmark))
    assertFailure(invalid, invalid.pipe(Result.flip, Result.getOrThrow))
  })
})

describe("Markdown.MarkdownFromString", () => {
  it.effect(
    "decodes markdown source into a Root",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const root = yield* Markdown.MarkdownFromString.decodeUnknownEffect("para *em*\n")
      assert(S.is(Root)(root))
      assert.deepStrictEqual(
        A.map(root.children, (child) => child.type),
        ["paragraph"]
      )
    })
  )

  it.effect(
    "fails to decode a non-string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Effect.exit(Markdown.MarkdownFromString.decodeUnknownEffect(42))
      const error = Exit.findError(exit)
      assertSuccess(error, Result.getOrThrow(error))
    })
  )

  it.effect(
    "encodes a tree back to markdown source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const root = yield* Markdown.MarkdownFromString.decodeUnknownEffect("para *em*\n")
      const emitted = yield* Markdown.MarkdownFromString.encodeEffect(root)
      assert.strictEqual(emitted, "para *em*\n")
    })
  )

  it.effect(
    "admits a decoded tree once, through the decode target alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const parseResult = vi.spyOn(Markdown, "parseResult")
      const parse = vi.spyOn(Markdown, "parse")
      yield* Effect.gen(function* () {
        const root = yield* Markdown.MarkdownFromString.decodeUnknownEffect("# Title\n\n> para *em*\n")
        assert(S.is(Root)(root))
        assert.strictEqual(
          parseResult.mock.calls.length,
          0,
          "the decode target S.toType(Root) is the one checked admission; routing through parseResult would make, walk and copy the tree again"
        )
        assert.strictEqual(parse.mock.calls.length, 0)
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            parseResult.mockRestore()
            parse.mockRestore()
          })
        )
      )
    })
  )
})

describe("Markdown parse invariants", () => {
  const ScalarValue = S.Union([
    S.Int.check(S.isBetween({ minimum: 0, maximum: 0xd7ff })),
    S.Int.check(S.isBetween({ minimum: 0xe000, maximum: 0x10ffff }))
  ])
  const HostilePart = S.Union([
    // literal-case: CommonMark punctuation and control characters
    S.Literals(["\u0000", "\uD800", "\uDFFF", "\uFFFD", "\r\n", "\r", "\n", "\t", " "]),
    // literal-case: CommonMark punctuation and control characters
    S.Literals(["#", "*", "_", "`", ">", "-", "[", "]", "(", ")", "!", "\\", "~", "<", "&", "|"]),
    S.String.check(S.isMaxLength(8)),
    S.Array(ScalarValue).check(S.isMaxLength(8))
  ])
  const hostileText = Arbitrary.schema(S.Array(HostilePart).check(S.isMaxLength(40))).pipe(
    Arbitrary.map((parts) =>
      A.join(
        A.map(parts, (part) =>
          typeof part === "string"
            ? part
            : A.join(
                A.map(part, (codePoint) => String.fromCodePoint(codePoint)),
                ""
              )
        ),
        ""
      )
    )
  )

  it.prop(
    "never throws on unicode-hostile text: lone surrogates, U+0000, every line terminator and full-plane scalars",
    [hostileText],
    ([text]) => {
      const result = Markdown.parseResult(text)
      return Result.isSuccess(result) || Result.isFailure(result)
    },
    { arbitrary: { runs: 250, size: 40 } }
  )

  it("never throws on a large input", { timeout: 30_000 }, () => {
    const large = Str.repeat(20_000)("para *em* [ref][a] `code`\n\n")
    assert.isAbove(
      large.length,
      500_000,
      "totality, not a performance budget: 30s absorbs coverage runs sharing cores, where 5s flakes; the pathological suite owns timing"
    )
    const result = Markdown.parseResult(large)
    assertSuccess(result, Result.getOrThrow(result))
  })

  it.prop(
    "keeps every node position inside the source",
    [hostileText],
    ([text]) => {
      const result = Markdown.parseResult(text)
      return Result.match(result, {
        onFailure: () => true,
        onSuccess: (root) => {
          let ok = true
          walk({
            node: root,
            visit: (node) => {
              const { start, end } = node.position
              if (!(Num.between({ minimum: 0, maximum: end.offset })(start.offset) && end.offset <= text.length)) {
                ok = false
              }
            }
          })
          return ok
        }
      })
    },
    { arbitrary: { runs: 250, size: 40 } }
  )

  it("keeps every node position inside the source for a realistic document", () => {
    const source = A.join(
      [
        "# Title",
        "",
        "Body with *em*, **strong**, `code`, <https://example.com> and [ref][a].",
        "",
        "> quoted",
        "> - a",
        "> - b",
        "",
        "```ts",
        "const x = 1;",
        "```",
        "",
        '[a]: /url "title"',
        ""
      ],
      "\n"
    )
    const result = Markdown.parseResult(source)
    const root = Result.getOrThrow(result)
    assertSuccess(result, root)
    let count = 0
    walk({
      node: root,
      visit: (node) => {
        count++
        const { start, end } = node.position
        assert.isAtLeast(start.offset, 0)
        assert.isAtMost(start.offset, end.offset)
        assert.isAtMost(end.offset, source.length)
      }
    })
    assert.isAbove(count, 15, "guard against a silently-empty walk")
  })
})
