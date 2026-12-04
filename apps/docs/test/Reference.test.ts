/**
 * The public reference includes exported module entrypoints even when they expose no declaration records.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { DocModel } from "@beep/doc-model/DocModel.schema"

import { markdownOf, packageLlms, referenceOf, rootLlms } from "../src/Reference.rules.ts"

const base = {
  packageName: "@fixture/docs",
  hash: Str.repeat(64)("a"),
  kind: null,
  description: { lead: "A module entrypoint.", whenToUse: null, details: null, gotchas: null },
  examples: [],
  tags: { category: null, deprecated: null, default: null },
  see: [],
  links: [],
  diagnostics: []
}

it.effect(
  "publishes the root and the public subpath, with a twin and an agent index",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const model = yield* S.decodeUnknownEffect(DocModel)({
      version: 1,
      generatedBy: "@beep/repo-cli",
      generatedAt: "2026-12-04T12:00:00.000Z",
      inputHash: null,
      modules: [
        { ...base, id: "module:@fixture/docs", moduleName: "@fixture/docs", file: "src/index.ts", public: true },
        {
          ...base,
          id: "module:@fixture/docs/Other",
          moduleName: "@fixture/docs/Other",
          file: "src/Other.ts",
          public: true
        },
        { ...base, id: "module:@fixture/docs/internal", moduleName: "@fixture/docs/internal", file: "src/internal.ts" }
      ],
      apis: []
    })
    const reference = referenceOf(model)
    expect(A.map(reference.modules, ({ path }) => path)).toEqual([
      "/reference/@fixture/docs/modules/",
      "/reference/@fixture/docs/modules/Other/"
    ])
    const [pkg] = reference.packages
    const [page] = reference.modules
    const origin = "https://example.invalid"
    expect(rootLlms({ reference, origin })).toContain("/reference/@fixture/docs/llms.txt")
    assertDefined(pkg)
    assertDefined(page)
    expect(packageLlms({ pkg, origin })).toContain("/reference/@fixture/docs/modules/Other/index.md")
    expect(markdownOf({ page, hrefs: reference.hrefs })).toContain("# @fixture/docs\n\nA module entrypoint.")
  })
)
