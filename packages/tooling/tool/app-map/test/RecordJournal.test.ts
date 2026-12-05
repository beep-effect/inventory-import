/**
 * A private filesystem journal and a synthetic item transport.
 *
 * @packageDocumentation
 */

import * as Fs from "node:fs/promises"
import * as Path from "node:path"

import { describe, expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { cleanupRecord } from "../src/Cleanup.task.ts"
import { pass, refuse } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { RecordJournal } from "../src/RecordJournal.service.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"

const fixture = Effect.acquireRelease(
  Effect.promise(() => Fs.mkdtemp(Path.join("/tmp", "app-map-journal-"))),
  (dir) => Effect.promise(() => Fs.rm(dir, { recursive: true, force: true }))
).pipe(
  Effect.map((dir) =>
    Target.make({
      id: "journal-fixture",
      hosts: ["fixture.test"],
      apiHost: "fixture.test",
      graphqlPaths: [],
      denyPaths: [],
      prefix: "Fixture1-",
      pace: { requestsPerMinute: 30, actionIntervalMs: 500 },
      folders: { raw: dir, records: Path.join(dir, "records.json"), lock: Path.join(dir, "session.lock"), map: dir },
      capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
      components: [],
      secrets: [],
      rules: [
        {
          address: Target.address.cases.Http.make({ method: "POST", route: "/items" }),
          action: Target.action.cases.Create.make({ nameField: "body.name" }),
          fields: ["body.name"],
          idFields: []
        }
      ]
    })
  )
)

const readDisk = (target: Target) =>
  Effect.gen(function* () {
    const data = yield* Effect.promise(() => Fs.readFile(target.folders.records ?? "", "utf8"))
    return yield* S.decodeEffect(S.fromJsonString(RecordList))(data)
  })

const create = <A, E, R>(input: {
  readonly target: Target
  readonly requestId: string
  readonly send: (name: string) => Effect.Effect<A, E, R>
}) => ({
  requestId: input.requestId,
  operation: "Create item",
  action: Target.action.cases.Create.make({ nameField: "body.name" }),
  ids: [],
  prepare: ({ records, name = "" }: { readonly records: RecordList; readonly name?: string }) => ({
    decision: guard({
      target: input.target,
      records,
      req: GuardRequest.make({
        url: "https://fixture.test/items",
        method: "POST",
        headers: { "content-type": "application/json" },
        body: S.encodeResult(S.fromJsonString(S.Json))({ name }).pipe(
          // A name containing a prefix and a UUID always encodes.
          (encoded) => (encoded._tag === "Success" ? encoded.success : "")
        ),
        socket: false,
        apiRequestsLastMinute: 0
      })
    }),
    send: Effect.suspend(() => input.send(name))
  })
})

describe("RecordJournal", () => {
  it.effect("inspection of a missing journal leaves it absent", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      expect(yield* Effect.result(RecordJournal.inspect(target))).toMatchObject({
        _tag: "Failure",
        failure: { message: "The configured record journal does not exist" }
      })
      const files = yield* Effect.promise(() => Fs.readdir(target.folders.raw))
      expect(files).toEqual([])
    }).pipe(Effect.scoped)
  )

  it.effect("persists the exact intent before sending and records a successful reply once", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const finished = yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        const started = yield* Deferred.make<void>()
        const finish = yield* Deferred.make<void>()
        const input = create({
          target,
          requestId: "create-1",
          send: (name) =>
            Effect.gen(function* () {
              expect(Str.startsWith(name, "Fixture1-")).toBe(true)
              const beforeReply = yield* readDisk(target)
              expect(beforeReply.entries).toEqual([
                { _tag: "Pending", requestId: "create-1", operation: "Create item", name, ids: [] }
              ])
              yield* Deferred.succeed(started, undefined)
              yield* Deferred.await(finish)
              return [{ id: "item-1", version: "v1" }]
            })
        })
        const first = yield* Effect.forkChild(journal.write(input))
        yield* Deferred.await(started)
        const duplicate = yield* Effect.forkChild(Effect.result(journal.write(input)))
        yield* Deferred.succeed(finish, undefined)
        const result = yield* Fiber.join(first)
        expect(yield* Fiber.join(duplicate)).toMatchObject({
          _tag: "Failure",
          failure: { _tag: "RecordJournalError", message: "The request already has a journal entry" }
        })
        return result
      }).pipe(Effect.provide(RecordJournal.layer(target)))

      expect(finished.entries).toMatchObject([
        { _tag: "Pending", requestId: "create-1" },
        { _tag: "Confirmed", requestId: "create-1", operation: "Create item", id: "item-1", version: "v1" }
      ])
      expect(yield* readDisk(target)).toEqual(finished)
      const stat = yield* Effect.promise(() => Fs.stat(target.folders.records ?? ""))
      expect(stat.mode & 0o777).toBe(0o600)
    }).pipe(Effect.scoped)
  )

  it.effect("uses the last confirmed version for cleanup and retains a racing edit", () =>
    Effect.gen(function* () {
      const base = yield* fixture
      const action = Target.action.cases.Delete.make({ idField: "route.id" })
      const target = Target.make({
        ...base,
        rules: [
          ...base.rules,
          {
            address: Target.address.cases.Http.make({ method: "DELETE", route: "/items/:id" }),
            action,
            fields: ["route.id", "body.seen"],
            idFields: []
          }
        ]
      })
      yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        for (const id of ["changed", "renamed", "clean", "raced"])
          yield* journal.write(
            create({
              target,
              requestId: "create-" + id,
              send: () => Effect.succeed([{ id, version: "0" }])
            })
          )
        const sent: Array<string> = []
        const clean = (id: string) =>
          cleanupRecord({
            target,
            id,
            action,
            operation: "Delete item",
            requestId: "delete-" + id,
            prepareRead: (records) => ({
              decision: guard({
                target,
                records,
                req: GuardRequest.make({
                  url: "https://fixture.test/items/" + id,
                  method: "GET",
                  headers: {},
                  socket: false,
                  apiRequestsLastMinute: 0
                })
              }),
              read: Effect.succeed({
                id,
                name: id === "renamed" ? "other" : "Fixture1-" + id,
                version: id === "changed" ? "1" : "0"
              })
            }),
            prepareConditionalDelete: (records, receipt) => ({
              decision: guard({
                target,
                records,
                req: GuardRequest.make({
                  url: "https://fixture.test/items/" + id,
                  method: "DELETE",
                  headers: { "content-type": "application/json" },
                  body: S.encodeSync(S.fromJsonString(S.Json))({ seen: receipt.version }),
                  socket: false,
                  apiRequestsLastMinute: 0
                })
              }),
              send: Effect.gen(function* () {
                sent.push(id)
                expect((yield* readDisk(target)).entries.at(-1)).toMatchObject({ _tag: "Pending", ids: [id] })
                const serverVersion = id === "raced" ? "1" : "0"
                if (serverVersion !== receipt.version) return yield* Effect.fail("DraftMoved")
              })
            })
          })
        expect(yield* clean("changed")).toBe("version-changed")
        expect(yield* clean("renamed")).toBe("name-changed")
        expect(yield* clean("clean")).toBe("removed")
        expect(yield* Effect.result(clean("raced"))).toMatchObject({ _tag: "Failure", failure: "DraftMoved" })
        expect(sent).toEqual(["clean", "raced"])
        expect((yield* journal.read).entries.slice(-3)).toMatchObject([
          { _tag: "Pending", ids: ["clean"] },
          { _tag: "Removed", id: "clean" },
          { _tag: "Pending", ids: ["raced"] }
        ])
      }).pipe(Effect.provide(RecordJournal.layer(target)))
    }).pipe(Effect.scoped)
  )

  it.effect("reopens after a lost reply with earlier records and the full unresolved name intact", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const beforeReopen = yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        yield* journal.write(
          create({ target, requestId: "earlier", send: () => Effect.succeed([{ id: "old", version: "3" }]) })
        )
        const transport = yield* Deferred.make<string>()
        const lost = yield* Effect.result(
          journal.write(
            create({
              target,
              requestId: "lost",
              send: (name) => Deferred.succeed(transport, name).pipe(Effect.andThen(Effect.fail("lost reply")))
            })
          )
        )
        expect(lost).toMatchObject({ _tag: "Failure", failure: "lost reply" })
        return { expected: yield* journal.read, name: yield* Deferred.await(transport) }
      }).pipe(Effect.provide(RecordJournal.layer(target)))

      const reopened = yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        const list = yield* journal.read
        expect(list).toEqual(beforeReopen.expected)
        expect(list.entries).toMatchObject([
          { _tag: "Pending", requestId: "earlier" },
          { _tag: "Confirmed", requestId: "earlier", id: "old", version: "3" },
          { _tag: "Pending", requestId: "lost", name: beforeReopen.name }
        ])
        expect(beforeReopen.name).toMatch(/^Fixture1-[a-f0-9-]{36}$/)
        const later = yield* Effect.result(
          journal.write(
            create({ target, requestId: "later", send: () => Effect.die("An unresolved write reached the transport") })
          )
        )
        expect(later).toMatchObject({
          _tag: "Failure",
          failure: { _tag: "RecordJournalError", decision: { _tag: "Refuse" } }
        })
        return yield* journal.read
      }).pipe(Effect.provide(RecordJournal.layer(target)))
      expect(reopened).toEqual(beforeReopen.expected)
      expect(yield* readDisk(target)).toEqual(reopened)
    }).pipe(Effect.scoped)
  )

  it.effect("recovers an unanswered create only from a complete unique whole-name lookup", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        const lost = yield* Effect.result(
          journal.write(
            create({
              target,
              requestId: "lost",
              send: () => Effect.fail("lost reply")
            })
          )
        )
        expect(lost._tag).toBe("Failure")
        const initial = yield* journal.read
        const recover = (response: (name: string) => unknown) =>
          journal.reconcileCreate({
            requestId: "lost",
            prepare: ({ name, operation }) => {
              expect(operation).toBe("Create item")
              return { decision: pass, lookup: Effect.sync(() => response(name)) }
            }
          })
        const blocked = yield* Effect.result(
          journal.reconcileCreate({
            requestId: "lost",
            prepare: () => ({ decision: refuse("Read withheld"), lookup: Effect.die("Unexpected lookup") })
          })
        )
        expect(blocked).toMatchObject({ _tag: "Failure", failure: { decision: { _tag: "Refuse" } } })
        for (const lookup of [
          () => ({ exhaustive: true, matches: [] }),
          (name: string) => ({ exhaustive: false, matches: [{ name, id: "a", createdVersion: "1" }] }),
          (name: string) => ({ exhaustive: true, matches: [{ name: name + "-other", id: "a", createdVersion: "1" }] }),
          (name: string) => ({ exhaustive: true, matches: [{ name, id: "a", currentVersion: "3" }] }),
          (name: string) => ({
            exhaustive: true,
            matches: [
              { name, id: "a", createdVersion: "1" },
              { name, id: "b", createdVersion: "1" }
            ]
          })
        ]) {
          expect((yield* Effect.result(recover(lookup)))._tag).toBe("Failure")
          expect(yield* journal.read).toEqual(initial)
        }
        const resolved = yield* recover((name) => ({
          exhaustive: true,
          matches: [{ name, id: "a", createdVersion: "1", currentVersion: "3" }]
        }))
        expect(resolved.entries).toMatchObject([
          { _tag: "Pending", requestId: "lost" },
          { _tag: "Confirmed", requestId: "lost", id: "a", version: "1" }
        ])
        const repeated = yield* Effect.result(
          journal.reconcileCreate({
            requestId: "lost",
            prepare: () => ({ decision: pass, lookup: Effect.die("Unexpected second lookup") })
          })
        )
        expect(repeated._tag).toBe("Failure")
        expect(yield* readDisk(target)).toEqual(resolved)
      }).pipe(Effect.provide(RecordJournal.layer(target)))
    }).pipe(Effect.scoped)
  )

  it.effect("preserves intent on interruption and refuses a different target on reopen", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const pending = yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        const entered = yield* Deferred.make<void>()
        const fiber = yield* Effect.forkChild(
          journal.write(
            create({
              target,
              requestId: "interrupted",
              send: () => Deferred.succeed(entered, undefined).pipe(Effect.andThen(Effect.never))
            })
          )
        )
        yield* Deferred.await(entered)
        yield* Fiber.interrupt(fiber)
        return yield* journal.read
      }).pipe(Effect.provide(RecordJournal.layer(target)))
      expect(pending.entries).toMatchObject([{ _tag: "Pending", requestId: "interrupted" }])

      const other = Target.make({ ...target, id: "another-target" })
      expect(yield* Effect.result(RecordJournal.pipe(Effect.provide(RecordJournal.layer(other))))).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", message: "The record journal belongs to another target" }
      })
      expect(yield* readDisk(target)).toEqual(pending)
    }).pipe(Effect.scoped)
  )

  it.effect("keeps a reply without a version pending and leaves a refused request out", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        const incomplete = journal.write(
          create({
            target,
            requestId: "incomplete",
            send: () => Effect.succeed([{ id: "unconfirmed" }])
          })
        )
        expect(yield* Effect.result(incomplete)).toMatchObject({
          _tag: "Failure",
          failure: { _tag: "RecordJournalError", message: "The target reply did not confirm the write" }
        })

        const refused = journal.write(
          create({
            target: Target.make({ ...target, rules: [] }),
            requestId: "refused",
            send: () => Effect.die("The guard refused the request")
          })
        )
        expect(yield* Effect.result(refused)).toMatchObject({
          _tag: "Failure",
          failure: { _tag: "RecordJournalError", decision: { _tag: "Refuse", reason: "Unlisted HTTP request" } }
        })
        const records = yield* readDisk(target)
        expect(records.entries).toMatchObject([{ _tag: "Pending", requestId: "incomplete" }])
      }).pipe(Effect.provide(RecordJournal.layer(target)))
    }).pipe(Effect.scoped)
  )
})
