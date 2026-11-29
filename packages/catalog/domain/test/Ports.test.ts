/**
 * `handlersOf` is the check that keeps the catalog's handlers on its ports: a handler that yields anything else does
 * not compile where it is registered.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"

import { expectTypeOf } from "vitest"

import { handlersOf } from "@inventory/catalog-domain/Catalog.ports"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"

/** What the service outside the ports holds: one number. */
interface ElsewhereShape {
  /** A number a handler could read past the ports. */
  readonly n: number
}

class Elsewhere extends Context.Service<Elsewhere, ElsewhereShape>()(
  "@inventory/catalog-domain/test/Ports.test/Elsewhere"
) {}

describe("handlersOf", () => {
  it("takes a handler on the ports and refuses one that reaches past them", () => {
    const onPorts = Effect.fnUntraced(function* (): Effect.fn.Return<ImportStoreShape, never, ImportStore> {
      const store = yield* ImportStore
      return store
    })
    const past = Effect.fnUntraced(function* (): Effect.fn.Return<number, never, Elsewhere> {
      const elsewhere = yield* Elsewhere
      return elsewhere.n
    })
    expect(handlersOf({ onPorts }).onPorts).toBe(onPorts)
    // What `handlersOf` takes is the check, so it is asked of the types: nothing that reaches past the ports is
    // ever handed to it, here or anywhere.
    expectTypeOf({ onPorts }).toExtend<Parameters<typeof handlersOf>[0]>()
    expectTypeOf({ past }).not.toExtend<Parameters<typeof handlersOf>[0]>()
  })
})
