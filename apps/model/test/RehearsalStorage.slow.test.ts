/** Portable rehearsal against native Durable Object storage. */

import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import type { DurableObjectNamespace } from "@cloudflare/workers-types"
import { createTestHarness } from "wrangler"

import type { RehearsalStorageSnapshot } from "../src/internal/rehearsalStorage.ts"
import { schemaSha256 } from "../src/internal/rehearsalStorage.ts"
import type { RehearsalStorageFixture } from "./fixtures/RehearsalStorageWorker.ts"

// The RPC stub types a snapshot as unserializable because its KV values are `unknown`; the fixture returns one.
const inspected = (read: Parameters<typeof Effect.promise<RehearsalStorageSnapshot>>[0]) => Effect.promise(read)

it.effect(
  "captures exact rows and structured KV, verifies retries, and atomically refuses a mismatch on native storage",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const harness = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHarness({
          workers: [
            {
              config: {
                name: "rehearsal-storage",
                main: fileURLToPath(new URL("./fixtures/RehearsalStorageWorker.ts", import.meta.url)),
                compatibility_date: "2026-11-27",
                compatibility_flags: ["nodejs_compat"],
                durable_objects: {
                  bindings: [{ name: "StorageFixture", class_name: "RehearsalStorageFixture" }]
                },
                migrations: [{ tag: "v1", new_sqlite_classes: ["RehearsalStorageFixture"] }]
              }
            }
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => harness.listen())
    const worker = harness.getWorker<{ readonly StorageFixture: DurableObjectNamespace<RehearsalStorageFixture> }>()
    const { StorageFixture } = yield* Effect.promise(() => worker.getEnv())
    const source = StorageFixture.getByName("source")
    const target = StorageFixture.getByName("target")
    const unsupported = StorageFixture.getByName("unsupported")
    yield* Effect.promise(() => source.seed())
    yield* Effect.promise(() => expect(source.inspect(true)).rejects.toThrow(/Source storage changed during capture/))
    const snapshot = yield* inspected(() => source.inspect())
    expect(snapshot.nativeAlarmMs).toBe(4_102_444_800_000)
    expect(snapshot.kv).toHaveLength(10)
    expect(snapshot.tables).toEqual([
      {
        name: "example",
        columns: ["id", "label", "data"],
        rows: [
          {
            rowid: "9223372036854775807",
            cells: [
              ["integer", "9223372036854775807"],
              ["text", "610062"],
              ["blob", new Uint8Array([0, 255]).buffer]
            ]
          }
        ]
      }
    ])
    const approved = yield* schemaSha256(snapshot.schema)
    yield* Effect.promise(() => expect(target.rehearse(snapshot, "unapproved")).rejects.toThrow())
    yield* Effect.promise(() => expect(source.rehearse(snapshot, approved)).rejects.toThrow())
    const invalid = Struct.assign(snapshot, { kv: [...snapshot.kv, ["key-0", "altered"] as const] })
    yield* Effect.promise(() => expect(target.rehearse(invalid, approved)).rejects.toThrow())
    const empty = yield* inspected(() => target.inspect())
    expect(empty.kv).toEqual([])
    expect(empty.schema).toEqual([])
    const restored = yield* Effect.promise(() => target.rehearse(snapshot, approved))
    expect(restored).toEqual({ disposition: "restored", counts: { kvEntries: 10, sqlTables: 1, sqlRows: 1 } })
    const retry = yield* Effect.promise(() => target.rehearse(snapshot, approved))
    expect(retry).toEqual({ ...restored, disposition: "already-restored" })
    const other = Struct.assign(snapshot, { kv: [] })
    yield* Effect.promise(() => expect(target.rehearse(other, approved)).rejects.toThrow())
    const checked = yield* inspected(() => target.inspect())
    expect(checked.nativeAlarmMs).toBeNull()
    expect(checked.tables).toEqual(snapshot.tables)
    expect(checked.kv).toEqual(snapshot.kv)
    expect(checked.schema).toEqual(snapshot.schema)
    const sameSource = yield* inspected(() => source.inspect())
    expect(sameSource).toEqual(Struct.assign(snapshot, { bookmark: sameSource.bookmark }))
    yield* Effect.promise(() => unsupported.seedUnsupported())
    yield* Effect.promise(() => expect(unsupported.inspect()).rejects.toThrow())
  }, Effect.scoped)
)
