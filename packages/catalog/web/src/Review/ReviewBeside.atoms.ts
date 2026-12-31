/**
 * What an act on an import changes beside its review: the import's own view and the member's undo history. The rule this
 * file protects: each act has both asked for after it, and the view never while a review of the import is asked for again.
 * Neither answer names the change it holds, so what is known of them is when they were last asked for.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { apiRuntime, later, press as submit } from "@inventory/client/Api.runtime"
import { waitUntil } from "@inventory/client/Member.runtime"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { readReviewHistory } from "../Draft/ReviewHistoryAct.rules.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"

/** One import on one page. */
interface PageImport {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}

/**
 * The longest one request waits for another to end before it leaves beside it: a request that hangs holds nothing for
 * good.
 *
 * @category constants
 */
export const waitsAtMost = Duration.seconds(30)

/**
 * The steps the member can undo and redo on an import, as the model has them.
 *
 * @category constructors
 */
export const reviewHistoryOf = perKey((id: ImportId) =>
  catalogModel.queried((client) => readReviewHistory({ client, importId: id }), {
    keep: "Page",
    reactivityKeys: catalogKeys.importRead(id)
  })
)

/** What this page knows of its requests for an import's view and its undo history. */
interface BesideAsked {
  /** How many times both were asked for. */
  readonly count: number
  /** The change the review on screen held as they were last asked for: their answers hold every act up to it. */
  readonly holds: number
  /** Whether they are asked for once the review that is out has ended. */
  readonly afterReview: boolean
}

const besideAskedOf = perKey((_id: ImportId) =>
  Atom.make(() => MutableRef.make<BesideAsked>({ count: 0, holds: 0, afterReview: false })).pipe(Atom.keepAlive)
)

/**
 * Asks for the import's view and the undo history now.
 *
 * @category programs
 */
export const askBeside = ({ registry, id }: PageImport): void => {
  const change = importReviewOf(id)
    .peek(registry)
    .pipe(O.match({ onNone: () => 0, onSome: ({ place }) => place.change }))
  MutableRef.update(registry.get(besideAskedOf(id)), ({ afterReview, count, holds }) => ({
    afterReview,
    count: count + 1,
    holds: Num.max(holds, change)
  }))
  importViewOf(id).askAgain(registry, O.none())
  registry.refresh(reviewHistoryOf(id))
}

/** Asks for both once the review that is out has landed or failed. */
const besideAfterReview = apiRuntime.fn<PageImport>()(
  ({ registry, id }) =>
    waitUntil({ registry, atom: importReviewOf(id), ready: ({ waiting }) => !waiting }).pipe(
      Effect.timeoutOption(waitsAtMost),
      Effect.andThen(Effect.sync(() => askBeside({ registry, id }))),
      Effect.ensuring(
        Effect.sync(() => MutableRef.update(registry.get(besideAskedOf(id)), Struct.assign({ afterReview: false })))
      )
    ),
  { concurrent: true }
)

/**
 * Asks for the review again where the page holds one, and for the import's view once it has landed or failed: the
 * review of a large file is most of what the server can hold at once. The undo history is a small read and is asked for
 * at once as well, so that the person can take back the act they just made.
 *
 * @category programs
 */
export const askReviewAgain = ({ registry, id }: PageImport): void => {
  const asked = registry.get(besideAskedOf(id))
  const review = importReviewOf(id)
  if (registry.getNodes().has(review)) registry.refresh(review)
  registry.refresh(reviewHistoryOf(id))
  if (MutableRef.get(asked).afterReview) return
  MutableRef.update(asked, Struct.assign({ afterReview: true }))
  submit({ registry, write: besideAfterReview, value: { registry, id }, ended: () => undefined })
}

/** An act the page heard of, and what it knew of its requests then. */
interface ActHeard extends PageImport {
  readonly change: number
  readonly count: number
  /** Whether this tab is sending acts, whose saves ask for both by themselves. */
  readonly sending: Atom.Atom<boolean>
}

/** Asks for both for an act heard, once this tab sends nothing, unless a request since then answers for the act. */
const besideAfterAct = apiRuntime.fn<ActHeard>()(
  ({ registry, id, change, count, sending }) =>
    waitUntil({ registry, atom: sending, ready: (isSending) => !isSending }).pipe(
      Effect.timeoutOption(waitsAtMost),
      Effect.andThen(
        Effect.sync(() => {
          const asked = MutableRef.get(registry.get(besideAskedOf(id)))
          if (asked.afterReview || asked.count > count || asked.holds >= change) return
          askBeside({ registry, id })
        })
      )
    ),
  { concurrent: true }
)

/**
 * Takes an act a follower of the import hears of, whoever made it, and has the import's view and the undo history asked
 * for once after it.
 *
 * **Details**
 *
 * An act of this tab is heard while its save is still being read back, and that save asks for both: so an act heard
 * while this tab sends waits until the sending stops, and is asked for then only where no request has left since. A
 * group's act is heard twice under one number; the second time is answered for by a request that left after a review
 * holding that number. A save that hangs holds an act back for `waitsAtMost` and no longer.
 *
 * @category programs
 */
export const heardBeside = ({ registry, id, change, sending }: Omit<ActHeard, "count">): void => {
  const { count } = MutableRef.get(registry.get(besideAskedOf(id)))
  later(registry, () =>
    submit({
      registry,
      write: besideAfterAct,
      value: { registry, id, change, count, sending },
      ended: () => undefined
    })
  )
}
