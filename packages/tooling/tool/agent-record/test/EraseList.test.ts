/**
 * An erase and the private list of erased sessions together: what is on the list when, and what an erase does when
 * evidence arrives, an answer is lost or the list cannot be written. Every session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import {
  assertFailure,
  assertSome,
  assertSuccess,
  assertTrue,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import type * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type {
  CaptureStopped,
  EnrollmentUnreadable,
  LedgerUnreadable,
  OutboxUnwritable,
  PrivateModelsUnreadable,
  RebuildStopped,
  RefusalsStopped,
  TransferStopped,
  ViewStopped
} from "@beep/agent-record/AgentRecordTool"

import { nothingFound } from "../src/EraseWords.rules.ts"
import { messagesTable } from "../src/Messages.task.ts"
import { checksumOf } from "../src/RollingChecksum.rules.ts"
import { sharedRebuild } from "../src/SharedRebuild.task.ts"
import { enrollCommand, sendCommand } from "../src/Transfer.command.ts"
import type { OnTheWay } from "./support/EraseStore.fixture.ts"
import {
  LocalWorker,
  conflicting,
  eraseStore,
  onRoute,
  sessionsBuilt,
  turnOf,
  unavailable
} from "./support/EraseStore.fixture.ts"
import { withLines } from "./support/Lines.fixture.ts"
import { listPrivateModels, modelLine } from "./support/ModelLines.fixture.ts"
import { captureAt, projectFolder } from "./support/OwnRun.fixture.ts"
import { printed } from "./support/Processes.fixture.ts"
import { editsList, listOn, opOver, refusedText } from "./support/Refused.fixture.ts"

/** The tag of the error a run ended with, for an error whose text holds a path. */
const failedWith = <A, E>(result: Result.Result<A, E>) =>
  Result.getFailure(result).pipe(
    O.filter(P.hasProperty("tag")),
    O.map(({ tag }) => tag)
  )

type Needs =
  | LocalWorker
  | Command.Environment
  | Digest.Digest
  | SecureRandom.SecureRandom
  | HttpClient.HttpClient
  | FileSystem.FileSystem
  | Scope.Scope

type Stops =
  | CaptureStopped
  | CliError.CliError
  | Config.ConfigError
  | ConfigProvider.SourceError
  | EnrollmentUnreadable
  | LedgerUnreadable
  | OutboxUnwritable
  | PlatformError.PlatformError
  | PrivateModelsUnreadable
  | RebuildStopped
  | RefusalsStopped
  | S.SchemaError
  | ViewStopped
  | TransferStopped

const services = Layer.mergeAll(
  NodeServices.layer,
  FetchHttpClient.layer,
  Digest.layerWebCrypto,
  SecureRandom.layerWebCrypto,
  LocalWorker.layer
)

const stopped = (reason: string) => ({ tag: "RebuildStopped", reason })
const unconfirmed = (session: string) =>
  stopped(
    `Could not confirm the erase journal, so it is not known whether the erase of session ${session} has begun. Rerun ` +
      "the same command to check its state."
  )
const unpublished = stopped("Could not confirm publication of the Witness generation. Check the Worker and retry.")

/** The stop when 1Password does not take the list. */
const unwritten = stopped(
  "The list of erased sessions could not be written to 1Password and read back. No erase started. Run the same command again."
)

/** The stop when the list cannot be read back right before the start. */
const unreadBefore = stopped(
  "The list of erased sessions could not be read from 1Password. No erase started. Run the same command again."
)

/** The warning at a stop for sessions that the command put on the list and did not begin to erase. */
const listed = (sessions: string) =>
  "Each session named here is on the list of erased sessions by now, so its next lines are left out, but this command " +
  `did not remove it and it may still be stored: ${sessions}. Run the command again to remove it.`

/** The same warning when the command stopped while it wrote the list. */
const perhapsListed = (sessions: string) =>
  "Each session named here may be on the list of erased sessions by now, and its next lines are then left out, but " +
  `this command did not remove it and it may still be stored: ${sessions}. Run the command again to remove it.`

/** The file of an invented session, with one turn in it. */
const fileOf = (session: string) => ({ file: `${session}.jsonl`, text: turnOf(session) })

