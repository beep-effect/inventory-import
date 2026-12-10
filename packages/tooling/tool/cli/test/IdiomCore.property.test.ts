import { prop } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import { dual } from "effect/Function"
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

const generates: {
  (schema: S.Constraint): (name: string) => void
  (name: string, schema: S.Constraint): void
} = dual(2, (name: string, schema: S.Constraint): void =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    assertTrue(S.is(schema)(value))
  })
)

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
