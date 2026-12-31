/**
 * Endpoint fixtures whose review of an import can be put in place after a scenario has staged its data.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"

import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"

type Imports = Effect.Success<typeof importsEndpoints>
type Reviewed = ImportCommandsShape["reviewed"]

export interface InstrumentedImportsShape {
  readonly withReviewed: (reviewed: Reviewed) => Imports
}

/** One set of alternate endpoints for a test. The original ports remain available to competing requests. */
export class InstrumentedImports extends Context.Service<InstrumentedImports, InstrumentedImportsShape>()(
  "@inventory/catalog-domain/test/instrumentedImports"
) {}

export const instrumentedImports = Layer.effect(
  InstrumentedImports,
  Effect.gen(function* () {
    const commands = yield* ImportCommands
    const current = MutableRef.make(commands.reviewed)
    const reviewed: Reviewed = (input) => MutableRef.get(current)(input)
    const instrumented = yield* importsEndpoints.pipe(
      Effect.provideService(ImportCommands, ImportCommands.of({ ...commands, reviewed }))
    )
    const withReviewed: InstrumentedImportsShape["withReviewed"] = (next) => {
      MutableRef.set(current, next)
      return instrumented
    }
    return InstrumentedImports.of({ withReviewed })
  })
)
