import { expect, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"

import {
  IdiomEditHookInput,
  IdiomHintKey,
  IdiomHookInput,
  IdiomHookOutput,
  IdiomScanSource,
  IdiomSeenHints,
  IdiomWriteHookInput
} from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import {
  IdiomIndexDirectory,
  IdiomIndexDrift,
  IdiomIndexDriftChange,
  IdiomIndexFile
} from "../src/commands/IdiomIndex/IdiomIndex.schema.ts"

const generates = (name: string, schema: S.Constraint) =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    expect(S.is(schema)(value)).toBe(true)
  })

generates("IdiomEditHookInput", IdiomEditHookInput)
generates("IdiomHintKey", IdiomHintKey)
generates("IdiomHookInput", IdiomHookInput)
generates("IdiomHookOutput", IdiomHookOutput)
generates("IdiomScanSource", IdiomScanSource)
generates("IdiomSeenHints JSON", S.fromJsonString(IdiomSeenHints))
generates("IdiomWriteHookInput", IdiomWriteHookInput)
generates("IdiomIndexDirectory", IdiomIndexDirectory)
generates("IdiomIndexDrift", IdiomIndexDrift)
generates("IdiomIndexDriftChange", IdiomIndexDriftChange)
generates("IdiomIndexFile", IdiomIndexFile)
