import { assert, it, vi } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"

import type { TomlParseError } from "@beep/toml/Toml"
import { TomlVisitor, TomlVisitorEvent } from "@beep/toml/TomlVisitor"

import { rethrowForeign } from "../src/internal/diagnostics.ts"
import * as Parser from "../src/internal/parser.ts"

it.effect(
  "visitor retains unspaced comments, blank lines and final whitespace",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TomlParseError> {
    const events = yield* Stream.runCollect(TomlVisitor.visit("\n#raw\n\t\n  "))
    assert.deepStrictEqual(events, [
      TomlVisitorEvent.cases.TableStart.make({ path: [] }),
      TomlVisitorEvent.cases.Comment.make({ text: "raw", offset: 1 })
    ])
    assert.strictEqual(Object.getPrototypeOf(Reflect.construct(TomlVisitor, [])), TomlVisitor.prototype)
    const eof = yield* Stream.runCollect(TomlVisitor.visit("#EOF"))
    assert.deepStrictEqual(eof, [
      TomlVisitorEvent.cases.TableStart.make({ path: [] }),
      TomlVisitorEvent.cases.Comment.make({ text: "EOF", offset: 0 })
    ])
  })
)

it.effect(
  "unexpected parser defects retain their identity through the visitor",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const defect = new Error("parser defect")
    yield* Effect.acquireUseRelease(
      Effect.sync(() => vi.spyOn(Parser, "parseExpressions").mockImplementation(() => rethrowForeign(defect))),
      () =>
        TomlVisitor.visit("a=1").pipe(
          Stream.runCollect,
          Effect.exit,
          Effect.map((exit) => assertExitFailure(exit, Cause.die(defect)))
        ),
      (parser) => Effect.sync(() => parser.mockRestore())
    )
  })
)
