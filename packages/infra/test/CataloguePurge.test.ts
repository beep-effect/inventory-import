/**
 * The purge job frees a name before it erases any data. A lost alarm must still be recoverable.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as TestClock from "effect/testing/TestClock"

import { RepoNotFound } from "@alchemy.run/git/Api/Schema"
import type { BlobStoreShape } from "@alchemy.run/git/BlobStore"
import { BlobStoreError } from "@alchemy.run/git/BlobStore"
import { runPurgeJob } from "@alchemy.run/git/Jobs/Purge"
import { StoreError } from "@alchemy.run/git/Protocol/Store"
import type { RepoAuthError } from "@alchemy.run/git/RepoObject"
import { repoPrefix } from "@alchemy.run/git/Store/Keys"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { eraseCatalogue, gitCalls, readHistory } from "../src/internal/catalogueGit.ts"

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

const fault = StoreError.make({ reason: "The config table is unavailable" })

it.effect(
  "a retired name hides history without waking a wiped repository, while a live store fault still fails",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const context = yield* Layer.build(RuntimeContext.phantom)
    const organizationId = "org_A"
    const read = gitCalls.Read.make({ organizationId, commit: "0123456789012345678901234567890123456789" })
    const list = gitCalls.List.make({ organizationId })
    let opened = 0
    const getByName = (id: string) => {
      expect(id).toBe(repositoryId)
      opened += 1
      return { readMeta: () => Effect.fail(fault), listRefs: unused, readFileAtPath: unused }
    }
    for (const entry of [{ repoId: repositoryId, deletedAt: 1 }, undefined]) {
      const get = (call: typeof read | typeof list) =>
        readHistory({ entry, call, getByName }).pipe(Effect.provideContext(context), Effect.orDie)
      const result = yield* get(read)
      const page = yield* get(list)
      expect(result).toEqual({ missing: true })
      expect(page).toEqual({ entries: [] })
    }
    expect(opened).toBe(0)
    const live = { repoId: repositoryId, deletedAt: null }
    const error = yield* readHistory({ entry: live, call: read, getByName }).pipe(
      Effect.provideContext(context),
      Effect.flip,
      Effect.orDie
    )
    expect(error).toEqual(fault)
    expect(opened).toBe(1)
  }, Effect.scoped)
)

it.effect(
  "a failed purge probe gives the object an idle interval and still needs proof of empty storage",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoAuthError | BlobStoreError, Scope.Scope> {
    const context = yield* Layer.build(RuntimeContext.phantom)
    let probes = 0
    let lists = 0
    const erase = eraseCatalogue({
      organizationId: "org_A",
      repositoryId,
      getByName: (id) => {
        expect(id).toBe(repositoryId)
        probes += 1
        return {
          readMeta: () => Effect.fail(probes === 4 ? RepoNotFound.make(name) : fault),
          startPurge: unused
        }
      },
      blobs: {
        list: (prefix) => {
          expect(prefix).toBe(repoPrefix(repositoryId))
          lists += 1
          return Stream.empty
        },
        delete: unused
      }
    }).pipe(Effect.provideContext(context))
    const failed = yield* erase.pipe(Effect.flip, Effect.orDie, Effect.forkChild)
    yield* TestClock.adjust("14 seconds")
    expect(probes).toBe(1)
    yield* TestClock.adjust("1 second")
    const error = yield* Fiber.join(failed)
    expect(error).toEqual(fault)
    expect({ probes, lists }).toEqual({ probes: 2, lists: 0 })
    const retry = yield* Effect.forkChild(erase)
    yield* TestClock.adjust("15 seconds")
    const result = yield* Fiber.join(retry)
    expect(result).toEqual({ erased: true })
    expect({ probes, lists }).toEqual({ probes: 4, lists: 1 })
  }, Effect.scoped)
)
