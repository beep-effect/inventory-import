/** The staging rehearsal transports encrypted snapshots through two independent D1 buffers. */
import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { D1Database } from "@cloudflare/workers-types"
import { createTestHarness } from "wrangler"

import { readCapsule, storeCapsule } from "../src/internal/rehearsalCapsules.ts"

it.effect(
  "resumes encrypted parts and refuses a missing or replaced part",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const harness = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHarness({
          workers: [
            {
              config: {
                name: "capsule-buffer",
                main: fileURLToPath(new URL("./fixtures/RehearsalCapsuleWorker.ts", import.meta.url)),
                compatibility_date: "2026-11-27",
                d1_databases: [
                  {
                    binding: "BufferDB",
                    database_name: "capsule-buffer",
                    database_id: "9646bf8c-a363-46ee-a850-054cb05bb8ed"
                  }
                ]
              }
            }
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => harness.listen())
    const { BufferDB: db } = yield* Effect.promise(() => harness.getWorker<{ BufferDB: D1Database }>().getEnv())
    yield* Effect.promise(() =>
      db.exec(
        "CREATE TABLE rehearsal_capsule(digest TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(digest,part))"
      )
    )
    const value = "x".repeat(600_000)
    const receipt = yield* Effect.promise(() => storeCapsule(db, value))
    expect(receipt.parts).toBe(10)
    const value_1 = yield* Effect.promise(() => storeCapsule(db, value))
    expect(value_1).toEqual(receipt)
    const value_1 = yield* Effect.promise(() => readCapsule(db, receipt.capsuleSha256))
    expect(value_1).toBe(value)
    yield* Effect.promise(() =>
      db
        .prepare("UPDATE rehearsal_capsule SET payload=? WHERE part=9")
        .bind("y".repeat(value.length % 65_536))
        .run()
    )
    yield* Effect.promise(() => expect(readCapsule(db, receipt.capsuleSha256)).rejects.toThrow("differs"))
    yield* Effect.promise(() => expect(storeCapsule(db, value)).rejects.toThrow("differs"))
    yield* Effect.promise(() => db.exec("DELETE FROM rehearsal_capsule WHERE part=3"))
    yield* Effect.promise(() => expect(readCapsule(db, receipt.capsuleSha256)).rejects.toThrow())
  }, Effect.scoped)
)
