/**
 * One card of the first screen as it is drawn while its count is out, and once the count failed: what a person can do
 * with the file never waits for the count.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { openCounts } from "@inventory/catalog-web/Upload/OpenCounts.atoms"
import { OpenImport } from "@inventory/catalog-web/Upload/OpenImport.component"
import { settle } from "@inventory/client/TestWorld"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importNo, lineAt, registryOnTestClock, registryStart } from "../support/catalog.ts"

vi.hoisted(() => {
  Object.assign(globalThis, { window: new EventTarget() })
})

describe("a card whose count failed", () => {
  it.effect(
    "says so and still offers Remove and Continue, as it did while the count was out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const line = lineAt({ id: importNo(71), fileName: "stock.csv", rowCount: 200 })
      const answer = yield* Deferred.make<ImportView, StorageUnavailable>()
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            open: () => Effect.succeed(OpenImports.make({ imports: [line], older: 0 })),
            get: () => Deferred.await(answer)
          }
        }
      })
      registry.mount(openCounts)
      yield* settle
      const drawn = () => {
        const card = React.createElement(OpenImport, { line, lead: true, canImport: true })
        const markup = ReactDOMServer.renderToStaticMarkup(
          React.createElement(RegistryContext.Provider, { value: registry }, card)
        )
        return markup
      }
      expect(drawn()).toContain("Counting the rows left to decide")
      expect(drawn()).toContain("Remove")
      yield* Deferred.fail(answer, StorageUnavailable.make({ during: "Read" }))
      yield* settle
      expect(drawn()).toContain("The rows left to decide could not be counted")
      expect(drawn()).toContain("Remove")
      expect(drawn()).toContain("Continue")
    })
  )
})
