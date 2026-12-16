import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import { YamlDocument } from "@beep/yaml/YamlDocument"
import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint"
import type { YamlLintDiagnostic } from "@beep/yaml/YamlLintRule"
import { LintContext, YamlRule } from "@beep/yaml/YamlLintRule"
import { YamlScalar } from "@beep/yaml/YamlNode"

import { eofNewline } from "../../../src/internal/rules/eofNewline.ts"

const direct: {
  (options: unknown, omitLines: boolean): (text: string) => ReadonlyArray<YamlLintDiagnostic>
  (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic>
} = dual(3, (text: string, options: unknown, omitLines: boolean): ReadonlyArray<YamlLintDiagnostic> =>
  YamlLint.run(
    text,
    [
      YamlRule.make({
        id: eofNewline.id,
        check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> =>
          eofNewline.check(omitLines ? LintContext.make(Struct.assign(ctx, { lines: [] })) : ctx, options)
        )
      })
    ],
    YamlLintConfig.make({ rules: R.singleton(eofNewline.id, "error") })
  )
)

it.effect("eof-newline edge cases retain diagnostics and safe fix boundaries", () =>
  Effect.sync(() => {
    assert.deepStrictEqual(direct("value", {}, true), [])
  })
)

it.effect("retains the newline fix when recovered scalar text has no nonblank value line", () =>
  Effect.sync(() => {
    const text = "|+\n  content\n  "
    const diagnostics = YamlLint.run(
      text,
      [
        YamlRule.make({
          id: eofNewline.id,
          check: dual(2, (ctx: LintContext, _options: unknown): Iterable<YamlLintDiagnostic> =>
            eofNewline.check(
              LintContext.make(
                Struct.assign(ctx, {
                  document: YamlDocument.make(
                    Struct.assign(ctx.document, {
                      contents: YamlScalar.make({
                        value: "\n",
                        style: "block-literal",
                        chomp: "keep",
                        offset: 0,
                        length: text.length
                      })
                    })
                  )
                })
              ),
              {}
            )
          )
        })
      ],
      YamlLintConfig.make({ rules: R.singleton(eofNewline.id, "error") })
    )
    assert.strictEqual(diagnostics.length, 1)
    assert.strictEqual(diagnostics[0]?.fix?.content, "\n")
  })
)
