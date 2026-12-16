import { assert, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { BackendIds, backendIdsFrom, misconfiguredDetail, resultsBackend } from "../../src/internal/actionsResults.ts"
import { $I } from "../../src/internal/identity.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const identifier = Arbitrary.schema(S.NonEmptyString).pipe(Arbitrary.map(Base64Url.encode))
const ClaimsJson = S.fromJsonString(S.Struct({ scp: S.String })).pipe(
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

// The two words a misconfiguration diagnostic names.
class DiagnosticFields extends S.Opaque<DiagnosticFields, { readonly brand: unique symbol }>()(
  S.Struct({ variable: S.String, service: S.String }).pipe(
    $I.annotate("ActionsResultsDiagnosticFields", {
      description: "The variable and the service a misconfiguration diagnostic names."
    })
  )
) {}

declare namespace DiagnosticFields {
  interface Encoded {
    readonly variable: string
    readonly service: string
  }
}

// The diagnostic's two words, read back from unknown input.
const DiagnosticFieldsDecoder = DiagnosticFields.pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const DIAGNOSTIC = /^(.*?) is not set — the (.*?) is only reachable from a `uses:` step, never from `run:`$/su

// An unsigned runtime token scoped to one run and job.
const tokenFor = (ids: { readonly run: string; readonly job: string }): Effect.Effect<string, S.SchemaError> =>
  Effect.map(
    ClaimsJson.encodeEffect({ scp: `Actions.Results:${ids.run}:${ids.job}` }),
    (text) => `e30.${Base64Url.encode(text)}.sig`
  )

const parseDiagnostic = (text: string): Effect.Effect<DiagnosticFields, S.SchemaError> =>
  DiagnosticFieldsDecoder.decodeUnknownEffect(
    O.match(Str.match(DIAGNOSTIC)(text), {
      onNone: () => ({}),
      onSome: (match) => ({ variable: match[1], service: match[2] })
    })
  )

const formatDiagnostic = (value: DiagnosticFields.Encoded): string => misconfiguredDetail(value.variable, value.service)

it.effect.prop(
  "backend scope parsing preserves both IDs and is stable through canonical serialization",
  [identifier, identifier],
  Effect.fnUntraced(function* ([run, job]): Effect.fn.Return<void, S.SchemaError> {
    const token = yield* tokenFor({ run, job })
    const parsed = backendIdsFrom(token)
    assertSuccess(parsed, BackendIds.make({ workflowRunBackendId: run, workflowJobRunBackendId: job }))
    const ids = Result.getOrThrow(parsed)
    const again = yield* tokenFor({ run: ids.workflowRunBackendId, job: ids.workflowJobRunBackendId })
    assertSuccess(backendIdsFrom(again), ids)
  }),
  runs
)
it.layer(MemoryFileSystem.layer, { timeout: "30 seconds" })((it) => {
  it.effect.prop(
    "results URL normalization is idempotent and preserves the backend and token scope",
    [identifier, identifier],
    Effect.fnUntraced(function* ([run, job]): Effect.fn.Return<void, S.SchemaError | string, FileSystem.FileSystem> {
      const token = yield* tokenFor({ run, job })
      const read = (url: string) =>
        Effect.flatMap(
          ActionEnvironment.makeTest({ ACTIONS_RESULTS_URL: url, ACTIONS_RUNTIME_TOKEN: token }),
          resultsBackend
        )
      const first = yield* read(`https://example/${run}`)
      const second = yield* read(first.baseUrl)
      assert.strictEqual(first.baseUrl, `https://example/${run}/`)
      assert.strictEqual(second.baseUrl, first.baseUrl)
      assertSuccess(second.backendIds, BackendIds.make({ workflowRunBackendId: run, workflowJobRunBackendId: job }))
    }),
    runs
  )
})
it.effect.prop(
  "misconfiguration formatting preserves arbitrary variable and service text",
  [Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([variable, service]): Effect.fn.Return<void> {
    const rendered = misconfiguredDetail(variable, service)
    assert.strictEqual(
      rendered,
      `${variable} is not set — the ${service} is only reachable from a \`uses:\` step, never from \`run:\``
    )
    assert.strictEqual(misconfiguredDetail(service)(variable), rendered)
  }),
  runs
)

it.effect.prop(
  "canonical misconfiguration diagnostics are idempotent through parsing and preserve both fields",
  [identifier, identifier],
  Effect.fnUntraced(function* ([variable, service]): Effect.fn.Return<void, S.SchemaError> {
    const text = formatDiagnostic({ variable, service })
    const parsed = yield* parseDiagnostic(text)
    assert.deepStrictEqual(
      parsed,
      DiagnosticFields.make({ variable, service }),
      "base64url identifiers hold neither sentence delimiter, so parsing the real renderer output inverts it"
    )
    const reformatted = formatDiagnostic(parsed)
    assert.strictEqual(reformatted, text)
    const reparsed = yield* parseDiagnostic(reformatted)
    assert.strictEqual(formatDiagnostic(reparsed), reformatted)
    const parsedAgain = yield* parseDiagnostic(reformatted)
    assert.deepStrictEqual(parsedAgain, parsed)
  }),
  runs
)
