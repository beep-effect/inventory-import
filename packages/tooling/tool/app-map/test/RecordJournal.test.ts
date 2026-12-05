/**
 * A private filesystem journal and a synthetic item transport.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { cleanupRecord } from "../src/Cleanup.task.ts"
import { pass, refuse } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { RecordJournal } from "../src/RecordJournal.service.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const dir = yield* fs.makeTempDirectoryScoped({ directory: "/tmp", prefix: "app-map-journal-" })
  return Target.make({
    id: "journal-fixture",
    hosts: ["fixture.test"],
    apiHost: "fixture.test",
    graphqlPaths: [],
    denyPaths: [],
    prefix: "Fixture1-",
    pace: { requestsPerMinute: 30, actionIntervalMs: 500 },
    folders: { raw: dir, records: paths.join(dir, "records.json"), lock: paths.join(dir, "session.lock"), map: dir },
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
})

const readDisk = Effect.fnUntraced(function* (target: Target) {
  const fs = yield* FileSystem.FileSystem
  const data = yield* fs.readFileString(target.folders.records ?? "")
  return yield* S.decodeEffect(S.fromJsonString(RecordList))(data)
})

const openJournal = Effect.fnUntraced(function* (target: Target) {
  const services = yield* Layer.build(RecordJournal.layer(target))
  return yield* RecordJournal.pipe(Effect.provideContext(services))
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

layer(NodeServices.layer)("RecordJournal", (it) => {
  it.effect("inspection of a missing journal leaves it absent", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const inspected = yield* Effect.result(RecordJournal.inspect(target))
      expect(inspected).toMatchObject({
        _tag: "Failure",
        failure: { message: "The configured record journal does not exist" }
      })
      const fs = yield* FileSystem.FileSystem
      const files = yield* fs.readDirectory(target.folders.raw)
      expect(files).toEqual([])
    }).pipe(Effect.scoped)
  )

  it.effect("reads an owner-only file and refuses unsafe journal files on reopen", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const fs = yield* FileSystem.FileSystem
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const path = target.folders.records ?? ""
      const journal = yield* openJournal(target)
      const expected = yield* journal.read
      yield* fs.chmod(path, 0o400)
      const readOnly = yield* journal.read
      expect(readOnly).toEqual(expected)
      const refusedFile = {
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", message: "Use an owner-only regular file for the record journal" }
      }
      yield* fs.chmod(path, 0o640)
      const sharedMode = yield* Effect.result(openJournal(target))
      expect(sharedMode).toMatchObject(refusedFile)
      yield* fs.chmod(path, 0o600)
      const original = path + ".original"
      yield* fs.link(path, original)
      const linked = yield* Effect.result(openJournal(target))
      expect(linked).toMatchObject(refusedFile)
      yield* fs.remove(path)
      yield* fs.symlink(original, path)
      const symlink = yield* Effect.result(openJournal(target))
      expect(symlink).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", message: "Could not open the record journal" }
      })
      yield* fs.remove(path)
      const made = yield* spawner.exitCode(ChildProcess.make("mkfifo", ["-m", "600", path]))
      expect(Number(made)).toBe(0)
      const pipe = yield* Effect.result(openJournal(target))
      expect(pipe).toMatchObject(refusedFile)
      yield* fs.remove(path)
      yield* fs.rename(original, path)
      const restored = yield* journal.read
      expect(restored).toEqual(expected)
    }).pipe(Effect.scoped)
  )

  it.effect("persists the exact intent before sending and records a successful reply once", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const journal = yield* openJournal(target)
      const started = yield* Deferred.make<void>()
      const finish = yield* Deferred.make<void>()
      const input = create({
        target,
        requestId: "create-1",
        send: Effect.fnUntraced(function* (name) {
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
      const duplicate = yield* journal.write(input).pipe(Effect.result, Effect.forkChild)
      yield* Deferred.succeed(finish, undefined)
      const finished = yield* Fiber.join(first)
      const duplicateResult = yield* Fiber.join(duplicate)
      expect(duplicateResult).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", message: "The request already has a journal entry" }
      })

      expect(finished.entries).toMatchObject([
        { _tag: "Pending", requestId: "create-1" },
        { _tag: "Confirmed", requestId: "create-1", operation: "Create item", id: "item-1", version: "v1" }
      ])
      const saved = yield* readDisk(target)
      expect(saved).toEqual(finished)
      const fs = yield* FileSystem.FileSystem
      const stat = yield* fs.stat(target.folders.records ?? "")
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
      const services = yield* Layer.build(RecordJournal.layer(target))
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
                  body: O.getOrThrow(S.encodeOption(S.fromJsonString(S.Json))({ seen: receipt.version })),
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
        const changed = yield* clean("changed")
        expect(changed).toBe("version-changed")
        const renamed = yield* clean("renamed")
        expect(renamed).toBe("name-changed")
        const cleaned = yield* clean("clean")
        expect(cleaned).toBe("removed")
        const raced = yield* Effect.result(clean("raced"))
        expect(raced).toMatchObject({ _tag: "Failure", failure: "DraftMoved" })
        expect(sent).toEqual(["clean", "raced"])
        expect((yield* journal.read).entries.slice(-3)).toMatchObject([
          { _tag: "Pending", ids: ["clean"] },
          { _tag: "Removed", id: "clean" },
          { _tag: "Pending", ids: ["raced"] }
        ])
      }).pipe(Effect.provideContext(services))
    }).pipe(Effect.scoped)
  )

  it.effect("reopens after a lost reply with earlier records and the full unresolved name intact", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const journal = yield* openJournal(target)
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
      const beforeReopen = { expected: yield* journal.read, name: yield* Deferred.await(transport) }

      const reopenedJournal = yield* openJournal(target)
      const list = yield* reopenedJournal.read
      expect(list).toEqual(beforeReopen.expected)
      expect(list.entries).toMatchObject([
        { _tag: "Pending", requestId: "earlier" },
        { _tag: "Confirmed", requestId: "earlier", id: "old", version: "3" },
        { _tag: "Pending", requestId: "lost", name: beforeReopen.name }
      ])
      expect(beforeReopen.name).toMatch(/^Fixture1-[a-f0-9-]{36}$/)
      const later = yield* Effect.result(
        reopenedJournal.write(
          create({ target, requestId: "later", send: () => Effect.die("An unresolved write reached the transport") })
        )
      )
      expect(later).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", decision: { _tag: "Refuse" } }
      })
      const reopened = yield* reopenedJournal.read
      expect(reopened).toEqual(beforeReopen.expected)
      const saved = yield* readDisk(target)
      expect(saved).toEqual(reopened)
    }).pipe(Effect.scoped)
  )

  it.effect("recovers an unanswered create only from a complete unique whole-name lookup", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const services = yield* Layer.build(RecordJournal.layer(target))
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
          const recovered = yield* Effect.result(recover(lookup))
          expect(recovered._tag).toBe("Failure")
          const unchanged = yield* journal.read
          expect(unchanged).toEqual(initial)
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
        const stored = yield* readDisk(target)
        expect(stored).toEqual(resolved)
      }).pipe(Effect.provideContext(services))
    }).pipe(Effect.scoped)
  )

  it.effect("preserves intent on interruption and refuses a different target on reopen", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const journal = yield* openJournal(target)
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
      const pending = yield* journal.read
      expect(pending.entries).toMatchObject([{ _tag: "Pending", requestId: "interrupted" }])

      const other = Target.make({ ...target, id: "another-target" })
      const otherResult = yield* Effect.result(openJournal(other))
      expect(otherResult).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", message: "The record journal belongs to another target" }
      })
      const saved = yield* readDisk(target)
      expect(saved).toEqual(pending)
    }).pipe(Effect.scoped)
  )

  it.effect("keeps a reply without a version pending and leaves a refused request out", () =>
    Effect.gen(function* () {
      const target = yield* fixture
      const journal = yield* openJournal(target)
      const incomplete = journal.write(
        create({
          target,
          requestId: "incomplete",
          send: () => Effect.succeed([{ id: "unconfirmed" }])
        })
      )
      const incompleteResult = yield* Effect.result(incomplete)
      expect(incompleteResult).toMatchObject({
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
      const refusedResult = yield* Effect.result(refused)
      expect(refusedResult).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "RecordJournalError", decision: { _tag: "Refuse", reason: "Unlisted HTTP request" } }
      })
      const records = yield* readDisk(target)
      expect(records.entries).toMatchObject([{ _tag: "Pending", requestId: "incomplete" }])
    }).pipe(Effect.scoped)
  )
})
