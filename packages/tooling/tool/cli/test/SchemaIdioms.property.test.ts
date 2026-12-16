import { expect, it, prop } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { IdiomEditHookInput, IdiomHookInput, IdiomWriteHookInput } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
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
  SchemaIndexEntry,
  SchemaIndexSlice,
  SchemaWireType
} from "../src/commands/SchemaIdioms/SchemaIdioms.schema.ts"
const generates: {
  (schema: S.Constraint): (name: string) => void
  (name: string, schema: S.Constraint): void
} = dual(2, (name: string, schema: S.Constraint): void =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    assertTrue(S.is(schema)(value))
  })
)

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
generates("SchemaIndexEntry", SchemaIndexEntry)
generates("SchemaIndexSlice", SchemaIndexSlice)
generates("SchemaWireType", SchemaWireType)

it("keeps the payload fields in both hook union cases", () => {
  const match = IdiomHookInput.match({
    Edit: (input) => input.tool_input.new_string,
    Write: (input) => input.tool_input.content
  })
  expect(
    match(
      IdiomEditHookInput.make({
        session_id: "session",
        tool_input: { file_path: "file.ts", new_string: "edit" }
      })
    )
  ).toBe("edit")
  expect(
    match(
      IdiomWriteHookInput.make({
        session_id: "session",
        tool_input: { file_path: "file.ts", content: "write" }
      })
    )
  ).toBe("write")
})
