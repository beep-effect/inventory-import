/**
 * Endpoint fixtures whose store or row reader can be installed after a scenario has staged its data.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"

import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { ItemsOfRow } from "@inventory/catalog-domain/Review/ItemsOfRow.reference"
import type { ItemsOfRow as ItemsOfRowShape } from "@inventory/catalog-domain/Review/Review.rules"
import type { SuggestionStoreShape } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"

type Imports = Effect.Success<typeof importsEndpoints>

export interface InstrumentedImportsShape {
  readonly withImportStore: (store: ImportStoreShape) => Imports
  readonly withSuggestionStore: (store: SuggestionStoreShape) => Imports
  readonly withItemsOfRow: (reader: ItemsOfRowShape) => Imports
}

/** One set of alternate endpoints for a test. The original ports remain available to competing requests. */
export class InstrumentedImports extends Context.Service<InstrumentedImports, InstrumentedImportsShape>()(
  "@inventory/catalog-domain/test/instrumentedImports"
) {}

export const instrumentedImports = Layer.effect(
  InstrumentedImports,
  Effect.gen(function* () {
    const imports = yield* ImportStore
    const suggestions = yield* SuggestionStore
    const read = yield* ItemsOfRow
    const importStore = MutableRef.make(imports)
    const suggestionStore = MutableRef.make(suggestions)
    const itemsOfRow = MutableRef.make(read)
    const readRow: ItemsOfRowShape = (input) => MutableRef.get(itemsOfRow)(input)
    const doubles = Layer.mergeAll(
      Layer.sync(ImportStore, () => {
        const decisions: ImportStoreShape["decisions"] = dual(2, (...args: Parameters<ImportStoreShape["decisions"]>) =>
          MutableRef.get(importStore).decisions(...args)
        )
        const commit: ImportStoreShape["commit"] = Effect.fn("ImportStore.commit")(
          (write: Parameters<ImportStoreShape["commit"]>[0]) => MutableRef.get(importStore).commit(write)
        )
        // Every other operation is the original store's; only these two follow the store a test installs.
        return ImportStore.of({ ...imports, decisions, commit })
      }),
      Layer.sync(SuggestionStore, () => {
        const list: SuggestionStoreShape["list"] = dual(2, (...args: Parameters<SuggestionStoreShape["list"]>) =>
          MutableRef.get(suggestionStore).list(...args)
        )
        const store: SuggestionStoreShape["store"] = suggestions.store
        return SuggestionStore.of({ list, store })
      }),
      Layer.succeedContext(Context.make(ItemsOfRow, readRow))
    )
    const context = yield* Layer.build(doubles)
    const instrumented = yield* Effect.provideContext(importsEndpoints, context)
    const withImportStore: InstrumentedImportsShape["withImportStore"] = (store) => {
      MutableRef.set(importStore, store)
      return instrumented
    }
    const withSuggestionStore: InstrumentedImportsShape["withSuggestionStore"] = (store) => {
      MutableRef.set(suggestionStore, store)
      return instrumented
    }
    const withItemsOfRow: InstrumentedImportsShape["withItemsOfRow"] = (reader) => {
      MutableRef.set(itemsOfRow, reader)
      return instrumented
    }
    return InstrumentedImports.of({ withImportStore, withSuggestionStore, withItemsOfRow })
  })
)
