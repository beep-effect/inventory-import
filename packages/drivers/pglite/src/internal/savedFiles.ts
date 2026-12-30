/**
 * PGlite runs a statement in memory and then copies the files it changed to IndexedDB. A copy the browser refused does
 * not undo the statement, and the next copy that succeeds would store it after all. From the first refusal on, these
 * files copy nothing more, so the last saved state stays the last.
 *
 * @packageDocumentation
 */

import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import { IdbFs } from "@electric-sql/pglite"

/**
 * Whether the browser refused to store something because no room was left.
 *
 * @category predicates
 */
export const isFull = (cause: unknown) => cause instanceof DOMException && cause.name === "QuotaExceededError"

interface Refusal {
  /** Whether the browser named its storage limit as the reason. */
  readonly isFull: boolean
  readonly cause: unknown
}

/**
 * The files of one open database in IndexedDB.
 *
 * @category models
 */
export class SavedFiles extends IdbFs {
  readonly #refusal = MutableRef.make(O.none<Refusal>())
  readonly #copies: boolean

  constructor(input: { readonly name: string; readonly copies: boolean }) {
    super(input.name)
    this.#copies = input.copies
  }

  /** Whether a full disk was the reason of the first refused copy, or none while every copy was stored. */
  get refusedAsFull(): O.Option<boolean> {
    return this.#refusal.pipe(
      MutableRef.get,
      O.map((refusal) => refusal.isFull)
    )
  }

  override syncToFs(): Promise<void> {
    const refusal = MutableRef.get(this.#refusal)
    // A statement whose files were not copied must not report success.
    if (O.isSome(refusal)) return Promise.reject(refusal.value.cause)
    if (!this.#copies) return Promise.resolve()
    return super.syncToFs().catch((cause: unknown) => {
      MutableRef.set(this.#refusal, O.some({ cause, isFull: isFull(cause) }))
      return Promise.reject(cause)
    })
  }
}