/** The arguments of one command that erases these sessions. */
const erasing = (...sessions: ReadonlyArray<string>) => [
  ...A.flatMap(sessions, (session) => ["--session", session]),
  "--reason",
  "fixture cleanup"
]

/** Change what happens to the start of an erase. */
const atStart = (change: OnTheWay) => onRoute({ method: "POST", path: "/erase", change })

/** Take away what the first machine sent, and plant the same session as sent by a second one. */
const changeSender = (store: Effect.Success<ReturnType<typeof eraseStore>>) =>
  store.keys("evidence/example/one/").pipe(
    Effect.flatMap((keys) => Effect.promise(() => store.bucket.delete([...keys]))),
    Effect.andThen(store.plant({ machine: "two", files: [fileOf("session")] }))
  )

/** How the erase of a session ends on a machine without a list. */
const noList = stopped(
  "No list of erased sessions is set up on this machine, so the next lines of a session would come back. Run " +
    "`bun run beep agents refused --worker <origin> --reference op://<vault>/<item>/<field>` first. No erase started."
)

/** Whether some printed line has this text in it. */
const says = (text: string) => (lines: ReadonlyArray<string>) => A.some(lines, Str.includes(text))

/** Leave a table of messages from before an erase, and tell later whether it is still there. */
const oldTable = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<
  { readonly isLeft: Effect.Effect<boolean, PlatformError.PlatformError> },
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const table = yield* messagesTable(folder)
  yield* fs.makeDirectory(folder, { recursive: true })
  yield* fs.writeFileString(table, "old words")
  return { isLeft: fs.exists(table) }
})

