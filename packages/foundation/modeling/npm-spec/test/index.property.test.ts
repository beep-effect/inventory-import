import { describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
import type { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
import { WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"

import { defaultRuns } from "./support/fcRuns.ts"

const Default = Layer.mergeAll(CatalogResolver.noop, WorkspaceResolver.noop)

describe("npm entrypoint default layer properties", () => {
  it.layer(Default, { timeout: "30 seconds" })("composite default", (it) => {
    it.effect.prop(
      "both resolvers succeed with None for arbitrary packages and default or named catalogs",
      [Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
      Effect.fnUntraced(function* ([packageName, catalogName]): Effect.fn.Return<
        void,
        CatalogAssemblyError | DependencyResolutionError,
        CatalogResolver | WorkspaceResolver
      > {
        const catalog = yield* CatalogResolver
        const workspace = yield* WorkspaceResolver
        const defaultRange = yield* catalog.rangeOf(packageName, O.none())
        assertNone(defaultRange)
        const namedRange = yield* catalog.rangeOf(packageName, O.some(catalogName))
        assertNone(namedRange)
        const workspaceVersion = yield* workspace.versionOf(packageName)
        assertNone(workspaceVersion)
      }),
      defaultRuns
    )
  })
})
