/**
 * Two open imports on a server the test answers for, and the press that removes one of them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { openImports, removeImportOf } from "@inventory/catalog-web/Import/Imports.atoms"

import { registryOnTime, registryStart } from "./catalog.ts"

type Imports = NonNullable<Parameters<typeof registryOnTime>[0]["endpoints"]["imports"]>

/** A page that lists these two open imports, on `time`: the test's clock, so nothing here waits for real. */
export const removalWorld = ({
  first,
  second,
  time,
  imports
}: {
  readonly first: ImportView
  readonly second: ImportView
  readonly time: Layer.Layer<never>
  readonly imports: Imports
}) =>
  registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: { open: () => Effect.succeed(OpenImports.make({ views: [first, second], older: 0 })), ...imports }
    }
  }).pipe(
    Effect.map((registry) => {
      registry.mount(openImports)
      const press = (view: ImportView) => {
        registry.mount(removeImportOf(view.id))
        registry.set(removeImportOf(view.id), view)
        return Effect.exit(AtomRegistry.getResult(registry, removeImportOf(view.id)))
      }
      return { registry, first, second, press }
    })
  )
