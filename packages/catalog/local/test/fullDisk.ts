/**
 * A database whose browser has no room left. The driver's own tests prove what happens to the files. Here a refused
 * save is rolled back and the engine counts as closed, so a test sees what the worker does about it, in order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import type { Builders, DatabaseShape } from "@beep/pglite/Database"
import { Database, DatabaseFailure } from "@beep/pglite/Database"

import type { OwnerAccess } from "@inventory/catalog-local/Draft"

import { $I } from "../src/internal/identity.ts"
import { memory } from "./ownedTabs.ts"

/** The disk under the worker's database, as a test holds it. */
export interface DiskShape {
  /** Whether a save finds no room. */
  readonly full: MutableRef.MutableRef<boolean>
  /** Whether there is a reserve, whose room is enough for the save that follows. */
  readonly reserve: MutableRef.MutableRef<boolean>
  readonly access: MutableRef.MutableRef<O.Option<OwnerAccess>>
  /** What the worker asked of the database besides transactions, in order. */
  readonly steps: MutableRef.MutableRef<ReadonlyArray<string>>
  /** Runs before each step takes effect. */
  readonly seen: MutableRef.MutableRef<() => void>
}

export class Disk extends Context.Service<Disk, DiskShape>()($I.id("Disk")) {}

const refusedAsFull = () => DatabaseFailure.make({ during: "Transaction", because: "Full" })

/** The same builders, which say when one of them is asked for a change. */
const watched = (input: { readonly tx: Builders; readonly changes: () => void }): Builders => {
  const { changes, tx } = input
  return {
    select: tx.select.bind(tx),
    get insert() {
      changes()
      return tx.insert.bind(tx)
    },
    get update() {
      changes()
      return tx.update.bind(tx)
    },
    get delete() {
      changes()
      return tx.delete.bind(tx)
    }
  }
}

const database = Effect.gen(function* (): Effect.fn.Return<DatabaseShape, never, Database | Disk> {
  const real = yield* Database
  const disk = yield* Disk
  const step = (input: { readonly name: string; readonly takesEffect: () => void }) =>
    Effect.sync(() => {
      disk.seen.current()
      MutableRef.update(disk.steps, A.append(input.name))
      input.takesEffect()
    })
  const applied: DatabaseShape["applied"] = real.applied
  const access: DatabaseShape["access"] = Effect.sync(() => MutableRef.get(disk.access))
  const discard: DatabaseShape["discard"] = step({
    name: "discard",
    takesEffect: () => MutableRef.set(disk.access, O.none())
  })
  const open: DatabaseShape["open"] = Effect.fnUntraced(function* (wanted): Effect.fn.Return<void, DatabaseFailure> {
    yield* step({ name: `open ${wanted}`, takesEffect: () => MutableRef.set(disk.access, O.none()) })
    if (wanted === "Writing" && disk.full.current) return yield* refusedAsFull()
    MutableRef.set(disk.access, O.some(wanted))
  })
  const keepReserve: DatabaseShape["keepReserve"] = step({
    name: "keepReserve",
    takesEffect: () => MutableRef.set(disk.reserve, true)
  })
  const giveUpReserve: DatabaseShape["giveUpReserve"] = step({
    name: "giveUpReserve",
    takesEffect: () => {
      if (disk.reserve.current) MutableRef.set(disk.full, false)
      MutableRef.set(disk.reserve, false)
    }
  })
  const transaction: DatabaseShape["transaction"] = Effect.fnUntraced(function* <T, E, Env>(
    run: (tx: Builders) => Effect.Effect<T, E, Env>
  ): Effect.fn.Return<T, DatabaseFailure, Env> {
    const opened = yield* MutableRef.get(disk.access).pipe(Effect.fromOption, Effect.mapError(refusedAsFull))
    const changed = MutableRef.make(false)
    const refused = MutableRef.make(false)
    const store = Effect.suspend(() => {
      MutableRef.set(refused, changed.current && (disk.full.current || opened === "Reading"))
      return refused.current ? Effect.fail(refusedAsFull()) : Effect.void
    })
    const done = real.transaction((tx) =>
      run(watched({ tx, changes: () => MutableRef.set(changed, true) })).pipe(Effect.tap(store))
    )
    return yield* done.pipe(
      Effect.mapError((failure) => {
        if (refused.current && opened === "Writing") MutableRef.set(disk.access, O.none())
        return refused.current ? refusedAsFull() : failure
      })
    )
  })
  return { applied, access, discard, open, keepReserve, giveUpReserve, transaction }
})

/** The worker's database on a disk with room, or on a full one that let it open for reading only. */
export const onDisk = (opened: OwnerAccess): Layer.Layer<Database | Disk, DatabaseFailure> =>
  Layer.effect(Database, database).pipe(
    Layer.provide(memory),
    Layer.provideMerge(
      Layer.sync(Disk, () => {
        const full: DiskShape["full"] = MutableRef.make(opened === "Reading")
        const reserve: DiskShape["reserve"] = MutableRef.make(false)
        const access: DiskShape["access"] = MutableRef.make(O.some(opened))
        const steps: DiskShape["steps"] = MutableRef.make<ReadonlyArray<string>>([])
        const seen: DiskShape["seen"] = MutableRef.make(() => {})
        return Disk.of({ full, reserve, access, steps, seen })
      })
    )
  )