layer(services)("an erase and the list of erased sessions", (it) => {
  it.effect(
    "keeps an erased session's next lines out at capture and out of the tables, and lets the other session's in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      const projects = `${store.home}/.claude/projects/${projectFolder("/invented/widgets")}`
      yield* fs.makeDirectory(projects, { recursive: true })
      const append = (session: string) =>
        fs.writeFileString(
          `${projects}/${session}.jsonl`,
          Str.replace('"type":"user"', '"type":"user","cwd":"/invented/widgets"')(turnOf(session)) + modelLine(),
          { flag: "a" }
        )
      const appendBoth = Effect.forEach(["session", "keep"], append, { concurrency: 1, discard: true })
      const captured = captureAt({ home: store.home, mine: ["/invented/widgets"] }).pipe(store.atHome, withLines)
      const sent = Command.runWith(sendCommand, { version: "0.0.0" })([]).pipe(listOn(store.field), store.atHome)
      yield* store.setUp
      const enrolled = yield* Command.runWith(enrollCommand, { version: "0.0.0" })([
        "--worker",
        store.url,
        "--person",
        "octocat",
        "--machine",
        "studio",
        "--repository",
        "invented/widgets=/invented/widgets"
      ]).pipe(store.atHome, withLines)
      assertTrue(says("private-models.json is missing or holds no list.")(enrolled.lines))
      yield* listPrivateModels(`${store.home}/.config/agent-record`)

      yield* appendBoth
      yield* captured
      yield* sent
      const before = yield* store.manifests
      assertTrue(Str.includes("session.jsonl")(before))
      const erased = yield* store.erase({ args: erasing("session") })
      assertSuccess(erased.value, undefined)

      yield* appendBoth
      const { lines } = yield* captured
      assertTrue(says("Sessions of yours that were erased from the store, so left out: 1.")(lines))
      const old = yield* store.keys("evidence/")
      yield* sent
      const all = yield* store.keys("evidence/")
      // The other session's next lines did go, so the run was captured and sent.
      assertTrue(all.length > old.length)
      const after = yield* store.manifests
      assertTrue(Str.includes("keep.jsonl")(after))
      assertTrue(!Str.includes("session.jsonl")(after))
      yield* sharedRebuild(store.url).pipe(listOn(store.field), store.atHome)
      const built = yield* sessionsBuilt(store)
      deepStrictEqual(built, [["keep", "studio"]])
    }),
    120_000
  )

  it.effect(
    "starts no session erase on a machine without the list, and still erases a secret there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      const secret = "plugh-xyzzy-quux"
      const text = Str.replace("invented", secret)(turnOf("session"))
      yield* store.plant({ machine: "one", files: [{ file: "session.jsonl", text }] })
      const refused = yield* store.erase({ args: erasing("session") })
      assertFailure(refused.value, noList)
      const unjournaled = yield* store.keys("erase/")
      deepStrictEqual(unjournaled, [])

      const bytes = new TextEncoder().encode(secret)
      const fingerprint = yield* store.hashOf(secret)
      const args = [
        "--fingerprint",
        fingerprint,
        "--byte-length",
        `${bytes.length}`,
        "--checksum",
        Str.padStart(4, "0")(checksumOf(bytes).toString(16)),
        "--reason",
        "fixture cleanup"
      ]
      const erased = yield* store.erase({ args })
      assertSuccess(erased.value, undefined)
      assertTrue(
        says("The other machines may not be waiting, because the list of erased sessions is not set up here")(
          erased.lines
        )
      )
      assertTrue(says("nothing removes a secret from that copy")(erased.lines))
      const removed = yield* store.hashOf(text)
      const left = yield* store.keys("evidence/")
      assertTrue(!A.some(left, Str.includes(removed)))

      // Another machine's erase leaves this machine's table of messages behind, with the secret still in it.
      const table = yield* oldTable(store.messages)
      const again = yield* store.erase({ args })
      assertFailure(again.value, stopped(nothingFound([])))
      const isLeft = yield* table.isLeft
      assertTrue(!isLeft)
    }),
    120_000
  )

  it.effect(
    "starts no session erase when 1Password does not give back what was written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session")] })
      const before = yield* store.keys("evidence/")
      const refused = yield* store.erase({
        args: erasing("session"),
        op: (command) => (editsList(command) ? Effect.succeed(printed("")) : opOver(store.field)(command))
      })
      assertFailure(
        refused.value,
        stopped(
          "The list of erased sessions could not be written to 1Password and read back. No erase started. Run the " +
            "same command again."
        )
      )
      const unjournaled = yield* store.keys("erase/")
      deepStrictEqual(unjournaled, [])
      const after = yield* store.keys("evidence/")
      deepStrictEqual(after, before)
    }),
    120_000
  )

  it.effect(
    "lifts a hold that was written and could not be read back, or says that one may be left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session")] })
      const mayBeHeld = says("This erase may still hold the store. If it does, machines with the list of erased")
      /** 1Password whose next `failing` answers are empty once the list was written for the first time. */
      const failingAfterWrite = Effect.fnUntraced(function* (
        failing: number
      ): Effect.fn.Return<ReturnType<typeof opOver>> {
        const edited = yield* Ref.make(false)
        const left = yield* Ref.make(0)
        return (command) => {
          const answer = opOver(store.field)(command)
          if (editsList(command))
            return Effect.tap(answer, () =>
              Ref.getAndSet(edited, true).pipe(
                Effect.flatMap((before) => (before ? Effect.void : Ref.set(left, failing)))
              )
            )
          return Ref.getAndUpdate(left, (count) => Num.max(count - 1, 0)).pipe(
            Effect.flatMap((count) => (count > 0 ? Effect.succeedNone : answer))
          )
        }
      })
      const unread = stopped(
        "The list of erased sessions could not be read from 1Password. No erase started. Run the same command again."
      )

      const once = yield* failingAfterWrite(1)
      const lifted = yield* store.erase({ args: erasing("session"), op: once })
      assertFailure(lifted.value, unread)
      assertTrue(!mayBeHeld(lifted.lines))
      const free = yield* store.list
      deepStrictEqual(free, { ids: [], holds: 0 })

      const often = yield* failingAfterWrite(100)
      const left = yield* store.erase({ args: erasing("session"), op: often })
      assertFailure(left.value, unread)
      assertTrue(mayBeHeld(left.lines))
      const held = yield* store.list
      deepStrictEqual(held, { ids: [], holds: 1 })
      const unjournaled = yield* store.keys("erase/")
      deepStrictEqual(unjournaled, [])
    }),
    120_000
  )

  it.effect(
    "has the session on the list, the store held and no messages kept before it starts, and says so when it runs again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const before = yield* oldTable(store.messages)
      const seen = yield* Ref.make(
        O.none<{ readonly ids: ReadonlyArray<string>; readonly holds: number; readonly isLeft: boolean }>()
      )
      const erased = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ answer }) =>
          Effect.all({ list: store.list, isLeft: Effect.orDie(before.isLeft) }, { concurrency: 1 }).pipe(
            Effect.flatMap(({ list, isLeft }) => Ref.set(seen, O.some({ ...list, isLeft }))),
            Effect.andThen(answer)
          )
        )
      })
      assertSuccess(erased.value, undefined)
      const atTheStart = yield* Ref.get(seen)
      deepStrictEqual(atTheStart, O.some({ ids: ["session"], holds: 1, isLeft: false }))
      const after = yield* store.list
      deepStrictEqual(after, { ids: ["session"], holds: 0 })
      const table = yield* oldTable(store.messages)
      const again = yield* store.erase({ args: erasing("session") })
      assertSuccess(again.value, undefined)
      const isLeft = yield* table.isLeft
      assertTrue(!isLeft)
      assertTrue(
        says("Nothing to erase. Each session named is on the list of erased sessions and is not stored.")(again.lines)
      )
      const proof = yield* store.keys("erase/tombstones/")
      strictEqual(proof.length, 1)
      const lifted = yield* store.list
      deepStrictEqual(lifted, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "leaves no machine waiting when the messages kept here cannot be removed after another machine's erase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const erased = yield* store.erase({ args: erasing("session") })
      assertSuccess(erased.value, undefined)
      // A file where the folder around the messages should be, so nothing under it can be removed.
      const around = `${store.home}/.cache/agent-record/messages`
      yield* fs.remove(around, { recursive: true })
      yield* fs.writeFileString(around, "in the way")
      const again = yield* store.erase({ args: erasing("session") })
      assertSome(failedWith(again.value), "PlatformError")
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "plans again when a run lands right before the start, and erases the session from that run too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const landed = yield* Ref.make(false)
      const late = store.plant({
        machine: "one",
        run: "2031-01-02T00-00-00-000Z-000002",
        files: [{ file: "session.jsonl", text: Str.repeat(2)(turnOf("session")) }, fileOf("other")]
      })
      const erased = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ answer }) =>
          Ref.getAndSet(landed, true).pipe(
            Effect.flatMap((already) => (already ? Effect.void : late)),
            Effect.andThen(answer)
          )
        )
      })
      assertSuccess(erased.value, undefined)
      assertTrue(says("Evidence is still arriving. Planning again shortly.")(erased.lines))
      const manifests = yield* store.manifests
      assertTrue(Str.includes("other.jsonl")(manifests))
      assertTrue(!Str.includes("session.jsonl")(manifests))
      const proof = yield* store.keys("erase/tombstones/")
      strictEqual(proof.length, 1)
    }),
    120_000
  )

  it.effect(
    "says that a session is on the list and was not removed when the Worker refuses the plan or evidence keeps arriving",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const refused = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ request }) => request.pipe(conflicting, Effect.succeed))
      })
      assertFailure(
        refused.value,
        stopped("The Worker refused the plan, although the evidence had not changed. No erase started.")
      )
      assertTrue(says(listed("session (example/one)"))(refused.lines))
      const landed = yield* Ref.make(1)
      const arriving = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ answer }) =>
          Ref.updateAndGet(landed, Num.increment).pipe(
            Effect.flatMap((n) =>
              store.plant({
                machine: "one",
                run: `2031-01-0${n}T00-00-00-000Z-00000${n}`,
                files: [fileOf(`other-${n}`)]
              })
            ),
            Effect.andThen(answer)
          )
        )
      })
      assertFailure(
        arriving.value,
        stopped(
          "New evidence arrived each time this erase was planned. Wait until no machine is sending, then run this again. No erase started."
        )
      )
      assertTrue(says(listed("session (example/one)"))(arriving.lines))
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["session"], holds: 0 })
      const manifests = yield* store.manifests
      assertTrue(Str.includes("session.jsonl")(manifests))
    }),
    120_000
  )

  it.effect(
    "names the later session when the evidence cannot be read again once the first is erased",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("keep")] })
      const finished = yield* Ref.make(false)
      const halfway = yield* store.erase({
        args: erasing("first", "second"),
        onTheWay: ({ answer, request }) => {
          const { pathname } = new URL(request.url)
          if (Str.endsWith("/finish")(pathname)) return Effect.tap(answer, () => Ref.set(finished, true))
          if (pathname !== "/rebuild/evidence") return answer
          return Ref.get(finished).pipe(
            Effect.flatMap((isLate) => (isLate ? request.pipe(unavailable, Effect.succeed) : answer))
          )
        }
      })
      assertFailure(
        halfway.value,
        stopped(
          "Evidence could not be fully read or decoded at the evidence listing. No erase started; coverage is incomplete."
        )
      )
      assertTrue(says("Erased before this command stopped: first.")(halfway.lines))
      assertTrue(says(listed("second (example/one)"))(halfway.lines))
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["first", "second"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "names the sender that it put on the list when a second sender turns up before the erase starts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const late = store.plant({ machine: "two", files: [fileOf("session")] })
      const refused = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ answer }) => Effect.andThen(late, answer))
      })
      assertFailure(
        refused.value,
        stopped("Choose --person and --machine from example/one, example/two. No objects changed.")
      )
      assertTrue(
        says(
          `${listed("session (example/one)")} If it asks for --person and --machine, the list has the sender shown here.`
        )(refused.lines)
      )
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "names both senders when the session's sender changes and 1Password then fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session")] })
      yield* store.plant({ machine: "three", files: [fileOf("keep")] })
      const refused = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ request }) => Effect.as(changeSender(store), conflicting(request))),
        op: (command) =>
          editsList(command) && Str.includes("two")(command.stdin) ? Effect.succeedNone : opOver(store.field)(command)
      })
      assertFailure(refused.value, unwritten)
      assertTrue(says(listed("session (example/one)"))(refused.lines))
      assertTrue(says(perhapsListed("session (example/two)"))(refused.lines))
      const list = yield* store.list
      deepStrictEqual(list.ids, ["session"])
    }),
    120_000
  )

  it.effect(
    "names neither sender once the erase began under the second one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session")] })
      yield* store.plant({ machine: "three", files: [fileOf("lost"), fileOf("later")] })
      const starts = yield* Ref.make(0)
      const lost = yield* store.erase({
        args: erasing("session", "lost", "later"),
        onTheWay: atStart(({ answer, request }) =>
          Ref.getAndUpdate(starts, Num.increment).pipe(
            Effect.flatMap((before) => {
              if (before === 0) return Effect.as(changeSender(store), conflicting(request))
              return before === 1 ? answer : request.pipe(unavailable, Effect.succeed)
            })
          )
        )
      })
      assertFailure(lost.value, unconfirmed("lost"))
      assertTrue(says(listed("later (example/three)"))(lost.lines))
      const list = yield* store.list
      deepStrictEqual(list.ids, ["later", "lost", "session", "session"])
    }),
    120_000
  )

  it.effect(
    "names only the sessions after the one whose start it cannot confirm",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("third")] })
      const lost = yield* store.erase({
        args: erasing("first", "second", "third"),
        onTheWay: atStart(({ request }) => request.pipe(unavailable, Effect.succeed))
      })
      assertFailure(lost.value, unconfirmed("first"))
      assertTrue(says(listed("second (example/one), third (example/one)"))(lost.lines))
    }),
    120_000
  )

  it.effect(
    "names the session when 1Password took it and this machine's copy of the list cannot be written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const folder = `${store.home}/.config/agent-record/refused`
      const stuck = yield* store
        .erase({
          args: erasing("session"),
          op: (command) =>
            opOver(store.field)(command).pipe(
              Effect.tap(() =>
                editsList(command) && Str.includes("sessionId")(command.stdin)
                  ? Effect.orDie(fs.chmod(folder, 0o500))
                  : Effect.void
              )
            )
        })
        .pipe(Effect.ensuring(Effect.ignore(fs.chmod(folder, 0o700))))
      assertSome(failedWith(stuck.value), "PlatformError")
      assertTrue(says(perhapsListed("session (example/one)"))(stuck.lines))
      const list = yield* store.list
      deepStrictEqual(list.ids, ["session"])
      const manifests = yield* store.manifests
      assertTrue(Str.includes("session.jsonl")(manifests))
    }),
    120_000
  )

  it.effect(
    "goes on when the start was stored and only its answer was lost",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const erased = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ answer, request }) => Effect.as(answer, unavailable(request)))
      })
      assertSuccess(erased.value, undefined)
      const manifests = yield* store.manifests
      assertTrue(!Str.includes("session.jsonl")(manifests))
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "keeps the store held when it cannot tell whether an erase started, and the same command takes over",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const lost = yield* store.erase({
        args: erasing("session"),
        onTheWay: atStart(({ request }) => request.pipe(unavailable, Effect.succeed))
      })
      assertFailure(lost.value, unconfirmed("session"))
      assertTrue(!says("Each session named here")(lost.lines))
      assertTrue(says("Machines with the list of erased sessions send nothing until ")(lost.lines))
      const unjournaled = yield* store.keys("erase/")
      deepStrictEqual(unjournaled, [])
      const held = yield* store.list
      deepStrictEqual(held, { ids: ["session"], holds: 1 })
      const again = yield* store.erase({ args: erasing("session") })
      assertSuccess(again.value, undefined)
      const lifted = yield* store.list
      deepStrictEqual(lifted, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "takes over the erase that an earlier run of the same command journaled meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const context = yield* Effect.context<Needs>()
      const asked = yield* Ref.make(0)
      // The first run stops once its erase is journaled.
      const first = store.erase({
        args: erasing("session"),
        onTheWay: ({ answer, request }) =>
          Str.endsWith("/apply")(new URL(request.url).pathname) ? request.pipe(unavailable, Effect.succeed) : answer
      })
      // It is journaled after the second run looked for one and before that run plans.
      const second = yield* store.erase({
        args: erasing("session"),
        onTheWay: onRoute({
          method: "GET",
          path: "/erase",
          change: ({ answer }) =>
            Ref.updateAndGet(asked, Num.increment).pipe(
              Effect.flatMap((count) =>
                count === 2 ? first.pipe(Effect.provideContext(context), Effect.asVoid) : Effect.void
              ),
              Effect.andThen(answer)
            )
        })
      })
      assertSuccess(second.value, undefined)
      const manifests = yield* store.manifests
      assertTrue(!Str.includes("session.jsonl")(manifests))
      const proof = yield* store.keys("erase/tombstones/")
      strictEqual(proof.length, 1)
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "takes over an erase of the same command that removed the first session before this run read the evidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const context = yield* Effect.context<Needs>()
      // With one session nothing is left to start. With two the Worker refuses to start the second.
      const removedMeanwhile = Effect.fnUntraced(function* (
        sessions: ReadonlyArray<string>
      ): Effect.fn.Return<void, Stops, Needs> {
        const store = yield* eraseStore()
        yield* store.setUp
        yield* store.plant({ machine: "one", files: A.map([...sessions, "keep"], fileOf) })
        const asked = yield* Ref.make(0)
        // The first run stops between its edits and its new tables.
        const first = store
          .erase({
            args: erasing(...sessions),
            onTheWay: onRoute({
              method: "PUT",
              path: "/rebuild/current",
              change: ({ request }) => request.pipe(unavailable, Effect.succeed)
            })
          })
          .pipe(
            Effect.map(({ value }) => assertFailure(value, unpublished)),
            Effect.orDie,
            Effect.provideContext(context)
          )
        // The second run hears that nothing is under way, and then the first one starts.
        const second = yield* store.erase({
          args: erasing(...sessions),
          onTheWay: onRoute({
            method: "GET",
            path: "/erase",
            change: ({ answer }) =>
              Effect.tap(answer, () =>
                Ref.updateAndGet(asked, Num.increment).pipe(
                  Effect.flatMap((count) => (count === 2 ? first : Effect.void))
                )
              )
          })
        })
        assertSuccess(second.value, undefined)
        assertTrue(says("Erase complete. ")(second.lines))
        const finished = yield* store.keys("erase/complete/")
        strictEqual(finished.length, sessions.length)
        const built = yield* sessionsBuilt(store)
        deepStrictEqual(built, [["keep", "one"]])
        const list = yield* store.list
        deepStrictEqual(list, { ids: sessions, holds: 0 })
      })
      yield* removedMeanwhile(["session"])
      yield* removedMeanwhile(["first", "second"])
    }),
    120_000
  )

  it.effect(
    "keeps the store held when it stops and the Worker cannot say whether another run has an erase under way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session")] })
      const asked = yield* Ref.make(0)
      // 1Password fails once the run plans, and is back when the Worker fails.
      const refused = yield* store.erase({
        args: erasing("session"),
        op: (command) =>
          Ref.get(asked).pipe(
            Effect.flatMap((count) => (count === 2 ? Effect.succeedNone : opOver(store.field)(command)))
          ),
        onTheWay: onRoute({
          method: "GET",
          path: "/erase",
          change: ({ answer, request }) =>
            Ref.updateAndGet(asked, Num.increment).pipe(
              Effect.flatMap((count) => (count > 2 ? request.pipe(unavailable, Effect.succeed) : answer))
            )
        })
      })
      assertFailure(refused.value, unreadBefore)
      assertTrue(says(perhapsListed("session (example/one)"))(refused.lines))
      assertTrue(says("Machines with the list of erased sessions send nothing until ")(refused.lines))
      const list = yield* store.list
      deepStrictEqual(list, { ids: [], holds: 1 })
    }),
    120_000
  )

  it.effect(
    "names a machine whose run is only partly stored, and calls no session gone while such a run may hold it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      yield* store.plant({ machine: "two", files: [fileOf("session")], whole: false })
      const erased = yield* store.erase({ args: erasing("session") })
      assertSuccess(erased.value, undefined)
      assertTrue(
        says("A run from example/two is only partly stored, so this erase did not cover it. Run `bun run beep agents")(
          erased.lines
        )
      )
      const again = yield* store.erase({ args: erasing("session") })
      assertFailure(
        again.value,
        stopped(
          "A run from example/two is only partly stored, and no stored manifest names this session. Run `bun run beep " +
            "agents send` on that machine, then run this again. No erase started."
        )
      )
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["session"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "erases none of several sessions when one of them has two senders",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("both"), fileOf("third")] })
      yield* store.plant({ machine: "two", files: [fileOf("both")] })
      const refused = yield* store.erase({ args: erasing("first", "both", "third") })
      assertFailure(
        refused.value,
        stopped(
          "both: Choose --person and --machine from example/one, example/two. No objects changed. Erase that session " +
            "in its own command."
        )
      )
      const unjournaled = yield* store.keys("erase/")
      deepStrictEqual(unjournaled, [])
      const list = yield* store.list
      deepStrictEqual(list, { ids: [], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "erases two sessions of one run in one command, each with its own tombstone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("keep")] })
      const erased = yield* store.erase({ args: erasing("first", "second") })
      assertSuccess(erased.value, undefined)
      assertTrue(says("Erase complete. Tombstones ")(erased.lines))
      const proof = yield* store.keys("erase/tombstones/")
      strictEqual(proof.length, 2)
      const built = yield* sessionsBuilt(store)
      deepStrictEqual(built, [["keep", "one"]])
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["first", "second"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "says what is erased already when it stops between two sessions, and the same command erases the rest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("keep")] })
      const starts = yield* Ref.make(0)
      const halfway = yield* store.erase({
        args: erasing("first", "second"),
        onTheWay: atStart(({ answer, request }) =>
          Ref.updateAndGet(starts, Num.increment).pipe(
            Effect.flatMap((count) => (count === 2 ? request.pipe(unavailable, Effect.succeed) : answer))
          )
        )
      })
      assertFailure(halfway.value, unconfirmed("second"))
      assertTrue(
        says("Erased before this command stopped: first. Running the same command again goes on with the rest.")(
          halfway.lines
        )
      )
      const again = yield* store.erase({ args: erasing("first", "second") })
      assertSuccess(again.value, undefined)
      assertTrue(says(" Already gone: first.")(again.lines))
      const proof = yield* store.keys("erase/tombstones/")
      strictEqual(proof.length, 2)
      const list = yield* store.list
      deepStrictEqual(list, { ids: ["first", "second"], holds: 0 })
    }),
    120_000
  )

  it.effect(
    "erases the rest of a command after a stop, although a machine's run stays only partly stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("keep")] })
      yield* store.plant({ machine: "two", files: [fileOf("other")], whole: false })
      const alone = yield* store.erase({ args: erasing("first") })
      assertSuccess(alone.value, undefined)
      const both = yield* store.erase({ args: erasing("first", "second") })
      assertSuccess(both.value, undefined)
      assertTrue(says(" Already gone: first.")(both.lines))
      assertTrue(says("A run from example/two is only partly stored, so this erase did not cover it.")(both.lines))
      const built = yield* sessionsBuilt(store)
      deepStrictEqual(built, [["keep", "one"]])
    }),
    120_000
  )

  it.effect(
    "finishes an erase that is under way when the list cannot be written, and starts no other session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("keep")] })
      const interrupted = yield* store.erase({
        args: erasing("first", "second"),
        onTheWay: ({ answer, request }) =>
          Str.endsWith("/apply")(new URL(request.url).pathname) ? request.pipe(unavailable, Effect.succeed) : answer
      })
      assertFailure(interrupted.value, stopped("Could not confirm the evidence edits. Rerun this erase to resume."))
      assertTrue(says("The erase of session first has begun and may not be finished.")(interrupted.lines))
      const again = yield* store.erase({ args: erasing("first", "second"), op: () => Effect.succeedNone })
      assertFailure(again.value, unreadBefore)
      assertTrue(says(perhapsListed("second (example/one)"))(again.lines))
      assertTrue(says("Erased before this command stopped: first.")(again.lines))
      const manifests = yield* store.manifests
      assertTrue(!Str.includes("first.jsonl")(manifests))
      assertTrue(Str.includes("second.jsonl")(manifests))
      const finished = yield* store.keys("erase/complete/")
      strictEqual(finished.length, 1)
    }),
    120_000
  )

  it.effect(
    "says that a session is missing from the list when a resumed erase cannot put it there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("session"), fileOf("keep")] })
      const interrupted = yield* store.erase({
        args: erasing("session"),
        onTheWay: onRoute({
          method: "PUT",
          path: "/rebuild/current",
          change: ({ request }) => request.pipe(unavailable, Effect.succeed)
        })
      })
      assertFailure(interrupted.value, unpublished)
      // Someone put an empty list in the field, and this machine's copy is gone too.
      const empty = yield* refusedText({ entries: [] })
      yield* Ref.set(store.field, O.some(empty))
      yield* fs.remove(store.copy)
      yield* store.setUp
      const resumed = yield* store.erase({ args: erasing("session") })
      assertSuccess(resumed.value, undefined)
      assertTrue(
        says("Session session is not on the list of erased sessions, so its next lines can come back and ")(
          resumed.lines
        )
      )
    }),
    120_000
  )

  it.effect(
    "names no later session when this machine has no list to put it on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Stops, Needs> {
      const fs = yield* FileSystem.FileSystem
      const store = yield* eraseStore()
      yield* store.setUp
      yield* store.plant({ machine: "one", files: [fileOf("first"), fileOf("second"), fileOf("keep")] })
      const interrupted = yield* store.erase({
        args: erasing("first"),
        onTheWay: onRoute({
          method: "PUT",
          path: "/rebuild/current",
          change: ({ request }) => request.pipe(unavailable, Effect.succeed)
        })
      })
      assertFailure(interrupted.value, unpublished)
      yield* fs.remove(store.copy)
      const resumed = yield* store.erase({ args: erasing("first", "second") })
      assertFailure(resumed.value, noList)
      assertTrue(says("Erased before this command stopped: first.")(resumed.lines))
      assertTrue(!says("on the list of erased sessions by now")(resumed.lines))
      const list = yield* store.list
      deepStrictEqual(list.ids, ["first"])
    }),
    120_000
  )
})
