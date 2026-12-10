import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { YamlParseError, YamlParseOptions, YamlStringifyError, YamlStringifyOptions } from "@beep/yaml/Yaml"
import {
  YamlComposerErrorCode,
  YamlDiagnostic,
  YamlErrorCode,
  YamlLexErrorCode,
  YamlModifyErrorCode,
  YamlParseErrorCode,
  YamlStringifyErrorCode
} from "@beep/yaml/YamlDiagnostic"
import { YamlDirective, YamlDocument } from "@beep/yaml/YamlDocument"
import { YamlEdit, YamlRange } from "@beep/yaml/YamlEdit"
import { YamlFormattingOptions, YamlModificationError } from "@beep/yaml/YamlFormat"
import {
  StyleConflict,
  StyleEvidence,
  StyleFloorTally,
  StyleVoteTally,
  YamlLintConfig,
  YamlLintRuleSetting,
  YamlStyleConflictError
} from "@beep/yaml/YamlLint"
import { StyleFloor, StyleVote, YamlLintDiagnostic, YamlLintSeverity } from "@beep/yaml/YamlLintRule"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const roundTrips: {
  <T, E, RD, RE>(schema: S.Codec<T, E, RD, RE>): (name: string) => void
  <T, E, RD, RE>(name: string, schema: S.Codec<T, E, RD, RE>): void
} = dual(2, <T, E, RD, RE>(name: string, schema: S.Codec<T, E, RD, RE>): void => {
  const services = Context.makeUnsafe<RD | RE>(Context.empty().mapUnsafe)
  it.effect.prop(
    `barrel ${name} round trip`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(schema)(value).pipe(Effect.provideContext(services))
      const decoded = yield* S.decodeEffect(schema)(encoded).pipe(Effect.provideContext(services))
      assert.isTrue(
        S.toEquivalence(schema)(decoded, value),
        "pure data codecs round-trip with an empty service context, though YamlDocument's suspended schema conservatively exposes unknown services"
      )
      const pipe1 = yield* S.encodeEffect(schema)(decoded).pipe(Effect.provideContext(services))
      assert.deepStrictEqual(pipe1, encoded)
    }),
    runs
  )
})
describe("YAML barrel schema property floor", () => {
  roundTrips("YamlParseError", YamlParseError)
  roundTrips("YamlParseOptions", YamlParseOptions)
  roundTrips("YamlStringifyError", YamlStringifyError)
  roundTrips("YamlStringifyOptions", YamlStringifyOptions)
  roundTrips("YamlComposerErrorCode", YamlComposerErrorCode)
  roundTrips("YamlDiagnostic", YamlDiagnostic)
  roundTrips("YamlErrorCode", YamlErrorCode)
  roundTrips("YamlLexErrorCode", YamlLexErrorCode)
  roundTrips("YamlModifyErrorCode", YamlModifyErrorCode)
  roundTrips("YamlParseErrorCode", YamlParseErrorCode)
  roundTrips("YamlStringifyErrorCode", YamlStringifyErrorCode)
  roundTrips("YamlDirective", YamlDirective)
  roundTrips("YamlDocument", YamlDocument)
  roundTrips("YamlEdit", YamlEdit)
  roundTrips("YamlRange", YamlRange)
  roundTrips("YamlFormattingOptions", YamlFormattingOptions)
  roundTrips("YamlModificationError", YamlModificationError)
  roundTrips("StyleConflict", StyleConflict)
  roundTrips("StyleEvidence", StyleEvidence)
  roundTrips("StyleFloorTally", StyleFloorTally)
  roundTrips("StyleVoteTally", StyleVoteTally)
  roundTrips("YamlLintConfig", YamlLintConfig)
  roundTrips("YamlLintRuleSetting", YamlLintRuleSetting)
  roundTrips("YamlStyleConflictError", YamlStyleConflictError)
  roundTrips("StyleFloor", StyleFloor)
  roundTrips("StyleVote", StyleVote)
  roundTrips("YamlLintDiagnostic", YamlLintDiagnostic)
  roundTrips("YamlLintSeverity", YamlLintSeverity)
})
