import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
import type { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
import { LintContext, YamlRule } from "@beep/yaml/YamlLintRule"

import { commentsSpacing } from "../../../src/internal/rules/commentsSpacing.ts"

const direct: {
  (options: unknown, omitLines: boolean): (text: string) => ReadonlyArray<YamlLintDiagnostic>
  (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic>
} = dual(3, (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic> =>
  YamlLint.run(
    text,
    [
      YamlRule.make({
        id: commentsSpacing.id,
        check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> =>
          commentsSpacing.check(omitLines ? LintContext.make(Struct.assign(ctx, { lines: [] })) : ctx, options)
        )
      })
    ],
    YamlLintConfig.make({ rules: R.singleton(commentsSpacing.id, "error") })
  )
)

it.effect("comments-spacing edge cases retain diagnostics and safe fix boundaries", () =>
  Effect.sync(() => {
    assert.deepStrictEqual(YamlLint.observe("#!/bin/yaml\n#\na: 1\n", [commentsSpacing]).votes, [])
    assert.deepStrictEqual(direct("#\n", null, false), [])
  })
)
