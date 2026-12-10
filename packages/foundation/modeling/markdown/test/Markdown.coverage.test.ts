import { assert, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Markdown, MarkdownParseError, MarkdownParseOptions } from "@beep/markdown/Markdown"
import { MarkdownDiagnostic } from "@beep/markdown/MarkdownDiagnostic"
import { Blockquote, Root } from "@beep/markdown/MarkdownNode"

import { RawMarkdownError } from "../src/internal/carriers.ts"
import { inlineDialect } from "../src/internal/inlineRegistry.ts"

const raiseUnknown = (value: unknown): never => Result.getOrThrowWith(Result.fail(value), identity)

const throwsIdentity = (args: { readonly evaluate: () => unknown; readonly expected: Error }): void => {
  const outcome = Result.try({
    try: args.evaluate,
    catch: identity
  })
  assertFailure(outcome, args.expected)
}

it.effect(
  "raw diagnostics become typed failures, defects retain identity, and the shared table is restored before yielding",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const sharedDialect = inlineDialect("commonmark")
    const text = sharedDialect.text
    const options = MarkdownParseOptions.make({ dialect: "commonmark" })
    const raw = RawMarkdownError.make({ code: "NestingDepthExceeded", message: "raw guard", offset: 2, length: 1 })
    const defect = new Error("extension defect")
    yield* Effect.sync(() => {
      Object.assign(sharedDialect, {
        text: Struct.assign(text, {
          parse: () => raiseUnknown(raw)
        })
      })
      const failed = Markdown.parseResult(options)("abc")
      assertFailure(
        failed,
        MarkdownParseError.make({
          diagnostic: MarkdownDiagnostic.make({
            code: "NestingDepthExceeded",
            message: "raw guard",
            offset: 2,
            length: 1,
            line: 0,
            character: 2
          })
        })
      )
      Object.assign(sharedDialect, {
        text: Struct.assign(text, {
          parse: () => raiseUnknown(defect)
        })
      })
      throwsIdentity({ evaluate: () => Markdown.parseResult("abc", options), expected: defect })
      throwsIdentity({ evaluate: () => Markdown.parsePhrasingResult("abc", options), expected: defect })
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          Object.assign(sharedDialect, { text })
        })
      )
    )
    const parseAfterTableRestored = Result.map(Markdown.parseResult("abc", options), (root) => root.type)
    assertSuccess(parseAfterTableRestored, "root")
  })
)
it.effect(
  "stringify preserves programmer defects rather than converting them to parse failures",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const root = Root.make({ children: [] })
    const defect = new Error("broken tree accessor")
    Object.defineProperty(root, "children", {
      get: () => raiseUnknown(defect)
    })
    throwsIdentity({ evaluate: () => Markdown.stringifyResult(root), expected: defect })
  })
)
it.effect(
  "the string codec maps parser and serializer guard errors to structured schema errors",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Root | string> {
    const codec = Markdown.fromString()
    const decodeError = yield* Effect.flip(S.decodeEffect(codec)(`${Str.repeat(300)("> ")}text`))
    assert.include(decodeError.message, "Markdown parse failed: NestingDepthExceeded")
    let node = Blockquote.make({ children: [] })
    for (let depth = 0; depth < 300; depth++) node = Blockquote.make({ children: [node] })
    const encodeError = yield* Effect.flip(S.encodeEffect(codec)(Root.make({ children: [node] })))
    assert.include(encodeError.message, "Markdown stringify failed: NestingDepthExceeded")
  })
)
