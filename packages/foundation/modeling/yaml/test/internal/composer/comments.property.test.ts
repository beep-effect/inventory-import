import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"
import { YamlFormat } from "@beep/yaml/YamlFormat"

import { CommentFields, EscapedComment, joinComments, rawCommentText } from "../../../src/internal/composer/comments.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const withoutYamlRejectedControls = Str.replaceAll(/[^\x20-\x7e\t]/g, " ")

describe("composer comment property floor", () => {
  it.effect.prop(
    "CommentFields encode/decode preserves optional fields and never fails",
    [Arbitrary.schema(CommentFields)],
    Effect.fnUntraced(function* ([fields]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(CommentFields)(fields)
      const decoded = yield* S.decodeEffect(CommentFields)(encoded)
      assert.strictEqual(S.toEquivalence(CommentFields)(decoded, fields), true)
    }),
    runs
  )

  it.effect.prop(
    "EscapedComment encode/decode preserves text and offset and never fails",
    [Arbitrary.schema(EscapedComment)],
    Effect.fnUntraced(function* ([comment]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(EscapedComment)(comment)
      const decoded = yield* S.decodeEffect(EscapedComment)(encoded)
      assert.strictEqual(S.toEquivalence(EscapedComment)(decoded, comment), true)
    }),
    runs
  )

  it.effect.prop(
    "raw comment capture is faithful through rendering and formatting is idempotent",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const raw = withoutYamlRejectedControls(input)
      const stored = rawCommentText(`#${raw}`)
      const rendered = `#${/^ +$/.test(stored) ? Str.slice(0, -1)(stored) : stored}`
      assert.strictEqual(rendered, `#${raw}`)
      assert.strictEqual(rawCommentText(rendered), stored)
      const source = `${rendered}\nkey: 1\n`
      const formatted = YamlFormat.formatToString(source)
      assert.strictEqual(YamlFormat.formatToString(formatted), formatted)
      assert.strictEqual(Str.startsWith(`${rendered}\n`)(formatted), true)
      const parsed = yield* Yaml.parse(source)
      const stringify3 = yield* Yaml.stringify(parsed)
      const parsed1 = yield* Yaml.parse(stringify3)
      assert.deepStrictEqual(parsed1, parsed)
    }),
    runs
  )

  it.effect.prop(
    "joined comment tokens retain both spellings across an idempotent format pass",
    [Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([a, b]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const first = withoutYamlRejectedControls(a)
      const second = withoutYamlRejectedControls(b)
      const joined = joinComments(rawCommentText(`#${first}`), rawCommentText(`#${second}`))
      assert.strictEqual(joined, `${rawCommentText(`#${first}`)}\n${rawCommentText(`#${second}`)}`)
      const source = `#${first}\n#${second}\nkey: 1\n`
      const formatted = YamlFormat.formatToString(source)
      assert.strictEqual(YamlFormat.formatToString(formatted), formatted)
      assert.strictEqual(Str.startsWith(`#${first}\n#${second}\n`)(formatted), true)
      const parsed = yield* Yaml.parse(source)
      const stringify4 = yield* Yaml.stringify(parsed)
      const parsed2 = yield* Yaml.parse(stringify4)
      assert.deepStrictEqual(parsed2, parsed)
    }),
    runs
  )
})
