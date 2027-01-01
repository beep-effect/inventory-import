/**
 * One browser with a prepared offline draft, for the page's own code in Node: its storage, its locks, its private
 * worker and the server it asks for access. A tab is a fresh copy of the page's modules on the same browser, so a
 * reload and a second tab keep only what the browser keeps.
 *
 * The worker here speaks the page's real messages and keeps the draft, but it sends nothing: it only records whose
 * draft it was told to send.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { vi } from "vitest"

import { OfflineAnswer, OfflineClaim, OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { confirmBlock } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { KeptBecause, OwnerAccess, RefusedBecause, UnopenedBecause } from "@inventory/catalog-local/Draft"
import {
  Command,
  Draft,
  Enrollment,
  Reply,
  Request,
  SharingCommand,
  Start,
  Unopened
} from "@inventory/catalog-local/Draft"
import { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"
import type { LockAsked } from "@inventory/client/Locks.browser"
import { OrganizationId } from "@inventory/kernel/Ids"
import { MemberKey } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import type { Departing } from "../../../src/web/Offline/Cleanup.browser.ts"
import { cleanupOwner, fileScope } from "../../../src/web/Offline/Cleanup.browser.ts"
import { comparisonPace } from "../../../src/web/Offline/Comparing.data.ts"
import { indexKey } from "../../../src/web/Offline/Index.data.ts"
import { operation } from "../../../src/web/Offline/Owner.browser.ts"
import { OfflineIndex, cutoff } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { settle, until } from "./root.ts"

const origin = "http://127.0.0.1:3124"

/** Whose draft the browser holds. */
export const draftOwner = MemberKey.make("mem_dana/org_prairie")

/** Who signs out of the browser. */
export const draftAccount: Departing = {
  email: AccountEmail.decodeOption("dana@example.com"),
  actor: O.none(),
  organizations: []
}

/** What the server says when the page asks for access again. */
export type SiteAnswer =
  | { readonly kind: "Granted"; readonly role: Role; readonly noNewFiles?: boolean }
  | { readonly kind: "Removed" }
  /** The header names a member the session is not. */
  | { readonly kind: "AnotherMember" }
  /** A true signature under a claim for somebody else. */
  | { readonly kind: "AnotherAccount" }
  | { readonly kind: "SessionExpired" }
  /** The site is there and cannot answer now. */
  | { readonly kind: "Unavailable" }
  | { readonly kind: "NoAnswer" }

interface Sender {
  readonly channel: string
  readonly sharesAs: O.Option<string>
  readonly running: () => boolean
  /** What the real sender asks before each request and each save. No answer comes from a page that let it go. */
  readonly mayWrite: Effect.Effect<boolean>
  /** Tells every tab how far the shared draft is, as the real sender does after a save. */
  readonly tell: (sharing: SharedDraft) => void
  /** Tells every tab that this worker serves them now, as the real one does once it has the lock. */
  readonly announce: () => void
  /** Stops serving, as the real worker does when its storage fails under it. */
  readonly fail: () => void
}

/** One thing the browser waits for: when it has come so far, and what lets it go on. */
interface Gate {
  readonly reached: Effect.Effect<void>
  readonly release: Effect.Effect<unknown>
}

/** Lets everything through until it holds the next one to come. */
export const turnstile = () => {
  const next = MutableRef.make(Effect.void)
  const pass = Effect.suspend(() => MutableRef.getAndSet(next, Effect.void))
  const hold = (): Gate => {
    const reached = Deferred.makeUnsafe<void>()
    const released = Deferred.makeUnsafe<void>()
    MutableRef.set(next, Deferred.succeed(reached, undefined).pipe(Effect.andThen(Deferred.await(released))))
    return { reached: Deferred.await(reached), release: Deferred.succeed(released, undefined) }
  }
  return { hold, pass }
}

interface Asked {
  readonly file: File
  readonly sheet: O.Option<string>
  /** Tells the page how far the reader is. Only the page itself listens. */
  readonly onProgress?: (read: { readonly rowsRead: number }) => void
}
type Reads = (asked: Asked) => Effect.Effect<LocalFile, RefusedFile>

