import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
import type { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
import { LintContext, YamlRule } from "@beep/yaml/YamlLintRule"

import { documentStart } from "../../../src/internal/rules/documentStart.ts"

const direct: {
  (options: unknown, omitLines: boolean): (text: string) => ReadonlyArray<YamlLintDiagnostic>
  (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic>
} = dual(3, (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic> =>
  YamlLint.run(
    text,
    [
      YamlRule.make({
        id: documentStart.id,
        check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> =>
          documentStart.check(omitLines ? LintContext.make(Struct.assign(ctx, { lines: [] })) : ctx, options)
        )
      })
    ],
    YamlLintConfig.make({ rules: R.singleton(documentStart.id, "error") })
  )
)

it.effect("document-start edge cases retain diagnostics and safe fix boundaries", () =>
  Effect.sync(() => {
    assert.deepStrictEqual(YamlLint.observe("# only a comment\n", [documentStart]).votes, [])
    const result = direct("---\na: 1\n", { present: false }, true)
    assert.strictEqual(result.length, 1)
    assert.strictEqual(result[0]?.fix, undefined)
  })
)
