import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { YamlParseError } from "@beep/yaml/Yaml"
import { YamlParseOptions } from "@beep/yaml/Yaml"
import { YamlDocument } from "@beep/yaml/YamlDocument"
import { LintContext } from "@beep/yaml/YamlLintRule"

import { keyDuplicates } from "../../../src/internal/rules/keyDuplicates.ts"

it.effect(
  "complex mapping keys are traversed without inventing scalar duplicate identities",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, YamlParseError> {
    const text = "? [a, b]\n: one\n? [a, b]\n: two\n"
    const document = yield* YamlDocument.parse(text, YamlParseOptions.make({ uniqueKeys: false }))
    assert.deepStrictEqual(keyDuplicates.check(LintContext.make({ text, document, lines: [], tokens: [] }), {}), [])
  })
)