interface Device {
  readonly site: MutableRef.MutableRef<SiteAnswer>
  readonly asked: ReadonlyArray<{ readonly member: string | null; readonly path: string }>
  /** Holds the server's next answer once it is given. */
  readonly holdAnswer: () => Gate
  /** Holds the next check of the browser's storage. */
  readonly holdProof: () => Gate
  /** Holds the next request on its way to the worker, which serves the others meanwhile. A page closed meanwhile takes its worker with it. */
  readonly holdRequest: () => Gate
  /** Holds the worker's next answer to a request, once it has done what was asked. Later requests wait behind it. */
  readonly holdReply: () => Gate
  /** Holds the server's next answer about the shared import once it is given. */
  readonly holdImport: () => Gate
  /** Holds the next frame the browser draws. */
  readonly holdFrame: () => Gate
  /** Says whether the browser has room left to save anything. */
  readonly hasRoom: (room: boolean) => void
  /** Why the worker says that a press changed nothing. */
  readonly kept: MutableRef.MutableRef<O.Option<KeptBecause>>
  readonly workers: ReadonlyArray<Sender>
  /** The commands the worker did not refuse. */
  readonly commands: ReadonlyArray<Request["command"]>
  /** The worker's own record of the shared draft. */
  readonly shared: MutableRef.MutableRef<O.Option<SharedDraft>>
  readonly deleted: ReadonlyArray<string>
  /** The worker's draft, or none once it let the copy go. */
  readonly draft: MutableRef.MutableRef<O.Option<Draft>>
  /** Every file the browser keeps, each under its own scope, so that one left behind is counted. */
  readonly files: MutableHashMap.MutableHashMap<string, File>
  /** Whether the browser has room to keep a file. */
  readonly keepsFiles: MutableRef.MutableRef<boolean>
  /** What the reader makes of a file. By default one row, whatever the file holds. */
  readonly reader: MutableRef.MutableRef<Reads>
  /** Why the worker refuses a command, and which ones. */
  readonly refuses: MutableRef.MutableRef<(command: Request["command"]) => O.Option<RefusedBecause>>
  /** Why the worker cannot open the saved work. */
  readonly unopened: MutableRef.MutableRef<O.Option<UnopenedBecause>>
  /** Why the worker cannot write the proof that the browser keeps the work, or none where it can. */
  readonly unproved: MutableRef.MutableRef<O.Option<UnopenedBecause>>
  /** The nonces of earlier proofs in the private database. One the browser cleared holds none. */
  readonly nonces: MutableRef.MutableRef<ReadonlyArray<string>>
  /** The proofs of the storage that were begun, in their order. */
  readonly proofs: ReadonlyArray<Start>
  /** Whether the worker opened the saved work for writing. */
  readonly access: MutableRef.MutableRef<OwnerAccess>
  /** The scopes whose file was erased, and whether the next erasing ends in a failure after it. */
  readonly erased: ReadonlyArray<ProgressScope>
  readonly eraseFails: MutableRef.MutableRef<boolean>
  readonly erase: (scope: ProgressScope) => Effect.Effect<void, string>
  /** The shared import as the server has it, or none while it cannot be read. */
  readonly imported: MutableRef.MutableRef<O.Option<ImportView>>
  /** How many reads of the shared import have ended on a page, whatever they found. */
  readonly importsRead: MutableRef.MutableRef<number>
  /** Whether the server says that the import is gone, where it has none. */
  readonly removed: MutableRef.MutableRef<boolean>
  /** Whether the browser draws the page. It draws nothing of a hidden one. */
  readonly draws: MutableRef.MutableRef<boolean>
  readonly draftId: string
  readonly scope: string
  /** The one prepared row, or none once it was cleared. */
  readonly row: () => O.Option<Prepared>
  /** The browser's index as it is stored, for a tab that is told of it late. */
  readonly index: () => string | null
  /** Writes what another page of this browser put in the row. No open tab hears of it. */
  readonly amend: (change: (row: Prepared) => Prepared) => Effect.Effect<void>
}

/** One tab: the page's modules, loaded afresh. */
interface Tab {
  readonly runtime: typeof import("../../../src/web/Offline/Offline.runtime.ts")
  /** Waits until the last press or check has come to its end. */
  readonly opened: Effect.Effect<void>
  /** The browser tells this tab that another one wrote the index. */
  readonly hearIndex: () => void
  /** The browser tells late of a write, with the text the record had then. */
  readonly hearLate: (older: string | null) => void
  /** The person closes the tab, or leaves the page to load it again. */
  readonly close: () => void
  /** The browser says that the connection is gone. */
  readonly disconnect: () => void
  /** The browser says that the connection is back. */
  readonly reconnect: () => void
  /** The person looks at the tab again. */
  readonly look: () => void
  /** The page stays open and untouched until its next round of questions. */
  readonly round: () => void
  /** The person turns to another tab, or back to this one, which fires no event here. */
  readonly isSeen: (seen: boolean) => void
  /** The person goes back to the closed page, which the browser had kept as it was. */
  readonly comeBack: (input: { readonly online: boolean }) => void
}

const device = MutableRef.make<
  O.Option<Device & { readonly fetch: typeof fetch; readonly storage: Pick<Storage, "getItem"> }>
>(O.none())
const locks = MutableRef.make(MutableHashMap.empty<string, Semaphore.Semaphore>())
/** How many holders and waiters the browser's index has now. */
const indexClaims = MutableRef.make(0)

/** One holder at a time for each name, as the browser's Web Locks do. */
const hold = (asked: LockAsked) =>
  Effect.suspend(() => {
    const names = MutableRef.get(locks)
    MutableHashMap.modifyAt(
      names,
      asked.name,
      O.orElseSome(() => Semaphore.makeUnsafe(1))
    )
    const lock = names.pipe(MutableHashMap.get(asked.name), O.getOrThrow)
    const held = Effect.acquireRelease(Effect.as(lock.take(1), true), () => lock.release(1))
    if (asked.name !== indexKey) return held
    const claim = Effect.acquireRelease(
      Effect.sync(() => MutableRef.update(indexClaims, Num.increment)),
      () => Effect.sync(() => MutableRef.update(indexClaims, Num.decrement))
    )
    return Effect.andThen(claim, held)
  })
