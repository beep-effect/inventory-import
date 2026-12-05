/** Native SQLite and KV storage used by the hosted rehearsal integration test. */

import { DurableObject } from "cloudflare:workers"

import type { RehearsalStorageSnapshot } from "../../src/internal/rehearsalStorage.ts"
import { capture, restore } from "../../src/internal/rehearsalStorage.ts"

const alarmTime = 4_102_444_800_000

export class RehearsalStorageFixture extends DurableObject {
  async seed() {
    const storage = this.ctx.storage
    storage.transactionSync(() => {
      storage.sql.exec("CREATE TABLE example (id INTEGER PRIMARY KEY, label TEXT UNIQUE, data BLOB)")
      storage.sql.exec("CREATE INDEX example_label ON example (label)")
      storage.sql.exec("INSERT INTO example VALUES (9223372036854775807, CAST(X'610062' AS TEXT), X'00FF')")
      storage.kv.put("progress", { step: 1, completed: [true, false], value: new Uint8Array([0, 255]).buffer })
      for (let index = 0; index < 9; index += 1) storage.kv.put(`key-${index}`, index)
    })
    await storage.setAlarm(alarmTime)
    await storage.sync()
  }

  async seedUnsupported() {
    this.ctx.storage.sql.exec("CREATE TABLE unsupported (id TEXT PRIMARY KEY) WITHOUT ROWID")
    await this.ctx.storage.sync()
  }

  async inspect(changingBookmark = false) {
    const storage = this.ctx.storage
    let reads = 0
    // Local workerd has no PITR service. Keep SQL, KV and alarm reads native and supply only the bookmark.
    return capture({
      kv: storage.kv,
      sql: storage.sql,
      getAlarm: () => storage.getAlarm(),
      getCurrentBookmark: () => {
        reads += 1
        return Promise.resolve(changingBookmark ? `fixture-bookmark-${reads}` : "fixture-stable-bookmark")
      }
    })
  }

  async rehearse(snapshot: RehearsalStorageSnapshot, approvedSchemaSha256: string) {
    return restore(this.ctx.storage, snapshot, approvedSchemaSha256)
  }
}

export default {}
