/**
 * All tabs serialize changes to a small enrollment index. File data never enters local storage.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { sharedStorage, storageText } from "@beep/browser/Storage"
import { browserLocks } from "@beep/browser/Window"

import { changedKey } from "@inventory/access-web/Session/Session.data"
import type { Enrollment } from "@inventory/catalog-local/Draft"
import { holdLock } from "@inventory/client/Locks.browser"

import { choose, enrollmentRefusal, selected } from "./Access.rules.ts"
import { indexKey } from "./Index.data.ts"
import { OfflineIndex } from "./values/OfflineIndex.value.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import type { Prepared } from "./values/Prepared.value.ts"

const storage = OfflineRefusal.because("Storage")

const textOf = (key: string) => sharedStorage.attempt(storageText(key))

/**
 * A new sign-in, organization or sign-out changes this value, even when no tab of the offline page is open.
 *
 * @category programs
 */
export const sessionMarker = Effect.suspend(() => Effect.fromOption(textOf(changedKey))).pipe(Effect.mapError(storage))

/**
 * The index at this very moment, or none where it cannot be read. What a page draws from it in the same step cannot be
 * older than a change the browser told it of.
 *
 * @category programs
 */
export const indexNow = (): O.Option<OfflineIndex> =>
  O.flatMap(
    textOf(indexKey),
    O.match({ onNone: () => O.some(OfflineIndex.empty), onSome: (text) => OfflineIndex.Text.decodeOption(text) })
  )

/**
 * Refuse an unreadable index. Replacing it with an empty one would lose the cleanup inventory.
 *
 * @category programs
 */
export const readIndex = Effect.suspend(() => Effect.fromOption(indexNow())).pipe(Effect.mapError(storage))

/**
 * Each transition checks the same snapshot that it replaces.
 *
 * @category models
 */
export interface IndexChange {
  readonly index: OfflineIndex
  readonly put: (next: OfflineIndex) => Effect.Effect<void, OfflineRefusal>
}

/**
 * Run a short transition exclusively. Read the latest index after acquisition and verify the write before release.
 *
 * @category programs
 */
export const withIndex = <A>(
  use: (change: IndexChange) => Effect.Effect<A, OfflineRefusal>
): Effect.Effect<A, OfflineRefusal> =>
  Effect.scoped(
    Effect.gen(function* () {
      const locks = browserLocks()
      if (O.isNone(locks)) return yield* storage()
      const held = yield* holdLock({ locks: locks.value, name: indexKey, options: { mode: "exclusive" } }).pipe(
        Effect.mapError(storage)
      )
      if (!held) return yield* storage()
      const index = yield* readIndex
      return yield* use({
        index,
        put: (next) =>
          OfflineIndex.Text.encodeEffect(next).pipe(
            Effect.mapError(storage),
            Effect.flatMap((text) => {
              if (O.isNone(sharedStorage.write(indexKey, text)) || !O.contains(sharedStorage.read(indexKey), text))
                return Effect.fail(storage())
              return Effect.void
            })
          )
      })
    })
  )

/**
 * Change the selected membership's row while the grant that asks is still the current one.
 *
 * @category programs
 */
export const updateRow = <A>(input: {
  readonly expected: Enrollment
  readonly run: (edit: {
    readonly row: Prepared
    readonly keep: (next: Prepared) => Effect.Effect<void, OfflineRefusal>
  }) => Effect.Effect<A, OfflineRefusal>
}): Effect.Effect<A, OfflineRefusal> =>
  withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<A, OfflineRefusal> {
      const { expected } = input
      const saved = selected(index)
      const refused = enrollmentRefusal({ saved, expected })
      if (O.isSome(refused)) return yield* refused.value
      const row = yield* Effect.fromOption(saved).pipe(Effect.mapError(storage))
      return yield* input.run({ row, keep: (next) => put(choose({ index, row: next })) })
    })
  )