vi.mock("@inventory/client/Locks.browser", () => ({ holdLock: (asked: LockAsked) => hold(asked) }))

const sample = new File(["sku\nSHH-9574\n"], "items_clean.csv")
vi.mock("@inventory/review/SavedProgress/SavedFile.browser", () => ({
  loadFile: (scope: ProgressScope) =>
    Effect.sync(() => MutableHashMap.get(device.pipe(MutableRef.get, O.getOrThrow).files, progressKey(scope))),
  saveFile: (scope: ProgressScope, file: File) =>
    Effect.suspend(() => {
      const kept = device.pipe(MutableRef.get, O.getOrThrow)
      if (!MutableRef.get(kept.keepsFiles)) return Effect.fail("the browser")
      return Effect.sync(() => MutableHashMap.set(kept.files, progressKey(scope), file))
    }),
  eraseSignedOutFile: (scope: ProgressScope) =>
    Effect.suspend(() => device.pipe(MutableRef.get, O.getOrThrow).erase(scope))
}))

const piecesOf = (key: string) => ({
  start: {
    key,
    head: {
      fileName: sample.name,
      kind: "Csv" as const,
      sheet: null,
      headerRowNumber: 1,
      columns: [{ index: 0, label: "sku", letter: "A" }],
      notes: []
    },
    rowCount: 1,
    chunkCount: 1
  },
  chunks: [{ seq: 0, rows: [{ rowNumber: 2, cells: [{ text: "SHH-9574" }] }] }]
})

interface Sheet {
  readonly name: string
  readonly rowCount: number
}

/** The reader as it takes a file of one row: a CSV without sheets, or a workbook read from the asked sheet or its first. */
export const readAs =
  (sheets: ReadonlyArray<Sheet>): Reads =>
  ({ file, sheet }) => {
    const { chunks, start } = piecesOf(SecureRandom.uuidV4Unsafe())
    const listed = A.map(sheets, (one, index) => ({ ...one, position: index + 1, visibility: "visible" as const }))
    const chosen = pipe(
      listed,
      A.findFirst(({ name }) => O.contains(sheet, name)),
      O.orElse(() => A.head(listed)),
      O.map(({ name, position }) => ({
        name,
        position,
        sheetCount: listed.length,
        reason: "MostData" as const,
        explanation: "It has the most rows."
      }))
    )
    const headOf = { ...start.head, fileName: file.name }
    const read = O.match(chosen, {
      onNone: () => ({ start: { ...start, head: headOf }, chunks, workbook: null }),
      onSome: (one) => ({
        start: { ...start, head: { ...headOf, kind: "Xlsx" as const, sheet: one.name } },
        chunks,
        workbook: { sheets: listed, chosen: one }
      })
    })
    return LocalFile.decodeEffect(read).pipe(Effect.orDie)
  }

// Node has no worker that reads a spreadsheet. A test says what the reader makes of the file.
vi.mock("@inventory/catalog-web/Reading/LocalFile.rules", () => ({
  readLocalFile: (asked: Asked) => MutableRef.get(device.pipe(MutableRef.get, O.getOrThrow).reader)(asked)
}))

const draftOf = (id: string) =>
  S.decodeEffect(Draft)({
    source: { id, ...piecesOf(SecureRandom.uuidV4Unsafe()) },
    reviewing: true,
    revision: 0,
    pending: [],
    redo: []
  }).pipe(Effect.orDie)

const refused = (status: number) => Response.json({}, { status })

/** The answers without a claim, each with the status the server gives it. */
const refusals = { NoAnswer: 503, Unavailable: 503, SessionExpired: 401, AnotherMember: 409 } as const
const isRefusal = (answer: SiteAnswer): answer is Extract<SiteAnswer, { readonly kind: keyof typeof refusals }> =>
  answer.kind in refusals

