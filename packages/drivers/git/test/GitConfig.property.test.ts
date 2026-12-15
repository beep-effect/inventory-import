import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  GitConfig,
  GitConfigDiagnostic,
  GitConfigEditError,
  GitConfigEntry,
  GitConfigInclude,
  GitConfigParseError,
  GitConfigSection
} from "@beep/git/GitConfig"
import { Gitmodules, GitmodulesEntry } from "@beep/git/Gitmodules"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("GitConfig property floor", () => {
  roundTrips({ name: "GitConfigDiagnostic", schema: GitConfigDiagnostic })
  roundTrips({ name: "GitConfigParseError", schema: GitConfigParseError })
  roundTrips({ name: "GitConfigEditError", schema: GitConfigEditError })
  roundTrips({ name: "GitConfigEntry", schema: GitConfigEntry })
  roundTrips({ name: "GitConfigSection", schema: GitConfigSection })
  roundTrips({ name: "GitConfigInclude", schema: GitConfigInclude })
  roundTrips({ name: "GitConfig", schema: GitConfig })

  it.effect.prop(
    "parse and stringify preserve bytes, indexed structure and formatting idempotence",
    [Arbitrary.schema(GitmodulesEntry)],
    Effect.fnUntraced(function* ([entry]): Effect.fn.Return<void, GitConfigParseError> {
      const canonical = Gitmodules.make({ entries: [entry] }).stringify()
      const text = `﻿# preserved comment\r\n\r\n${Str.replaceAll("\n", "\r\n")(canonical)}# trailing comment`
      const parsed = yield* GitConfig.parse(text)
      assert.strictEqual(parsed.stringify(), text)
      const reparsed = yield* GitConfig.parse(parsed.stringify())
      assertTrue(S.toEquivalence(GitConfig)(reparsed, parsed))
      assert.strictEqual(reparsed.stringify(), parsed.stringify())
      assert.deepStrictEqual(GitConfig.parseResult(text), GitConfig.parseResult(reparsed.stringify()))
    }),
    runs
  )

  it.effect.prop(
    "surgical edits preserve surrounding comments and encoded field values",
    [Arbitrary.schema(GitmodulesEntry)],
    Effect.fnUntraced(function* ([entry]): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      const text = "# before\n[core]\n\turl = old # inline\n# after\n"
      const parsed = yield* GitConfig.parse(text)
      const edited = yield* Effect.fromResult(parsed.set({ section: "core", key: "url", value: entry.url }))
      assertTrue(Str.startsWith("# before\n[core]\n\turl = ")(edited.stringify()))
      assertTrue(Str.endsWith(" # inline\n# after\n")(edited.stringify()))
      assert.deepStrictEqual(edited.getAll({ section: "core", key: "url" }), [entry.url])
      const repeated = yield* Effect.fromResult(edited.set({ section: "core", key: "url", value: entry.url }))
      assert.strictEqual(repeated.stringify(), edited.stringify())
    }),
    runs
  )
})
