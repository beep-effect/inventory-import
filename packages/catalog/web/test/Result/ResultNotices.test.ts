/**
 * The Result step says why an import our own write has not finished cannot be taken back, and only once an hour has
 * passed since the confirm.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import * as React from "react"

import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ResultNotices } from "@inventory/catalog-web/Result/ResultNotices.component"
import { settle } from "@inventory/client/TestWorld"

import { registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"

it.effect(
  "an import with no stored result says it cannot be taken back yet 61 minutes after the confirm, and not at 59",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const importedAt = yield* DateTime.now
    const result = ImportResult.make({
      importedBy: "Dana Whitfield",
      importedAt,
      ...RowOutcome.Collection.countOutcomes([]),
      fixed: { rows: 0, cells: 0 },
      rows: []
    })
    // An import from before the model keeps its history in the view, so nothing else is asked for.
    const view = viewAt({ revision: 1, status: "Imported", legacyReview: true })
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    yield* settle
    const drawn = Effect.suspend(() =>
      rendered(
        React.createElement(
          RegistryContext,
          { value: registry },
          React.createElement(ResultNotices, { view, result, offered: false, availability: "Ready" })
        )
      )
    )
    const said =
      "The items from items.csv are in. Taking this import back is not possible yet because of a problem on our side that we are working on."
    yield* TestClock.adjust("59 minutes")
    const withinTheHour = yield* drawn
    expect(withinTheHour).not.toContain(said)
    yield* TestClock.adjust("2 minutes")
    const afterAnHour = yield* drawn
    expect(afterAnHour).toContain(said)
  })
)