/** The server's side: a signed answer about the membership that was asked for, or that signs in to prepare. */
const answering = (input: {
  /** The account and the membership of whoever is signed in. */
  readonly own: { readonly account: string; readonly scope: string }
  readonly keys: CryptoKeyPair
  readonly publicKey: Uint8Array
  readonly site: Device["site"]
}) => {
  const { keys, own, publicKey, site } = input
  const signed = Effect.fnUntraced(function* (claim: OfflineClaim): Effect.fn.Return<OfflineAnswer> {
    const payload = yield* OfflineClaim.encodeJson(claim).pipe(Effect.orDie)
    const bytes = new TextEncoder().encode(payload)
    const signature = yield* Effect.promise(() => crypto.subtle.sign("Ed25519", keys.privateKey, bytes))
    return OfflineAnswer.make({ payload, publicKey, signature: new Uint8Array(signature) })
  })
  const granted = Effect.fnUntraced(function* (input: {
    readonly account: string
    readonly scope: string
    readonly role: Role
    readonly feed: boolean
    readonly noNewFiles?: boolean
  }): Effect.fn.Return<OfflineAnswer> {
    const checkedAt = yield* DateTime.now
    const sessionEnds = DateTime.addDuration(checkedAt, "7 days")
    const deadline = cutoff({ sessionEnds, checkedAt })
    return yield* signed(
      OfflineClaim.cases.Granted.make({ ...input, origin, version: 1, checkedAt, sessionEnds, deadline })
    )
  })
  const respond = Effect.fnUntraced(function* (body: string): Effect.fn.Return<Response> {
    const asked = yield* S.decodeEffect(S.fromJsonString(OfflineRequest))(body).pipe(Effect.orDie)
    const { account, scope } = OfflineRequest.guards.Recheck(asked) ? asked : own
    const answer = MutableRef.get(site)
    if (isRefusal(answer)) return refused(refusals[answer.kind])
    const checkedAt = yield* DateTime.now
    const proof =
      answer.kind === "Removed"
        ? yield* signed(OfflineClaim.cases.Removed.make({ account, scope, origin, version: 1, checkedAt }))
        : answer.kind === "AnotherAccount"
          ? yield* granted({ account: scope, scope, role: "editor", feed: false })
          : yield* granted({ account, scope, role: answer.role, feed: false, noNewFiles: answer.noNewFiles === true })
    const wire = yield* S.encodeEffect(OfflineAnswer)(proof).pipe(Effect.orDie)
    return Response.json(wire)
  })
  return { granted, respond }
}

const importGone = ImportNotFound.encodeEffect(
  ImportNotFound.make({
    detail: ReviewFailure.cases.MissingImport.make({}),
    organizationId: OrganizationId.make("org_prairie")
  })
).pipe(
  Effect.orDie,
  Effect.map((wire) => Response.json(wire, { status: 404 }))
)

/** The server's answer about the shared import: a 404 that says nothing of it where the test gives none. */
const importAnswer = O.match({
  onNone: () => Effect.succeed(refused(404)),
  onSome: (view: ImportView) =>
    ImportView.encodeEffect(view).pipe(
      Effect.orDie,
      Effect.map((wire) => Response.json(wire))
    )
})

type Listener = (event: Pick<MessageEvent<unknown>, "data" | "ports">) => void

/** Why a copy may not go, by the worker's own rule. */
const staysBecause = O.match({
  onNone: () => O.some<KeptBecause>("NotShared"),
  onSome: (record: SharedDraft): O.Option<KeptBecause> =>
    SharingState.isAnyOf(["Private", "Uploading"])(record.sharing.state)
      ? O.some("NotShared")
      : O.filterMap(confirmBlock(record), ({ uncertain }) =>
          uncertain > 0 ? Result.succeed<KeptBecause>("Uncertain") : Result.failVoid
        )
})

/** Does what a command asks of the kept draft, and answers why it changed nothing. */
const carryOut = (input: {
  readonly command: Request["command"]
  readonly draft: Device["draft"]
  readonly shared: Device["shared"]
}): O.Option<KeptBecause> => {
  const { command, draft, shared } = input
  if (Command.guards.Stage(command)) {
    const { source } = command
    MutableRef.set(draft, O.some(Draft.make({ source, reviewing: false, revision: 0, pending: [], redo: [] })))
  }
  if (SharingCommand.guards.Resume(command))
    MutableRef.update(
      shared,
      O.map((now) => Struct.assign(now, { sharing: Struct.assign(now.sharing, { paused: false }) }))
    )
  if (!SharingCommand.guards.LetGo(command)) return O.none()
  const isNewer = draft.pipe(
    MutableRef.get,
    O.exists(({ revision }) => revision !== command.revision)
  )
  const stays = isNewer ? O.some<KeptBecause>("Changed") : shared.pipe(MutableRef.get, staysBecause)
  O.match(stays, {
    onNone: () => {
      MutableRef.set(draft, O.none())
      MutableRef.set(shared, O.none())
    },
    onSome: () => undefined
  })
  return stays
}

/** Asks the page whether the worker may go on, as the real one does. A page that does not allow it says no. */
const allowed = (input: {
  readonly post: Listener
  readonly check: "CheckRead" | "CheckWrite"
}): Effect.Effect<boolean> =>
  Effect.callback((resume) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (event: MessageEvent<unknown>) => {
      port1.close()
      resume(Effect.succeed(event.data === true))
    }
    input.post({ data: input.check, ports: [port2] })
  })

