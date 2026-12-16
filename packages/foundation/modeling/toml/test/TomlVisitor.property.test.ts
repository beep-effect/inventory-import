import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { TomlParseError } from "@beep/toml/Toml"
import * as Node from "@beep/toml/TomlNode"
import * as Model from "@beep/toml/TomlVisitor"
import { TomlVisitor } from "@beep/toml/TomlVisitor"

import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }
describe("schema property floor", () => {
  roundTrips("TomlVisitorEvent encode/decode", Model.TomlVisitorEvent)
})

it.effect.prop(
  "visitor preserves generated assignments and comments in source order",
  [Arbitrary.schema(S.Int.check(S.isBetween({ minimum: -1000000, maximum: 1000000 })))],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, TomlParseError> {
    const text = `# lead\n[table] # header\nvalue = ${value} # value\n[[rows]]\nenabled = true\n`
    const events = yield* Stream.runCollect(TomlVisitor.visit(text))
    assert.deepStrictEqual(
      A.map(events, (event) =>
        Model.TomlVisitorEvent.match(event, {
          TableStart: () => "TableStart",
          ArrayTableStart: () => "ArrayTableStart",
          KeyValue: () => "KeyValue",
          Comment: () => "Comment"
        })
      ),
      ["TableStart", "Comment", "TableStart", "Comment", "KeyValue", "Comment", "ArrayTableStart", "KeyValue"]
    )
    const assignments = A.filter(events, Model.TomlVisitorEvent.guards.KeyValue)
    assert.deepStrictEqual(
      A.map(assignments, (event) => event.path),
      [
        ["table", "value"],
        ["rows", "enabled"]
      ]
    )
    assert.deepStrictEqual(
      A.map(assignments, (event) => event.node.value),
      [
        Node.TomlInteger.make({
          value,
          offset: O.getOrThrow(Str.indexOf(String(value))(text)),
          length: String(value).length
        }),
        Node.TomlBoolean.make({
          value: true,
          offset: O.getOrThrow(Str.indexOf("true")(text)),
          length: 4
        })
      ]
    )
    const comments = A.filter(events, Model.TomlVisitorEvent.guards.Comment)
    assert.deepStrictEqual(
      A.map(comments, (event) => event.text),
      ["lead", "header", "value"]
    )
    assert.deepStrictEqual(
      A.map(comments, (event) => O.getOrThrow(Str.charAt(event.offset)(text))),
      ["#", "#", "#"]
    )
  }),
  runs
)
