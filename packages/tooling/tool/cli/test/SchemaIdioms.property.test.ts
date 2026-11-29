import { expect, it, prop } from "@effect/vitest"
import { expectTypeOf } from "vitest"
import * as A from "effect/Array"
import * as Str from "effect/String"
import * as O from "effect/Option"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"
import {
  SchemaIdiomHint,
  SchemaIdiomHintInput,
  SchemaIdiomKind,
  SchemaIdiomTell,
  SchemaPrimitiveHead
} from "../src/commands/SchemaIdioms/SchemaIdiomHints.schema.ts"
import {
  SchemaGetterEntry,
  SchemaGetterModule,
  SchemaIdiomsLookupTopic,
  SchemaIndex,
  SchemaIndexCheck,
  SchemaIndexCodec,
  SchemaIndexCombinator,
  SchemaIndexDrift,
  SchemaIndexDriftChange,
  SchemaIndexEntry,
  SchemaIndexFile,
  SchemaIndexSlice,
  SchemaWireType
} from "../src/commands/SchemaIdioms/SchemaIdioms.schema.ts"
import {
  HintKey,
  SchemaIdiomEditHookInput,
  SchemaIdiomHookInput,
  SchemaIdiomWriteHookInput,
  SeenHintsJson
} from "../src/commands/SchemaIdioms/SchemaIdiomsHook.schema.ts"

const generates = (name: string, schema: S.Constraint) =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    expect(S.is(schema)(value)).toBe(true)
  })

generates("SchemaIdiomHint", SchemaIdiomHint)
generates("SchemaIdiomHintInput", SchemaIdiomHintInput)
generates("SchemaIdiomKind", SchemaIdiomKind)
generates("SchemaIdiomTell", SchemaIdiomTell)
generates("SchemaPrimitiveHead", SchemaPrimitiveHead)
generates("SchemaGetterEntry", SchemaGetterEntry)
generates("SchemaGetterModule", SchemaGetterModule)
generates("SchemaIdiomsLookupTopic", SchemaIdiomsLookupTopic)
generates("SchemaIndex", SchemaIndex)
generates("SchemaIndexCheck", SchemaIndexCheck)
generates("SchemaIndexCodec", SchemaIndexCodec)
generates("SchemaIndexCombinator", SchemaIndexCombinator)
generates("SchemaIndexDrift", SchemaIndexDrift)
generates("SchemaIndexDriftChange", SchemaIndexDriftChange)
generates("SchemaIndexEntry", SchemaIndexEntry)
generates("SchemaIndexFile", SchemaIndexFile)
generates("SchemaIndexSlice", SchemaIndexSlice)
generates("SchemaWireType", SchemaWireType)
generates("HintKey", HintKey)
generates("SchemaIdiomEditHookInput", SchemaIdiomEditHookInput)
generates("SchemaIdiomHookInput", SchemaIdiomHookInput)
generates("SchemaIdiomWriteHookInput", SchemaIdiomWriteHookInput)
prop("stored hints generate only SHA-256 digests", [Arbitrary.schema(SeenHintsJson)], ([digests]) => {
  expect(A.every(digests, (digest) => /^[0-9a-f]{64}$/.test(digest))).toBe(true)
})

it("keeps the branded payload in both hook union cases", () => {
  const match = SchemaIdiomHookInput.match({
    Edit: (input) => {
      expectTypeOf(input).toEqualTypeOf<SchemaIdiomEditHookInput>()
      return input.tool_input.new_string
    },
    Write: (input) => {
      expectTypeOf(input).toEqualTypeOf<SchemaIdiomWriteHookInput>()
      return input.tool_input.content
    }
  })
  expect(
    match(
      SchemaIdiomEditHookInput.make({
        session_id: "session",
        tool_input: { file_path: "file.ts", new_string: "edit" }
      })
    )
  ).toBe("edit")
  expect(
    match(
      SchemaIdiomWriteHookInput.make({
        session_id: "session",
        tool_input: { file_path: "file.ts", content: "write" }
      })
    )
  ).toBe("write")
})

it("filters legacy entries in order and rejects invalid digests on encode", () => {
  const first = Str.repeat(64)("a")
  const second = Str.repeat(64)("b")
  expect(S.decodeOption(SeenHintsJson)(`["legacy","${first}","junk","${second}"]`)).toEqual(O.some([first, second]))
  expect(S.encodeOption(SeenHintsJson)(["junk"])).toEqual(O.none())
})
