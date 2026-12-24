/**
 * The purge job frees a name before it erases any data. A lost alarm must still be recoverable.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"

import { RepoNotFound } from "@alchemy.run/git/Api/Schema"
import type { BlobStoreShape } from "@alchemy.run/git/BlobStore"
import { BlobStoreError } from "@alchemy.run/git/BlobStore"
import { runPurgeJob } from "@alchemy.run/git/Jobs/Purge"
import type { StoreError } from "@alchemy.run/git/Protocol/Store"
import { repoPrefix } from "@alchemy.run/git/Store/Keys"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { eraseCatalogue } from "../src/internal/catalogueGit.ts"

const repositoryId = "01ARZ3NDEKTSV4RRFFQ69G5FAV"
const name = { owner: "inventory-6f72675f41", repo: "catalogue" }
const key = repoPrefix(repositoryId) + "pack"
const unused = () => Effect.die(new Error("Unexpected blob operation"))

it.effect(
  "re-arms a failed purge by id after the name is gone and verifies both refs and spilled objects",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoreError | BlobStoreError | RepoNotFound, Scope.Scope> {
    let registered = true
    let refs = true
    let pack = true
    let failDelete = true
    let alarms = 0
    const blobs: BlobStoreShape = {
      get: unused,
      put: unused,
      head: unused,
      multipart: unused,
      uploadPart: unused,
      list: (prefix) => {
        expect(prefix).toBe(repoPrefix(repositoryId))
        return pack ? Stream.succeed({ key, size: 1 }) : Stream.empty
      },
      delete: (keys) =>
        Effect.suspend(() => {
          expect(keys).toEqual([key])
          if (failDelete) {
            failDelete = false
            return Effect.fail(new BlobStoreError({ reason: "offline" }))
          }
          pack = false
          return Effect.void
        })
    }
    const context = yield* Layer.build(RuntimeContext.phantom)
    const erase = eraseCatalogue({
      organizationId: "org_A",
      repositoryId,
      blobs,
      getByName: (id) => {
        expect(id).toBe(repositoryId)
        return {
          readMeta: () =>
            refs
              ? Effect.succeed({ owner: name.owner, repoId: id, name: name.repo })
              : Effect.fail(RepoNotFound.make(name)),
          startPurge: () =>
            Effect.sync(() => {
              alarms += 1
            })
        }
      }
    }).pipe(Effect.provideContext(context))
    const alarm = runPurgeJob({
      repoId: repositoryId,
      blobs,
      forkCount: Effect.succeed(0),
      removeRegistryRow: Effect.sync(() => {
        registered = false
      }),
      deleteAllStorage: Effect.sync(() => {
        refs = false
      })
    })
    const initial = yield* erase
    expect(initial).toEqual({ erased: false })
    expect(alarms).toBe(1)
    const failed = yield* alarm.pipe(Effect.flip, Effect.orDie)
    expect(failed.reason).toContain("offline")
    expect({ registered, refs, pack }).toEqual({ registered: false, refs: true, pack: true })
    const retried = yield* erase
    expect(retried).toEqual({ erased: false })
    expect(alarms).toBe(2)
    const outcome = yield* alarm
    // literal-case: Alchemy Git returns the PurgeOutcome tag "done" after removing storage.
    expect(outcome).toEqual(S.TaggedStruct("done", {}).make({}))
    expect({ refs, pack }).toEqual({ refs: false, pack: false })
    // A prepared push lost its response and finished spilling after the alarm.
    pack = true
    const leftover = yield* erase
    expect(leftover).toEqual({ erased: false })
    expect(pack).toBe(false)
    const finished = yield* erase
    expect(finished).toEqual({ erased: true })
    expect(alarms).toBe(2)
  }, Effect.scoped)
)
