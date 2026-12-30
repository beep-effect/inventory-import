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
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Hex from "effect/encoding/Hex"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { vi } from "vitest"

import { OfflineAnswer, OfflineClaim, OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import type { KeptBecause } from "@inventory/catalog-local/Draft"
import { Draft, Enrollment, Reply, Request, SharingCommand, Start } from "@inventory/catalog-local/Draft"
import type { LockAsked } from "@inventory/client/Locks.browser"
import { MemberKey } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { cleanupOwner } from "../../../src/web/Offline/Cleanup.browser.ts"
import { indexKey } from "../../../src/web/Offline/Index.data.ts"
import { OfflineIndex, cutoff } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { until } from "./root.ts"

const origin = "http://127.0.0.1:3124"

/** Whose draft the browser holds. */
export const draftOwner = MemberKey.make("mem_dana/org_prairie")

/** Who signs out of the browser. */
export const draftAccount = { email: AccountEmail.decodeOption("dana@example.com") }

/** What the server says when the page asks for access again. */
export type SiteAnswer =
  | { readonly kind: "Granted"; readonly role: Role; readonly sharing: boolean }
  | { readonly kind: "Removed" }
  /** The header names a member the session is not. */
  | { readonly kind: "AnotherMember" }
  /** A true signature under a claim for somebody else. */
  | { readonly kind: "AnotherAccount" }
  | { readonly kind: "SessionExpired" }
  | { readonly kind: "NoAnswer" }

interface Sender {
  readonly channel: string
  readonly sharesAs: O.Option<string>
  readonly running: () => boolean
  /** What the real sender asks before each request and each save. No answer comes from a page that let it go. */
  readonly mayWrite: Effect.Effect<boolean>
  /** Tells every tab how far the shared draft is, as the real sender does after a save. */
  readonly tell: (sharing: SharedDraft) => void
}

/** One thing the browser waits for: when it has come so far, and what lets it go on. */
interface Gate {
  readonly reached: Effect.Effect<void>
  readonly release: Effect.Effect<unknown>
}

/** Lets everything through until it holds the next one to come. */
const turnstile = () => {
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

interface Device {
  readonly site: MutableRef.MutableRef<SiteAnswer>
  readonly asked: ReadonlyArray<{ readonly member: string | null; readonly path: string }>
  /** Holds the server's next answer once it is given. */
  readonly holdAnswer: () => Gate
  /** Holds the next check of the browser's storage. */
  readonly holdProof: () => Gate
  /** Holds the worker's next answer to a request, once it has done what was asked. */
  readonly holdReply: () => Gate
  /** Says whether the browser has room left to save anything. */
  readonly hasRoom: (room: boolean) => void
  /** Why the worker says that a press changed nothing. */
  readonly kept: MutableRef.MutableRef<O.Option<KeptBecause>>
  readonly workers: ReadonlyArray<Sender>
  readonly commands: ReadonlyArray<Request["command"]>
  /** The worker's own record of the shared draft. */
  readonly shared: MutableRef.MutableRef<O.Option<SharedDraft>>
  readonly deleted: ReadonlyArray<string>
  readonly draftId: string
  readonly scope: string
  /** The one prepared row, or none once it was cleared. */
  readonly row: () => O.Option<Prepared>
}

/** One tab: the page's modules, loaded afresh. */
interface Tab {
  readonly runtime: typeof import("../../../src/web/Offline/Offline.runtime.ts")
  /** Waits until the last press or check has come to its end. */
  readonly opened: Effect.Effect<void>
  /** The browser tells this tab that another one wrote the index. */
  readonly hearIndex: () => void
  /** The person closes the tab, or leaves the page to load it again. */
  readonly close: () => void
  /** The browser says that the connection is gone. */
  readonly disconnect: () => void
  /** The person goes back to the closed page, which the browser had kept as it was. */
  readonly comeBack: (input: { readonly online: boolean }) => void
}

const device = MutableRef.make<
  O.Option<Device & { readonly fetch: typeof fetch; readonly storage: Pick<Storage, "getItem"> }>
>(O.none())
const locks = MutableRef.make(MutableHashMap.empty<string, Semaphore.Semaphore>())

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
    return Effect.acquireRelease(Effect.as(lock.take(1), true), () => lock.release(1))
  })
vi.mock("@inventory/client/Locks.browser", () => ({ holdLock: (asked: LockAsked) => hold(asked) }))

const sample = new File(["sku\nSHH-9574\n"], "items_clean.csv")
vi.mock("@inventory/review/SavedProgress/SavedFile.browser", () => ({
  loadFile: () => Effect.succeedSome(sample),
  saveFile: () => Effect.void,
  eraseSignedOutFile: () => Effect.void
}))

