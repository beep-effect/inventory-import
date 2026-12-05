/** The staging rehearsal transports encrypted snapshots through two independent D1 buffers. */
import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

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
    const { BufferDB: db } = yield* Effect.promise(() =>
      harness.getWorker<{ readonly BufferDB: D1Database }>().getEnv()
    )
    yield* Effect.promise(() =>
      db.exec(
        "CREATE TABLE rehearsal_capsule(digest TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(digest,part))"
      )
    )
    const value = Str.repeat("x", 600_000)
    const receipt = yield* storeCapsule(db, value).pipe(Effect.orDie)
    expect(receipt.parts).toBe(10)
    const resumed = yield* storeCapsule(db, value).pipe(Effect.orDie)
    expect(resumed).toEqual(receipt)
    const read = yield* readCapsule(db, receipt.capsuleSha256).pipe(Effect.orDie)
    expect(read).toBe(value)
    yield* Effect.promise(() =>
      db
        .prepare("UPDATE rehearsal_capsule SET payload=? WHERE part=9")
        .bind(Str.repeat("y", value.length % 65_536))
        .run()
    )
    const replaced = yield* readCapsule(db, receipt.capsuleSha256).pipe(Effect.flip, Effect.orDie)
    expect(replaced.message).toContain("differs")
    const restored = yield* storeCapsule(db, value).pipe(Effect.flip, Effect.orDie)
    expect(restored.message).toContain("differs")
    yield* Effect.promise(() => db.exec("DELETE FROM rehearsal_capsule WHERE part=3"))
    const missing = yield* readCapsule(db, receipt.capsuleSha256).pipe(Effect.flip, Effect.orDie)
    expect(missing.message).toBeTypeOf("string")
  }, Effect.scoped)
)
