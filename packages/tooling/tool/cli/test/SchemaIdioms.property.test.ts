import { expect, prop } from "@effect/vitest"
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
generates("SeenHintsJson", SeenHintsJson)
