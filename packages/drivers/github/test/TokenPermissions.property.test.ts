import { assert, describe, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import {
  ExtraPermission,
  PermissionGap,
  PermissionLevel,
  PermissionResult,
  TokenPermissionError,
  TokenPermissionErrorKind,
  TokenPermissions
} from "@beep/github/TokenPermissions"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("TokenPermissions schema property floor", () => {
  roundTrips({ name: "PermissionLevel", schema: PermissionLevel })
  roundTrips({ name: "PermissionGap", schema: PermissionGap })
  roundTrips({ name: "ExtraPermission", schema: ExtraPermission })
  roundTrips({ name: "PermissionResult", schema: PermissionResult })
  roundTrips({ name: "TokenPermissionErrorKind", schema: TokenPermissionErrorKind })
  roundTrips({ name: "TokenPermissionError", schema: TokenPermissionError })
  roundTrips({ name: "TokenPermissions", schema: TokenPermissions })
})

const GitHubPermissions = S.Record(S.String, S.Union([PermissionLevel, S.String]))

const GitHubPermissionsJson = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

it.effect.prop(
  "permission normalization is idempotent and faithful through JSON, including own __proto__ grants",
  [Arbitrary.schema(GitHubPermissions)],
  Effect.fnUntraced(function* ([permissions]): Effect.fn.Return<void, S.SchemaError> {
    const input = { ...permissions, ["__proto__"]: "admin", contents: "write" }
    const parsed = TokenPermissions.fromGitHub(input)
    assert.deepStrictEqual(parsed.granted, R.filter(input, PermissionLevel.is))
    assert.deepStrictEqual(TokenPermissions.fromGitHub(parsed.granted).granted, parsed.granted)
    const text = yield* GitHubPermissionsJson.encodeEffect(parsed.granted)
    const decoded = yield* GitHubPermissionsJson.decodeEffect(text)
    const reparsed = TokenPermissions.fromGitHub(decoded)
    assertTrue(TokenPermissions.equivalence(reparsed, parsed))
    assert.isTrue(R.has(reparsed.granted, "__proto__"))
    assertSome(R.get(reparsed.granted, "__proto__"), "admin")
  }),
  runs
)