/** Serves one enrollment over the real channel, from the one draft and the one sharing record of the device. */
const serving = (input: {
  readonly start: Extract<Start, { readonly _tag: "Serve" }>
  readonly draft: Device["draft"]
  readonly shared: Device["shared"]
  readonly kept: Device["kept"]
  readonly access: Device["access"]
  readonly refuses: Device["refuses"]
  readonly workers: Device["workers"]
  readonly hear: (command: Request["command"]) => void
  readonly post: (message: Parameters<Listener>[0]) => void
  readonly reply: (input: { readonly act: () => void; readonly send: () => void }) => void
}) => {
  const { access, draft, hear, kept, post, refuses, reply, shared, start, workers } = input
  const { enrollment } = start
  const owner = SecureRandom.uuidV4Unsafe()
  const running = MutableRef.make(true)
  const name = Enrollment.channel(enrollment)
  const channel = new BroadcastChannel(name)
  // The real workers of one channel wait for one lock, so the first that still runs serves every tab.
  const serves = () =>
    O.exists(
      A.findFirst(workers, (other) => other.channel === name && other.running()),
      (first) => first === worker
    )
  const say = (reply: Reply) => channel.postMessage(Effect.runSync(Reply.encodeEffect(reply)))
  const greeted = access.pipe(MutableRef.get, MutableRef.make)
  const hello = () => {
    MutableRef.set(greeted, MutableRef.get(access))
    return Reply.cases.Owner.make({ enrollment, owner, applied: 0, access: MutableRef.get(access) })
  }
  // The real worker tells every tab of a change of its access before the reply that brought it.
  const tellAccess = () => {
    if (MutableRef.get(greeted) !== MutableRef.get(access)) say(hello())
  }
  const answer = (request: Request) => {
    const { command, id, tab } = request
    const told = MutableRef.get(refuses)(command)
    const refusal = MutableRef.make(told)
    O.match(told, { onNone: () => hear(command), onSome: () => undefined })
    // The database holds one draft, and refuses the rows of any file as long as it does, also those of the same one.
    const taken = () =>
      O.liftPredicate<RefusedBecause>(
        "Refused",
        () => Command.guards.Stage(command) && draft.pipe(MutableRef.get, O.isSome)
      )
    const act = () => {
      if (!MutableRef.get(running)) return
      const because = O.orElse(told, taken)
      MutableRef.set(refusal, because)
      const carried = O.match(because, {
        onNone: () => carryOut({ command, draft, shared }),
        onSome: () => O.none()
      })
      MutableRef.update(kept, (before) => O.orElse(carried, () => before))
    }
    const send = () => {
      const sharing = MutableRef.get(shared)
      if (!MutableRef.get(running)) return
      const saved = () =>
        Reply.cases.Saved.make({
          enrollment,
          owner,
          id,
          tab,
          draft: MutableRef.get(draft),
          sharing,
          kept: MutableRef.get(kept)
        })
      tellAccess()
      say(
        refusal.pipe(
          MutableRef.get,
          O.match({
            onNone: saved,
            onSome: (why): Reply => Reply.cases.Failed.make({ enrollment, owner, id, tab, because: why })
          })
        )
      )
    }
    reply({ act, send })
  }
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (!serves()) return
    if (event.data === "Discover") return say(hello())
    O.map(Request.decodeUnknownOption(event.data), (request) => {
      if (request.owner === owner) answer(request)
    })
  }
  const worker: Sender = {
    channel: name,
    sharesAs: start.sharesAs,
    running: () => MutableRef.get(running),
    mayWrite: Effect.suspend(() =>
      MutableRef.get(running) ? allowed({ post, check: "CheckWrite" }) : Effect.succeed(false)
    ),
    announce: () => say(hello()),
    fail: () => post({ data: "Unavailable", ports: [] }),
    tell: (sharing) => {
      MutableRef.set(shared, O.some(sharing))
      const id = SecureRandom.uuidV4Unsafe()
      say(Reply.cases.Delivered.make({ enrollment, owner, tab: owner, id, sharing }))
    }
  }
  const stop = () => {
    MutableRef.set(running, false)
    channel.close()
  }
  return { worker, stop }
}

/** The browser's row for an editor with this draft, or with no file yet, and the server that signed it. */
export const preparedRow = Effect.fnUntraced(function* (input: {
  readonly draftId: string
  readonly empty?: boolean
  readonly feed?: boolean
}): Effect.fn.Return<{
  readonly row: Prepared
  readonly site: Device["site"]
  readonly respond: ReturnType<typeof answering>["respond"]
}> {
  const keys = yield* Effect.promise(() => crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]))
  assertTrue("publicKey" in keys)
  const raw = yield* Effect.promise(() => crypto.subtle.exportKey("raw", keys.publicKey))
  assertTrue(raw instanceof ArrayBuffer)
  const publicKey = new Uint8Array(raw)
  const site = MutableRef.make<SiteAnswer>({ kind: "Granted", role: "editor" })
  const account = Str.repeat("a", 64)
  const enrollment = Enrollment.make({ scope: Str.repeat("b", 64), grant: SecureRandom.uuidV4Unsafe() })
  const { granted, respond } = answering({ keys, publicKey, site, own: { account, scope: enrollment.scope } })
  const proof = yield* granted({
    account,
    scope: enrollment.scope,
    role: "editor",
    feed: input.feed === true
  })
  const observed = yield* DateTime.now
  const row = Prepared.make({
    enrollment,
    account,
    cleanupOwner: yield* cleanupOwner({ ...draftAccount, account }).pipe(Effect.orDie),
    member: draftOwner,
    proof,
    pin: publicKey,
    session: O.none(),
    observed,
    file: O.liftPredicate(input.draftId, () => input.empty !== true),
    sharingTold: input.empty !== true,
    revision: O.liftPredicate(0, () => input.empty !== true),
    pending: 0,
    locked: false,
    clearing: false
  })
  return { row, site, respond }
})

