/** Native SQLite and KV storage used by the hosted rehearsal integration test. */

import { DurableObject } from "cloudflare:workers"

import * as Effect from "effect/Effect"

import type { RehearsalStorageSnapshot } from "../../src/internal/rehearsalStorage.ts"
import { capture, restore } from "../../src/internal/rehearsalStorage.ts"

const alarmTime = 4_102_444_800_000

export class RehearsalStorageFixture extends DurableObject {
  seed(): Promise<void> {
    const storage = this.ctx.storage
    storage.transactionSync(() => {
      storage.sql.exec("CREATE TABLE example (id INTEGER PRIMARY KEY, label TEXT UNIQUE, data BLOB)")
      storage.sql.exec("CREATE INDEX example_label ON example (label)")
      storage.sql.exec("INSERT INTO example VALUES (9223372036854775807, CAST(X'610062' AS TEXT), X'00FF')")
      storage.kv.put("progress", { step: 1, completed: [true, false], value: new Uint8Array([0, 255]).buffer })
      for (let index = 0; index < 9; index += 1) storage.kv.put(`key-${index}`, index)
    })
    return Effect.runPromise(
      Effect.gen(function* () {
        yield* Effect.promise(() => storage.setAlarm(alarmTime))
        yield* Effect.promise(() => storage.sync())
      })
    )
  }

  seedUnsupported(): Promise<void> {
    const storage = this.ctx.storage
    storage.sql.exec("CREATE TABLE unsupported (id TEXT PRIMARY KEY) WITHOUT ROWID")
    return Effect.runPromise(Effect.promise(() => storage.sync()))
  }

  inspect(changingBookmark?: boolean): Promise<RehearsalStorageSnapshot> {
    const storage = this.ctx.storage
    let reads = 0
    // Local workerd has no PITR service. Keep SQL, KV and alarm reads native and supply only the bookmark.
    return Effect.runPromise(
      capture({
        kv: storage.kv,
        sql: storage.sql,
        getAlarm: () => storage.getAlarm(),
        getCurrentBookmark: () =>
          Effect.runPromise(
            Effect.sync(() => {
              reads += 1
              return changingBookmark === true ? `fixture-bookmark-${reads}` : "fixture-stable-bookmark"
            })
          )
      })
    )
  }

  rehearse(...[snapshot, approvedSchemaSha256]: readonly [unknown, string]) {
    return Effect.runPromise(restore(this.ctx.storage, snapshot, approvedSchemaSha256))
  }

  // setAlarm needs a handler; the rehearsal never lets an alarm run.
  override alarm(): void {}
}

export default {}
