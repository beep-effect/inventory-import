import { assert, it, vi } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Result from "effect/Result"

import { TomlParseError } from "@beep/toml/Toml"
import { TomlDocument } from "@beep/toml/TomlDocument"

import { rethrowForeign } from "../src/internal/diagnostics.ts"
import * as Parser from "../src/internal/parser.ts"
import * as Semantic from "../src/internal/semantic.ts"

const assertDefectOf: {
  (defect: Error): (exit: Exit.Exit<TomlDocument, TomlParseError>) => void
  (exit: Exit.Exit<TomlDocument, TomlParseError>, defect: Error): void
} = dual(2, (exit: Exit.Exit<TomlDocument, TomlParseError>, defect: Error): void =>
  Exit.match(exit, {
    onFailure: (cause) =>
      assertSuccess(
        cause.pipe(
          Cause.findDie,
          Result.map((reason) => reason.defect)
        ),
        defect
      ),
    onSuccess: () => assert.fail("expected a defect")
  })
)

it.effect(
  "parser and semantic defects retain their identity",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const defect = new Error("unexpected engine defect")
    const parsed = yield* Effect.acquireUseRelease(
      Effect.sync(() => vi.spyOn(Parser, "parseExpressions").mockImplementation(() => rethrowForeign(defect))),
      () => Effect.exit(TomlDocument.parse("a=1")),
      (parser) => Effect.sync(() => parser.mockRestore())
    )
    assertDefectOf(parsed, defect)
    const analyzed = yield* Effect.acquireUseRelease(
      Effect.sync(() => vi.spyOn(Semantic, "analyze").mockImplementation(() => rethrowForeign(defect))),
      () => Effect.exit(TomlDocument.parse("a=1")),
      (analyzer) => Effect.sync(() => analyzer.mockRestore())
    )
    assertDefectOf(analyzed, defect)
  })
)
it.effect(
  "synthetic documents materialize unrecorded semantic violations",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TomlParseError> {
    const parsed = yield* TomlDocument.parse("a=1\na=2\n")
    const synthetic = TomlDocument.make({ source: parsed.source, expressions: parsed.expressions, diagnostics: [] })
    const result1 = yield* Effect.result(synthetic.toValue())
    assertFailure(result1, TomlParseError.make({ diagnostics: parsed.diagnostics }))
  })
)