/** A press on the draft as it was prepared. */
export const typed = ({ draftId }: Pick<Device, "draftId">) =>
  operation(Command.cases.Continue.make({ id: draftId, revision: 0 }))

/**
 * Opens a browser whose draft was prepared and saved by an editor, before any tab is open. An empty one is prepared too,
 * and no file was chosen in it. Its server offers the inventory only where `feed` says so.
 */
export const openDevice = Effect.fnUntraced(function* (input?: {
  readonly empty?: boolean
  readonly feed?: boolean
}): Effect.fn.Return<Device> {
  const empty = input?.empty === true
  const draftId = SecureRandom.uuidV4Unsafe()
  const prepared = yield* draftOf(draftId)
  const draft = MutableRef.make(O.liftPredicate(prepared, () => !empty))
  const { respond, row, site } = yield* preparedRow({ draftId, empty, feed: input?.feed === true })
  const { enrollment } = row
  const index = OfflineIndex.make({ active: O.some(enrollment.grant), entries: [row] })
  const written = yield* OfflineIndex.Text.encodeEffect(index).pipe(Effect.orDie)
  const storage = StorageTwin.storageOf({ [indexKey]: written })
  const asked: Array<Device["asked"][number]> = []
  const workers: Array<Sender> = []
  const commands: Array<Request["command"]> = []
  const hear = (command: Request["command"]) => {
    commands.push(command)
  }
  const deleted: Array<string> = []
  const shared = MutableRef.make(O.none<SharedDraft>())
  const kept = MutableRef.make(O.none<KeptBecause>())
  const services = yield* Effect.context()
  const fork = Effect.runForkWith(services)
  const answers = turnstile()
  const proofs = turnstile()
  const replies = turnstile()
  const requests = turnstile()
  const imports = turnstile()
  const frames = turnstile()
  // One worker takes what has reached it from one queue: nothing else is begun before the answer is sent.
  const replying = () => {
    const queue = Semaphore.makeUnsafe(1)
    return ({ act, send }: { readonly act: () => void; readonly send: () => void }) => {
      const served = Effect.sync(act).pipe(Effect.andThen(replies.pass), Effect.map(send))
      fork(requests.pass.pipe(Effect.andThen(queue.withPermits(1)(served))))
    }
  }
  const erased: Array<ProgressScope> = []
  const eraseFails = MutableRef.make(false)
  const files = MutableHashMap.empty<string, File>()
  if (!empty) MutableHashMap.set(files, progressKey(fileScope({ row, file: draftId })), sample)
  const keepsFiles = MutableRef.make(true)
  const reader = MutableRef.make(readAs([]))
  const refuses = MutableRef.make<(command: Request["command"]) => O.Option<RefusedBecause>>(() => O.none())
  const unopened = MutableRef.make(O.none<UnopenedBecause>())
  const unproved = MutableRef.make(O.none<UnopenedBecause>())
  const nonces = MutableRef.make<ReadonlyArray<string>>([enrollment.grant])
  const begun: Array<Start> = []
  const access = MutableRef.make<OwnerAccess>("Writing")
  const erase = (scope: ProgressScope) => {
    erased.push(scope)
    MutableHashMap.remove(files, progressKey(scope))
    return MutableRef.getAndSet(eraseFails, false) ? Effect.fail("the browser") : Effect.void
  }
  const imported = MutableRef.make(O.none<ImportView>())
  const importsRead = MutableRef.make(0)
  const removed = MutableRef.make(false)
  const draws = MutableRef.make(true)

  /** Proves the storage by the worker's own rule, and says why it does not. */
  const proves = (start: Exclude<Start, { readonly _tag: "Serve" }>): O.Option<UnopenedBecause> => {
    const { grant } = start.enrollment
    if (Start.guards.WriteProbe(start))
      return unproved.pipe(
        MutableRef.get,
        O.orElse(() => {
          MutableRef.set(nonces, [grant])
          return O.none()
        })
      )
    const saved = MutableRef.get(nonces)
    const isKnown = A.every(saved, (nonce) => Start.guards.LastSaveProbe(start) || nonce === grant)
    return O.liftPredicate<UnopenedBecause>("NotOpened", () => saved.length !== 1 || !isKnown)
  }

  class PrivateWorker {
    readonly #listener = MutableRef.make<Listener>(() => undefined)
    readonly #stop = MutableRef.make<() => void>(() => undefined)
    set onmessage(next: Listener) {
      MutableRef.set(this.#listener, next)
    }
    postMessage(message: unknown) {
      const start = O.getOrThrow(Start.decodeUnknownOption(structuredClone(message)))
      const post = (message: Parameters<Listener>[0]) => queueMicrotask(() => MutableRef.get(this.#listener)(message))
      const refuse = (because: UnopenedBecause) => {
        post({ data: Unopened.make({ because }), ports: [] })
        post({ data: "Unavailable", ports: [] })
      }
      if (!Start.guards.Serve(start)) {
        begun.push(start)
        const asked = proofs.pass.pipe(Effect.andThen(allowed({ post, check: "CheckRead" })))
        const verified = () => post({ data: "Verified", ports: [] })
        const answer = (ok: boolean) =>
          O.match(ok ? proves(start) : O.some<UnopenedBecause>("NotOpened"), { onNone: verified, onSome: refuse })
        fork(asked.pipe(Effect.map(answer)))
        return
      }
      unopened.pipe(MutableRef.get, O.match({ onNone: () => this.#serve({ start, post }), onSome: refuse }))
    }
    #serve({ post, start }: { readonly post: Listener; readonly start: Parameters<typeof serving>[0]["start"] }) {
      const { stop, worker } = serving({
        start,
        draft,
        shared,
        kept,
        access,
        refuses,
        workers,
        hear,
        post,
        reply: replying()
      })
      workers.push(worker)
      MutableRef.set(this.#stop, stop)
    }
    terminate() {
      MutableRef.get(this.#stop)()
    }
  }
  const serve = HttpServerRequest.HttpServerRequest.pipe(
    Effect.flatMap((request) => request.text),
    Effect.flatMap(respond),
    Effect.tap(answers.pass),
    Effect.map(HttpServerResponse.fromWeb),
    HttpEffect.toWebHandler
  )
  const serveImport = Effect.suspend(() =>
    MutableRef.get(removed) ? importGone : imported.pipe(MutableRef.get, importAnswer)
  ).pipe(Effect.tap(imports.pass), Effect.map(HttpServerResponse.fromWeb), HttpEffect.toWebHandler)
  const unreachable = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("the network"))
  const answerFetch: typeof fetch = (to, init) => {
    const request = new globalThis.Request(to, init)
    asked.push({ member: request.headers.get("x-page-member"), path: new URL(request.url).pathname })
    if (Str.includes("/imports/")(request.url)) return serveImport(request)
    const reach = MutableRef.get(site).kind === "NoAnswer" ? unreachable : serve
    return reach(request)
  }
  const estimate = vi.fn<StorageManager["estimate"]>().mockResolvedValue({ quota: 2, usage: 1 })
  const hasRoom = (room: boolean) => {
    estimate.mockResolvedValue({ quota: 2, usage: room ? 1 : 2 })
    MutableRef.set(refuses, (command) =>
      O.liftPredicate<RefusedBecause>("Full", () => !room && !Command.guards.Read(command))
    )
  }
  const userAgentData = { brands: [{ brand: "Chromium" }] }
  const navigator = { onLine: true, locks: {}, storage: { estimate }, userAgentData }
  const document = { visibilityState: "visible" }
  vi.stubGlobal("Worker", PrivateWorker)
  vi.stubGlobal("navigator", navigator)
  vi.stubGlobal("indexedDB", {
    deleteDatabase: (name: string) => {
      const done = MutableRef.make<() => void>(() => undefined)
      queueMicrotask(() => {
        deleted.push(name)
        MutableRef.get(done)()
      })
      return {
        set onsuccess(next: () => void) {
          MutableRef.set(done, next)
        }
      }
    }
  })
  const location = { origin }
  const requestAnimationFrame = (drawn: () => void) => {
    if (MutableRef.get(draws)) queueMicrotask(() => fork(frames.pass.pipe(Effect.map(drawn))))
    return 0
  }
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      isSecureContext: true,
      navigator,
      document,
      location,
      requestAnimationFrame,
      localStorage: storage
    })
  )
  const opened: Device = {
    site,
    asked,
    holdAnswer: answers.hold,
    holdProof: proofs.hold,
    holdRequest: requests.hold,
    holdReply: replies.hold,
    holdImport: imports.hold,
    holdFrame: frames.hold,
    hasRoom,
    kept,
    unproved,
    nonces,
    proofs: begun,
    workers,
    commands,
    shared,
    deleted,
    draft,
    files,
    keepsFiles,
    reader,
    refuses,
    unopened,
    access,
    erased,
    erase,
    eraseFails,
    imported,
    importsRead,
    removed,
    draws,
    draftId,
    scope: enrollment.scope,
    row: () =>
      O.fromNullOr(storage.getItem(indexKey)).pipe(
        O.flatMap(OfflineIndex.Text.decodeOption),
        O.flatMap((now) => A.head(now.entries))
      ),
    index: () => storage.getItem(indexKey),
    amend: (change) => {
      const row = O.map(opened.row(), change)
      // An online visit gives the browser another grant than the one it was prepared with.
      const active = O.map(row, ({ enrollment: now }) => now.grant)
      const entries = O.toArray(row)
      return OfflineIndex.Text.encodeEffect(OfflineIndex.make({ active, entries })).pipe(
        Effect.orDie,
        Effect.map((text) => storage.setItem(indexKey, text))
      )
    }
  }
  MutableRef.set(device, O.some({ ...opened, fetch: answerFetch, storage }))
  return opened
})

const closings: Array<() => void> = []

/**
 * Closes every tab a test left open, so that an answer that comes late changes nothing in the next test's browser. Its
 * registry goes too, while the test's `window` still stands: a registry left behind lets its atoms go 400 ms later, and
 * their listeners are then taken off a `window` that is no longer there.
 */
export const closeTabs = (): void => A.forEach(closings.splice(0), (close) => close())

/** Opens a tab on the device, or reloads one: `online` as the browser says it is. */
export const openTab = Effect.fnUntraced(function* (input: { readonly online: boolean }): Effect.fn.Return<Tab> {
  vi.resetModules()
  const { fetch, importsRead, row, storage } = device.pipe(MutableRef.get, O.getOrThrow)
  const reading = yield* Effect.promise(() => import("../../../src/web/Offline/SharedImport.browser.ts"))
  const { readSharedImport } = reading
  vi.spyOn(reading, "readSharedImport").mockImplementation((which) =>
    readSharedImport(which).pipe(Effect.ensuring(Effect.sync(() => MutableRef.update(importsRead, Num.increment))))
  )
  const runtime = yield* Effect.promise(() => import("../../../src/web/Offline/Offline.runtime.ts"))
  vi.stubGlobal("fetch", fetch)
  const seen = MutableRef.make(true)
  class PageDocument extends EventTarget {
    get visibilityState() {
      return MutableRef.get(seen) ? "visible" : "hidden"
    }
  }
  const document = new PageDocument()
  const rounds: Array<() => void> = []
  const online = MutableRef.make(input.online)
  const navigator = {
    get onLine() {
      return MutableRef.get(online)
    }
  }
  const page = Object.assign(new EventTarget(), {
    document,
    navigator,
    setInterval: (act: () => void, every: number) => {
      if (every === comparisonPace) rounds.push(act)
      return 0
    }
  })
  closings.push(() => {
    page.dispatchEvent(new Event("pagehide"))
    runtime.localRegistry.dispose()
  })
  // Only this tab's start sees its own window. Everything after it shares the device's.
  const shared = window
  vi.stubGlobal("window", page)
  const own = window
  vi.stubGlobal("window", shared)
  runtime.startPage(own)
  const rests = runtime.View.$match({
    Opening: () => false,
    Locked: () => true,
    Workspace: ({ asks, busy, draft }) =>
      !busy && (O.isSome(draft) || O.isSome(asks) || O.exists(row(), ({ file }) => O.isNone(file)))
  })
  const opened = until(() => rests(runtime.localRegistry.get(runtime.view)))
  yield* opened
  const hearLate = (older: string | null) =>
    page.dispatchEvent(Object.assign(new Event("storage"), { key: indexKey, newValue: older }))
  return {
    runtime,
    opened,
    hearIndex: () => hearLate(storage.getItem(indexKey)),
    hearLate,
    close: () => page.dispatchEvent(new Event("pagehide")),
    look: () => page.dispatchEvent(new Event("focus")),
    disconnect: () => {
      MutableRef.set(online, false)
      page.dispatchEvent(new Event("offline"))
    },
    reconnect: () => {
      MutableRef.set(online, true)
      page.dispatchEvent(new Event("online"))
    },
    round: () => A.forEach(rounds, (act) => act()),
    isSeen: (now) => {
      MutableRef.set(seen, now)
    },
    comeBack: (input) => {
      MutableRef.set(online, input.online)
      page.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
    }
  }
})

/** How often a page of this browser asked the server for the shared import. */
export const readsOf = ({ asked }: Pick<Device, "asked">): number =>
  A.countBy(asked, ({ path }) => Str.includes("/imports/")(path))

/**
 * Waits until every read of the shared import the pages asked for has ended, more than `after` of them, and they have
 * written down what it says. The index has one writer at a time, so a page may wait for it as long as another takes.
 */
export const answered = Effect.fnUntraced(function* (input: {
  readonly after: number
  readonly device: Device
}): Effect.fn.Return<void> {
  const { after, device } = input
  yield* until(() => readsOf(device) > after && MutableRef.get(device.importsRead) === readsOf(device))
  yield* settle
  yield* until(() => MutableRef.get(indexClaims) === 0)
  yield* Effect.replicateEffect(settle, 20, { discard: true })
})

/** Does what makes a page ask for the shared import once more, and waits until it has read the answer. */
export const asks = Effect.fnUntraced(function* (input: {
  readonly act: () => void
  readonly device: Device
}): Effect.fn.Return<void> {
  const { act, device } = input
  const after = readsOf(device)
  act()
  yield* answered({ after, device })
})
