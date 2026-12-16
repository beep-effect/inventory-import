import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
import type { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
import { LintContext, YamlRule } from "@beep/yaml/YamlLintRule"

import { colonSpacing } from "../../../src/internal/rules/colonSpacing.ts"

const direct: {
  (options: unknown, omitLines: boolean): (text: string) => ReadonlyArray<YamlLintDiagnostic>
  (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic>
} = dual(3, (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic> =>
  YamlLint.run(
    text,
    [
      YamlRule.make({
        id: colonSpacing.id,
        check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> =>
          colonSpacing.check(omitLines ? LintContext.make(Struct.assign(ctx, { lines: [] })) : ctx, options)
        )
      })
    ],
    YamlLintConfig.make({ rules: R.singleton(colonSpacing.id, "error") })
  )
)

it.effect("colon-spacing edge cases retain diagnostics and safe fix boundaries", () =>
  Effect.sync(() => {
    assert.strictEqual(direct("a :   value\n", null, false).length, 2)
    assert.strictEqual(direct("a :   value\n", {}, false).length, 2)
    assert.strictEqual(direct("a :   value\n", { maxSpacesBefore: 1, maxSpacesAfter: 2 }, false).length, 1)
  })
)
