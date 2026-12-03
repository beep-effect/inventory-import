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
        const beginUpload: ImportStoreShape["beginUpload"] = imports.beginUpload
        const findUpload: ImportStoreShape["findUpload"] = imports.findUpload
        const putChunk: ImportStoreShape["putChunk"] = imports.putChunk
        const uploadChunks: ImportStoreShape["uploadChunks"] = imports.uploadChunks
        const finishUpload: ImportStoreShape["finishUpload"] = imports.finishUpload
        const discardUpload: ImportStoreShape["discardUpload"] = imports.discardUpload
        const find: ImportStoreShape["find"] = imports.find
        const listOpen: ImportStoreShape["listOpen"] = imports.listOpen
        const listPast: ImportStoreShape["listPast"] = imports.listPast
        const remove: ImportStoreShape["remove"] = imports.remove
        const decisions: ImportStoreShape["decisions"] = dual(2, (...args: Parameters<ImportStoreShape["decisions"]>) =>
          MutableRef.get(importStore).decisions(...args)
        )
        const decide: ImportStoreShape["decide"] = dual(5, (...args: Parameters<ImportStoreShape["decide"]>) =>
          MutableRef.get(importStore).decide(...args)
        )
        const choices: ImportStoreShape["choices"] = imports.choices
        const matchColumn: ImportStoreShape["matchColumn"] = dual(
          5,
          (...args: Parameters<ImportStoreShape["matchColumn"]>) => MutableRef.get(importStore).matchColumn(...args)
        )
        const createdRows: ImportStoreShape["createdRows"] = imports.createdRows
        const reopen: ImportStoreShape["reopen"] = imports.reopen
        const changes: ImportStoreShape["changes"] = imports.changes
        const table: ImportStoreShape["table"] = imports.table
        const storedAmong: ImportStoreShape["storedAmong"] = imports.storedAmong
        const fixed: ImportStoreShape["fixed"] = imports.fixed
        const commit: ImportStoreShape["commit"] = Effect.fn("ImportStore.commit")(
          (write: Parameters<ImportStoreShape["commit"]>[0]) => MutableRef.get(importStore).commit(write)
        )
        const takeBack: ImportStoreShape["takeBack"] = imports.takeBack
        const failed: ImportStoreShape["failed"] = imports.failed
        const confirmFailed: ImportStoreShape["confirmFailed"] = imports.confirmFailed
        const history: ImportStoreShape["history"] = imports.history
        const takeBackState: ImportStoreShape["takeBackState"] = imports.takeBackState
        const takeBackCounts: ImportStoreShape["takeBackCounts"] = imports.takeBackCounts
        const outcomes: ImportStoreShape["outcomes"] = imports.outcomes
        const items: ImportStoreShape["items"] = imports.items
        const recordDownload: ImportStoreShape["recordDownload"] = imports.recordDownload
        return ImportStore.of({
          recordDownload,
          beginUpload,
          findUpload,
          putChunk,
          uploadChunks,
          finishUpload,
          discardUpload,
          find,
          listOpen,
          listPast,
          remove,
          decisions,
          decide,
          choices,
          matchColumn,
          createdRows,
          reopen,
          changes,
          table,
          storedAmong,
          fixed,
          commit,
          takeBack,
          failed,
          confirmFailed,
          history,
          takeBackState,
          takeBackCounts,
          outcomes,
          items
        })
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