const draftOf = (id: string) =>
  S.decodeEffect(Draft)({
    source: {
      id,
      start: {
        key: SecureRandom.uuidV4Unsafe(),
        head: {
          fileName: sample.name,
          kind: "Csv",
          sheet: null,
          headerRowNumber: 1,
          columns: [{ index: 0, label: "sku", letter: "A" }],
          notes: []
        },
        rowCount: 1,
        chunkCount: 1
      },
      chunks: [{ seq: 0, rows: [{ rowNumber: 2, cells: [{ text: "SHH-9574" }] }] }]
    },
    reviewing: true,
    revision: 0,
    pending: [],
    redo: []
  }).pipe(Effect.orDie)

const refused = (status: number) => Response.json({}, { status })

/** The server's side of a recheck: a signed answer about the membership that was asked for. */
const answering = (input: {
  readonly keys: CryptoKeyPair
  readonly publicKey: Uint8Array
  readonly site: Device["site"]
}) => {
  const { keys, publicKey, site } = input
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
    readonly sharing: boolean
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
    if (!OfflineRequest.guards.Recheck(asked)) return refused(400)
    const { account, scope } = asked
    const answer = MutableRef.get(site)
    if (answer.kind === "NoAnswer") return refused(503)
    if (answer.kind === "SessionExpired") return refused(401)
    if (answer.kind === "AnotherMember") return refused(409)
    const checkedAt = yield* DateTime.now
    const proof =
      answer.kind === "Removed"
        ? yield* signed(OfflineClaim.cases.Removed.make({ account, scope, origin, version: 1, checkedAt }))
        : answer.kind === "AnotherAccount"
          ? yield* granted({ account: scope, scope, role: "editor", sharing: true })
          : yield* granted({ account, scope, role: answer.role, sharing: answer.sharing })
    const wire = yield* S.encodeEffect(OfflineAnswer)(proof).pipe(Effect.orDie)
    return Response.json(wire)
  })
  return { granted, respond }
}

type Listener = (event: Pick<MessageEvent<unknown>, "data" | "ports">) => void

/** Serves one enrollment over the real channel, from the one draft and the one sharing record of the device. */
const serving = (input: {
  readonly start: Extract<Start, { readonly _tag: "Serve" }>
  readonly draft: Draft
  readonly shared: Device["shared"]
  readonly kept: Device["kept"]
  readonly workers: Device["workers"]
  readonly hear: (command: Request["command"]) => void
  readonly post: (message: Parameters<Listener>[0]) => void
  readonly reply: (send: () => void) => void
}) => {
  const { draft, hear, kept, post, reply, shared, start, workers } = input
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
  const hello = Reply.cases.Owner.make({ enrollment, owner, applied: 0 })
  const answer = (request: Request) => {
    const { command, id, tab } = request
    hear(command)
    if (SharingCommand.guards.Resume(command))
      MutableRef.update(
        shared,
        O.map((now) => Struct.assign(now, { sharing: Struct.assign(now.sharing, { paused: false }) }))
      )
    reply(() => {
      const sharing = MutableRef.get(shared)
      if (!MutableRef.get(running)) return
      say(
        Reply.cases.Saved.make({
          enrollment,
          owner,
          id,
          tab,
          draft: O.some(draft),
          sharing,
          kept: MutableRef.get(kept)
        })
      )
    })
  }
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (!serves()) return
    if (event.data === "Discover") return say(hello)
    O.map(Request.decodeUnknownOption(event.data), (request) => {
      if (request.owner === owner) answer(request)
    })
  }
  const worker: Sender = {
    channel: name,
    sharesAs: start.sharesAs,
    running: () => MutableRef.get(running),
    mayWrite: Effect.callback<boolean>((resume) => {
      if (!MutableRef.get(running)) return resume(Effect.succeed(false))
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = (event: MessageEvent<unknown>) => {
        port1.close()
        resume(Effect.succeed(event.data === true))
      }
      post({ data: "CheckWrite", ports: [port2] })
    }),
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

/** The browser's row for an editor with this draft, and the server that signed it. */
export const preparedRow = Effect.fnUntraced(function* (input: { readonly draftId: string }): Effect.fn.Return<{
  readonly row: Prepared
  readonly site: Device["site"]
  readonly respond: ReturnType<typeof answering>["respond"]
}> {
  const keys = yield* Effect.promise(() => crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]))
  assertTrue("publicKey" in keys)
  const raw = yield* Effect.promise(() => crypto.subtle.exportKey("raw", keys.publicKey))
  assertTrue(raw instanceof ArrayBuffer)
  const publicKey = new Uint8Array(raw)
  const site = MutableRef.make<SiteAnswer>({ kind: "Granted", role: "editor", sharing: true })
  const { granted, respond } = answering({ keys, publicKey, site })
  const account = Str.repeat("a", 64)
  const enrollment = Enrollment.make({ scope: Str.repeat("b", 64), grant: SecureRandom.uuidV4Unsafe() })
  const proof = yield* granted({ account, scope: enrollment.scope, role: "editor", sharing: true })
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
    file: O.some(input.draftId),
    revision: O.some(0),
    pending: 0,
    locked: false,
    clearing: false
  })
  return { row, site, respond }
})

