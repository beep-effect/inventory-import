/**
 * Two open imports on a server the test answers for, and the press that removes one of them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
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
  readonly first: OpenImportLine
  readonly second: OpenImportLine
  readonly time: Layer.Layer<never>
  readonly imports: Imports
}) =>
  registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: { open: () => Effect.succeed(OpenImports.make({ imports: [first, second], older: 0 })), ...imports }
    }
  }).pipe(
    Effect.map((registry) => {
      registry.mount(openImports)
      const press = (line: OpenImportLine) => {
        registry.mount(removeImportOf(line.id))
        registry.set(removeImportOf(line.id), line)
        return Effect.exit(AtomRegistry.getResult(registry, removeImportOf(line.id)))
      }
      return { registry, first, second, press }
    })
  )
