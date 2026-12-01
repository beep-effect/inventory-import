/**
 * The test of `alchemy-cloudflare/01-local-dev-binds-no-retiring-class.patch`. Without the patch the local Worker
 * provider binds every Durable Object class a Worker lists, its `retiringClasses` too, though the deploy leaves out a
 * retiring class the script never had. `@alchemy.run/domain` lists each block's version 0 class as retiring, so under
 * `alchemy dev` every object of a model first moves out of an empty object of its old class, and the move fails
 * while that object still runs work: a saga's alarm keeps it busy past the 20 s the seal waits, and each take-back is
 * refused. Unpatched, the provider has no `retiringClassesNeverHosted`: it never asks which retiring class it had.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"

// The provider node finds from here: the installed one, or the copy `beep patches prove` puts beside this file.
import * as LocalWorkerProvider from "@alchemy.run/cloudflare/Workers/LocalWorkerProvider"

/** The Worker the bindings are declared on. */
const workerName = "model"

/** A Durable Object class of the Worker, by its name. */
const durableObject = (className: string) => ({
  type: "durable_object_namespace" as const,
  name: className,
  className
})

/** The class a retirement moves objects out of, kept only for that. */
const retiringClass = (className: string) => ({ group: "Catalog", className, binding: className })

describe("the local Worker provider, given a Worker that retires two classes", () => {
  it.effect(
    "leaves out the retiring class it never stored an object of, and keeps the one it did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // What `.alchemy/local` holds: the new class, and the old one that was there before the retirement.
      const stored = HashSet.make(`${workerName}-Catalog.Domain`, `${workerName}-Catalog.Import`)
      const neverHosted = LocalWorkerProvider.retiringClassesNeverHosted(
        [
          {
            data: {
              bindings: [
                durableObject("Catalog.Domain"),
                durableObject("Catalog.CreateItemsWorkflow"),
                durableObject("Catalog.Import")
              ],
              retiringClasses: [retiringClass("Catalog.CreateItemsWorkflow"), retiringClass("Catalog.Import")]
            }
          }
        ],
        workerName,
        (folder) => HashSet.has(stored, folder)
      )
      expect(neverHosted).toEqual(["Catalog.CreateItemsWorkflow"])
    })
  )
})