/** Opens a browser whose draft was prepared and saved by an editor, before any tab is open. */
export const openDevice = Effect.fnUntraced(function* (): Effect.fn.Return<Device> {
  const draftId = SecureRandom.uuidV4Unsafe()
  const draft = yield* draftOf(draftId)
  const { respond, row, site } = yield* preparedRow({ draftId })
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
  const reply = (send: () => void) => {
    fork(replies.pass.pipe(Effect.map(send)))
  }
  const bytes = yield* Effect.promise(() => sample.arrayBuffer())
  const hash = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", bytes))
  const meta = { content: sample.size + "-" + Hex.encode(new Uint8Array(hash)) }

  class PrivateWorker {
    readonly #listener = MutableRef.make<Listener>(() => undefined)
    readonly #stop = MutableRef.make<() => void>(() => undefined)
    set onmessage(next: Listener) {
      MutableRef.set(this.#listener, next)
    }
    postMessage(message: unknown) {
      const start = O.getOrThrow(Start.decodeUnknownOption(structuredClone(message)))
      const post = (message: Parameters<Listener>[0]) => queueMicrotask(() => MutableRef.get(this.#listener)(message))
      if (!Start.guards.Serve(start)) {
        fork(proofs.pass.pipe(Effect.map(() => post({ data: "Verified", ports: [] }))))
        return
      }
      const { stop, worker } = serving({ start, draft, shared, kept, workers, hear, post, reply })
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
  const unreachable = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("the network"))
  const answerFetch: typeof fetch = (to, init) => {
    const request = new globalThis.Request(to, init)
    asked.push({ member: request.headers.get("x-page-member"), path: new URL(request.url).pathname })
    const reach = MutableRef.get(site).kind === "NoAnswer" ? unreachable : serve
    return reach(request)
  }
  const estimate = vi.fn<StorageManager["estimate"]>().mockResolvedValue({ quota: 2, usage: 1 })
  const hasRoom = (room: boolean) => {
    estimate.mockResolvedValue({ quota: 2, usage: room ? 1 : 2 })
  }
  const navigator = { onLine: true, locks: {}, storage: { estimate } }
  const document = { querySelectorAll: () => [meta], visibilityState: "visible" }
  vi.stubEnv("MODE", "offline-rehearsal")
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
  const location = { origin, hostname: "127.0.0.1" }
  vi.stubGlobal("window", Object.assign(new EventTarget(), { navigator, document, location, localStorage: storage }))
  const opened: Device = {
    site,
    asked,
    holdAnswer: answers.hold,
    holdProof: proofs.hold,
    holdReply: replies.hold,
    hasRoom,
    kept,
    workers,
    commands,
    shared,
    deleted,
    draftId,
    scope: enrollment.scope,
    row: () =>
      O.fromNullOr(storage.getItem(indexKey)).pipe(
        O.flatMap(OfflineIndex.Text.decodeOption),
        O.flatMap((now) => A.head(now.entries))
      )
  }
  MutableRef.set(device, O.some({ ...opened, fetch: answerFetch, storage }))
  return opened
})

/** Opens a tab on the device, or reloads one: `online` as the browser says it is. */
export const openTab = Effect.fnUntraced(function* (input: { readonly online: boolean }): Effect.fn.Return<Tab> {
  vi.resetModules()
  const runtime = yield* Effect.promise(() => import("../../../src/web/Offline/Offline.runtime.ts"))
  const { fetch, storage } = device.pipe(MutableRef.get, O.getOrThrow)
  vi.stubGlobal("fetch", fetch)
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" })
  const online = MutableRef.make(input.online)
  const navigator = {
    get onLine() {
      return MutableRef.get(online)
    }
  }
  const page = Object.assign(new EventTarget(), {
    document,
    navigator,
    setInterval: () => 0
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
    Workspace: ({ busy, draft }) => O.isSome(draft) && !busy
  })
  const opened = until(() => rests(runtime.localRegistry.get(runtime.view)))
  yield* opened
  return {
    runtime,
    opened,
    hearIndex: () =>
      page.dispatchEvent(Object.assign(new Event("storage"), { key: indexKey, newValue: storage.getItem(indexKey) })),
    close: () => page.dispatchEvent(new Event("pagehide")),
    disconnect: () => page.dispatchEvent(new Event("offline")),
    comeBack: (input) => {
      MutableRef.set(online, input.online)
      page.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
    }
  }
})
