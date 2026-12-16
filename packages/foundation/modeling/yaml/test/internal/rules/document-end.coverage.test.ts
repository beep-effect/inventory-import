import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
import type { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
import { LintContext, YamlRule } from "@beep/yaml/YamlLintRule"

import { documentEnd } from "../../../src/internal/rules/documentEnd.ts"

const direct: {
  (options: unknown, omitLines: boolean): (text: string) => ReadonlyArray<YamlLintDiagnostic>
  (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic>
} = dual(3, (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic> =>
  YamlLint.run(
    text,
    [
      YamlRule.make({
        id: documentEnd.id,
        check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> =>
          documentEnd.check(omitLines ? LintContext.make(Struct.assign(ctx, { lines: [] })) : ctx, options)
        )
      })
    ],
    YamlLintConfig.make({ rules: R.singleton(documentEnd.id, "error") })
  )
)

it.effect("document-end edge cases retain diagnostics and safe fix boundaries", () =>
  Effect.sync(() => {
    assert.deepStrictEqual(YamlLint.observe("", [documentEnd]).votes, [])
    assert.deepStrictEqual(YamlLint.observe("# only a comment\n", [documentEnd]).votes, [])
    const missing = direct("value", {}, true)
    assert.strictEqual(missing[0]?.line, 0)
    assert.strictEqual(missing[0]?.character, 0)
    const newline = direct("value\n", {}, true)
    assert.strictEqual(newline[0]?.line, 1)
    assert.strictEqual(newline[0]?.character, 0)
    const forbidden = direct("...\n", { present: false }, true)
    assert.strictEqual(forbidden.length, 1)
    assert.strictEqual(forbidden[0]?.fix, undefined)
    const inline = direct("... # keep\n", { present: false }, false)
    assert.strictEqual(inline.length, 1)
    assert.strictEqual(inline[0]?.fix, undefined)
  })
)
