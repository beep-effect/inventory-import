/**
 * Prepare and send a column match from the state shown on either import screen.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Open } from "@inventory/catalog-domain/Import/Import.state"
import { registryOf } from "@inventory/client/Api.atoms"
import { press } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { toastCause } from "@inventory/client/Toast.browser"

import { catalogRuntime } from "../Catalog.runtime.ts"
import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { importMatching, sendColumnMatchOf } from "../Import/Imports.atoms.ts"
import { modelColumnPick } from "./ColumnMatch.rules.ts"

/**
 * The visible matching and the same command press on Match and Review.
 *
 * @category constructors
 */
export function useColumnMatch({ id, table }: { readonly id: ImportId; readonly table: StagedTable }) {
  const write = sendColumnMatchOf(id)
  const sending = useAtomValue(write).waiting
  const pending = useAtomValue(importMatching.pending(id))
  const live = useAtomValue(importMatching.shown(id))
  const registry = useAtomValue(registryOf)
  const showFailure = (cause: Parameters<typeof toastCause>[0]) => {
    const reader = registry.get(readerWording)
    toastCause(cause, { lead: O.none(), reader, refusal: importRefusalFor(reader) })
  }
  const head = StagedHead.make(table)
  const open = live.pipe(
    AsyncResult.value,
    O.flatMap(({ state }) => O.liftPredicate(state, S.is(Open)))
  )
  const matching = sending || A.isReadonlyArrayNonEmpty(pending)

  const match = ({
    done,
    ...input
  }: {
    readonly field: Field
    readonly column: O.Option<number>
    readonly done?: () => void
  }) => {
    if (O.isNone(open) || matching) {
      done?.()
      return
    }
    catalogRuntime().runFork(
      modelColumnPick({ importId: id, state: open.value, head, ...input }).pipe(
        Effect.matchCause({
          onFailure: (cause) => {
            done?.()
            showFailure(cause)
          },
          onSuccess: (value) =>
            press({
              registry,
              write,
              value,
              ended: (exit) => {
                done?.()
                if (Exit.isFailure(exit)) showFailure(exit.cause)
              }
            })
        })
      )
    )
  }
  return { head, open, matching, match }
}
