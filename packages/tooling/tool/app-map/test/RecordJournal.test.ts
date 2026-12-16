/**
 * A private filesystem journal and a synthetic item transport.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { JsonValue } from "@beep/schema/Wire"

import { cleanupRecord } from "../src/Cleanup.task.ts"
import { Decision, pass, refuse } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import type { RecordJournalShape } from "../src/RecordJournal.service.ts"
import { RecordJournal, RecordJournalError } from "../src/RecordJournal.service.ts"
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

const { Confirmed, Pending, Removed } = RecordList.entry.cases

const readDisk = Effect.fnUntraced(function* (
  target: Target
): Effect.fn.Return<RecordList, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const data = yield* fs.readFileString(target.folders.records ?? "")
  return yield* RecordList.FromJson.decodeEffect(data)
})

const openJournal = Effect.fnUntraced(function* (
  target: Target
): Effect.fn.Return<RecordJournalShape, RecordJournalError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const services = yield* Layer.build(RecordJournal.layer(target))
  return yield* RecordJournal.pipe(Effect.provideContext(services))
})

// A write or lookup the guard refused carries the refusal it was given.
const isRefused = (error: unknown): boolean =>
  RecordJournalError.is(error) && error.decision !== undefined && Decision.guards.Refuse(error.decision)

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
        headers: R.singleton("content-type", "application/json"),
        body: JsonValue.FromJson.encodeResult({ name }).pipe(
          // A name containing a prefix and a UUID always encodes.
          Result.getOrElse(() => "")
        ),
        socket: false,
        apiRequestsLastMinute: 0
      })
    }),
    send: Effect.suspend(() => input.send(name))
  })
})

layer(NodeServices.layer)("RecordJournal", (it) => {
  it.effect(
    "inspection of a missing journal leaves it absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* fixture
      const inspected = yield* Effect.flip(RecordJournal.inspect(target))
      expect(inspected).toMatchObject({ message: "The configured record journal does not exist" })
      const fs = yield* FileSystem.FileSystem
      const files = yield* fs.readDirectory(target.folders.raw)
      expect(files).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "reads an owner-only file and refuses unsafe journal files on reopen",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* fixture
      const fs = yield* FileSystem.FileSystem
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const path = target.folders.records ?? ""
      const journal = yield* openJournal(target)
      const expected = yield* journal.read
      yield* fs.chmod(path, 0o400)
      const readOnly = yield* journal.read
      expect(readOnly).toEqual(expected)
      const refusedFile = RecordJournalError.make({ message: "Use an owner-only regular file for the record journal" })
      yield* fs.chmod(path, 0o640)
      const sharedMode = yield* Effect.flip(openJournal(target))
      expect(sharedMode).toEqual(refusedFile)
      yield* fs.chmod(path, 0o600)
      const original = path + ".original"
      yield* fs.link(path, original)
      const linked = yield* Effect.flip(openJournal(target))
      expect(linked).toEqual(refusedFile)
      yield* fs.remove(path)
      yield* fs.symlink(original, path)
      const symlink = yield* Effect.flip(openJournal(target))
      expect(symlink).toEqual(RecordJournalError.make({ message: "Could not open the record journal" }))
      yield* fs.remove(path)
      const made = yield* spawner.exitCode(ChildProcess.make("mkfifo", ["-m", "600", path]))
      expect(Number(made)).toBe(0)
      const pipe = yield* Effect.flip(openJournal(target))
      expect(pipe).toEqual(refusedFile)
      yield* fs.remove(path)
      yield* fs.rename(original, path)
      const restored = yield* journal.read
      expect(restored).toEqual(expected)
    }, Effect.scoped)
  )

  it.effect(
    "persists the exact intent before sending and records a successful reply once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* fixture
      const journal = yield* openJournal(target)
      const started = yield* Deferred.make<void>()
      const finish = yield* Deferred.make<void>()
      const input = create({
        target,
        requestId: "create-1",
        send: Effect.fnUntraced(function* (
          name: string
        ): Effect.fn.Return<
          ReadonlyArray<{ readonly id: string; readonly version: string }>,
          PlatformError.PlatformError | S.SchemaError,
          FileSystem.FileSystem
        > {
          expect(Str.startsWith(name, "Fixture1-")).toBe(true)
          const beforeReply = yield* readDisk(target)
          expect(beforeReply.entries).toEqual([
            Pending.make({ requestId: "create-1", operation: "Create item", name, ids: [] })
          ])
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(finish)
          return [{ id: "item-1", version: "v1" }]
        })
      })
      const first = yield* Effect.forkChild(journal.write(input))
      yield* Deferred.await(started)
      const duplicate = yield* journal.write(input).pipe(Effect.flip, Effect.forkChild)
      yield* Deferred.succeed(finish, undefined)
      const finished = yield* Fiber.join(first)
      const duplicateFailure = yield* Fiber.join(duplicate)
      expect(duplicateFailure).toEqual(RecordJournalError.make({ message: "The request already has a journal entry" }))

      expect(finished.entries).toMatchObject([
        Pending.make({ requestId: "create-1", operation: "Create item" }),
        Confirmed.make({ requestId: "create-1", operation: "Create item", id: "item-1", version: "v1" })
      ])
      const saved = yield* readDisk(target)
      expect(saved).toEqual(finished)
      const fs = yield* FileSystem.FileSystem
      const stat = yield* fs.stat(target.folders.records ?? "")
      expect(stat.mode & 0o777).toBe(0o600)
    }, Effect.scoped)
  )

  it.effect(
    "uses the last confirmed version for cleanup and retains a racing edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const base = yield* fixture
      const action = Target.action.cases.Delete.make({ idField: "route.id" })
      const target = Target.make(
        Struct.assign(base, {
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
      )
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
            prepareRead: ({ records }) => ({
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
            prepareConditionalDelete: ({ records, record: receipt }) => ({
              decision: guard({
                target,
                records,
                req: GuardRequest.make({
                  url: "https://fixture.test/items/" + id,
                  method: "DELETE",
                  headers: R.singleton("content-type", "application/json"),
                  body: Result.getOrThrow(JsonValue.FromJson.encodeResult({ seen: receipt.version })),
                  socket: false,
                  apiRequestsLastMinute: 0
                })
              }),
              send: Effect.gen(function* () {
                sent.push(id)
                expect(O.getOrUndefined(A.last((yield* readDisk(target)).entries))).toMatchObject(
                  Pending.make({ requestId: "delete-" + id, operation: "Delete item", ids: [id] })
                )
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
        const raced = yield* Effect.flip(clean("raced"))
        expect(raced).toBe("DraftMoved")
        expect(sent).toEqual(["clean", "raced"])
        expect(A.takeRight((yield* journal.read).entries, 3)).toMatchObject([
          Pending.make({ requestId: "delete-clean", operation: "Delete item", ids: ["clean"] }),
          Removed.make({ requestId: "delete-clean", id: "clean" }),
          Pending.make({ requestId: "delete-raced", operation: "Delete item", ids: ["raced"] })
        ])
      }).pipe(Effect.provideContext(services))
    }, Effect.scoped)
  )

  it.effect(
    "reopens after a lost reply with earlier records and the full unresolved name intact",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* fixture
      const journal = yield* openJournal(target)
      yield* journal.write(
        create({ target, requestId: "earlier", send: () => Effect.succeed([{ id: "old", version: "3" }]) })
      )
      const transport = yield* Deferred.make<string>()
      const lost = yield* Effect.flip(
        journal.write(
          create({
            target,
            requestId: "lost",
            send: (name) => Deferred.succeed(transport, name).pipe(Effect.andThen(Effect.fail("lost reply")))
          })
        )
      )
      expect(lost).toBe("lost reply")
      const beforeReopen = { expected: yield* journal.read, name: yield* Deferred.await(transport) }

      const reopenedJournal = yield* openJournal(target)
      const list = yield* reopenedJournal.read
      expect(list).toEqual(beforeReopen.expected)
      expect(list.entries).toMatchObject([
        Pending.make({ requestId: "earlier", operation: "Create item" }),
        Confirmed.make({ requestId: "earlier", operation: "Create item", id: "old", version: "3" }),
        Pending.make({ requestId: "lost", operation: "Create item", name: beforeReopen.name })
      ])
      expect(beforeReopen.name).toMatch(/^Fixture1-[a-f0-9-]{36}$/)
      const later = yield* reopenedJournal
        .write(
          create({
            target,
            requestId: "later",
            send: () => Effect.die(RecordJournalError.make({ message: "An unresolved write reached the transport" }))
          })
        )
        .pipe(Effect.flip)
      const laterRefused = isRefused(later)
      assertTrue(laterRefused)
      const reopened = yield* reopenedJournal.read
      expect(reopened).toEqual(beforeReopen.expected)
      const saved = yield* readDisk(target)
      expect(saved).toEqual(reopened)
    }, Effect.scoped)
  )

  it.effect(
    "recovers an unanswered create only from a complete unique whole-name lookup",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* fixture
      const services = yield* Layer.build(RecordJournal.layer(target))
      yield* Effect.gen(function* () {
        const journal = yield* RecordJournal
        const lost = yield* Effect.flip(
          journal.write(
            create({
              target,
              requestId: "lost",
              send: () => Effect.fail("lost reply")
            })
          )
        )
        expect(lost).toBe("lost reply")
        const initial = yield* journal.read
        const recover = (response: (name: string) => unknown) =>
          journal.reconcileCreate({
            requestId: "lost",
            prepare: ({ name, operation }) => {
              expect(operation).toBe("Create item")
              return { decision: pass, lookup: Effect.sync(() => response(name)) }
            }
          })
        const blocked = yield* journal
          .reconcileCreate({
            requestId: "lost",
            prepare: () => ({
              decision: refuse("Read withheld"),
              lookup: Effect.die(RecordJournalError.make({ message: "The withheld lookup ran" }))
            })
          })
          .pipe(Effect.flip)
        const blockedRefused = isRefused(blocked)
        assertTrue(blockedRefused)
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
          yield* Effect.flip(recover(lookup))
          const unchanged = yield* journal.read
          expect(unchanged).toEqual(initial)
        }
        const resolved = yield* recover((name) => ({
          exhaustive: true,
          matches: [{ name, id: "a", createdVersion: "1", currentVersion: "3" }]
        }))
        expect(resolved.entries).toMatchObject([
          Pending.make({ requestId: "lost", operation: "Create item" }),
          Confirmed.make({ requestId: "lost", operation: "Create item", id: "a", version: "1" })
        ])
        yield* Effect.flip(
          journal.reconcileCreate({
            requestId: "lost",
            prepare: () => ({
              decision: pass,
              lookup: Effect.die(RecordJournalError.make({ message: "A second lookup ran for a resolved create" }))
            })
          })
        )
        const stored = yield* readDisk(target)
        expect(stored).toEqual(resolved)
      }).pipe(Effect.provideContext(services))
    }, Effect.scoped)
  )

  it.effect(
    "preserves intent on interruption and refuses a different target on reopen",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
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
      expect(pending.entries).toMatchObject([Pending.make({ requestId: "interrupted", operation: "Create item" })])

      const other = Target.make(Struct.assign(target, { id: "another-target" }))
      const otherFailure = yield* Effect.flip(openJournal(other))
      expect(otherFailure).toEqual(RecordJournalError.make({ message: "The record journal belongs to another target" }))
      const saved = yield* readDisk(target)
      expect(saved).toEqual(pending)
    }, Effect.scoped)
  )

  it.effect(
    "keeps a reply without a version pending and leaves a refused request out",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* fixture
      const journal = yield* openJournal(target)
      const incomplete = journal.write(
        create({
          target,
          requestId: "incomplete",
          send: () => Effect.succeed([{ id: "unconfirmed" }])
        })
      )
      const incompleteFailure = yield* Effect.flip(incomplete)
      expect(incompleteFailure).toEqual(
        RecordJournalError.make({ message: "The target reply did not confirm the write" })
      )

      const refused = journal.write(
        create({
          target: Target.make(Struct.assign(target, { rules: [] })),
          requestId: "refused",
          send: () => Effect.die(RecordJournalError.make({ message: "The refused request reached the transport" }))
        })
      )
      const refusedFailure = yield* Effect.flip(refused)
      expect(refusedFailure).toEqual(
        RecordJournalError.make({
          message: "The guard did not release the write",
          decision: refuse("Unlisted HTTP request")
        })
      )
      const records = yield* readDisk(target)
      expect(records.entries).toMatchObject([Pending.make({ requestId: "incomplete", operation: "Create item" })])
    }, Effect.scoped)
  )
})
