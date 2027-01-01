/**
 * What the worker takes for proof that the browser keeps the saved work. A browser with no room to write may show its
 * last save, and a database that the browser cleared may never pass for one.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { DatabaseFailure } from "@beep/pglite/Database"

import { Enrollment, Start } from "@inventory/catalog-local/Draft"

import { proveSaved } from "../src/internal/storageProof.ts"
import { Disk, onDisk } from "./fullDisk.ts"
import { enrollment } from "./savedDraft.ts"

const denied = DatabaseFailure.make({ during: "Transaction" })
const later = Enrollment.make(Struct.assign(enrollment, { grant: SecureRandom.uuidV4Unsafe() }))
const proved = (start: Parameters<typeof proveSaved>[0]["start"]) => proveSaved({ start, check: Effect.void })
const written = proved(Start.cases.WriteProbe.make({ enrollment }))

// Breaks when the proof of the last save writes: a full disk would refuse it, and the person's work stays hidden.
it.effect(
  "proves the last save on a full disk, whatever its nonce",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const opened = yield* Layer.build(onDisk("Writing"))
    const disk = Context.get(opened, Disk)
    yield* written.pipe(Effect.provideContext(opened))
    MutableRef.set(disk.full, true)
    yield* proved(Start.cases.LastSaveProbe.make({ enrollment: later })).pipe(Effect.provideContext(opened))
    expect(disk.steps.current).toEqual(["keepReserve"])
    // Breaks when the proof of a preparation accepts an earlier nonce too.
    const reread = proved(Start.cases.ReadProbe.make({ enrollment: later }))
    const refusal = yield* reread.pipe(Effect.provideContext(opened), Effect.flip, Effect.orDie)
    expect(refusal).toEqual(denied)
  })
)

// Breaks when an empty table passes: a browser that was cleared would show an empty database as the last save.
it.effect(
  "proves nothing from a database the browser made anew",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const opened = yield* Layer.build(onDisk("Writing"))
    const reading = proved(Start.cases.LastSaveProbe.make({ enrollment }))
    const refusal = yield* reading.pipe(Effect.provideContext(opened), Effect.flip, Effect.orDie)
    expect(refusal).toEqual(denied)
  })
)

// Breaks when the page is asked once only: somebody who signed out during the read would be shown the work.
it.effect(
  "asks the page before and after it reads the last save",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const opened = yield* Layer.build(onDisk("Writing"))
    yield* written.pipe(Effect.provideContext(opened))
    const asked = MutableRef.make(0)
    const check = Effect.suspend(() => {
      MutableRef.update(asked, Num.increment)
      return asked.current === 1 ? Effect.void : Effect.fail(denied)
    })
    const reading = proveSaved({ start: Start.cases.LastSaveProbe.make({ enrollment }), check })
    const refusal = yield* reading.pipe(Effect.provideContext(opened), Effect.flip, Effect.orDie)
    expect(refusal).toEqual(denied)
    expect(asked.current).toBe(2)
  })
)
