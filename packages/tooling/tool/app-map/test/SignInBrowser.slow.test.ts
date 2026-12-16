/**
 * Trial 7, the attack on the sign-in browser: `map capture` as the command runs it, against a loopback app whose
 * login page stages an upload and confirms it, reads a member, signs in without leaving the page, and keeps sending
 * after the landing check. The sign-in browser releases reads and the sign-in post, holds every listed write, and from
 * the landing check on sends nothing at all; a read it leaves unsettled as it closes does not stop the capture. A
 * command on the member route, sent with only the read rule's listed fields, is refused by the rule's tag list.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import { captureSession } from "../src/CaptureSession.task.ts"
import { installCaptureSocket } from "../src/CaptureSocket.task.ts"
import { makeRawFolder } from "../src/RawFolder.task.ts"
import { installSocketGuard } from "../src/ReadGuard.task.ts"
import type { RecordJournalError } from "../src/RecordJournal.service.ts"
import { Target } from "../src/Target.schema.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const sessionCookie = "fixture_session=signed-in"
const signedInText = "Signed in as fixture"

// The login page's script: a member read, an upload and its confirm, a read the server answers after the landing
// check, the sign-in post, then the landing text with no navigation, and the same writes and a read again at once.
const loginScript = `
const post = (path, body) =>
  fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then((reply) => reply.status, () => "blocked")
const upload = {
  key: "trial07-signin", chunkCount: 1, rowCount: 1,
  head: { fileName: "a.csv", kind: "Csv", sheet: null, headerRowNumber: 1, notes: [],
    columns: [{ index: 0, letter: "A", label: "sku" }] }
}
const confirm = { commandId: "c-1", seen: 0, shown: "digest", revision: 0, madeOn: {}, set: {}, clear: [] }
const read = (id, tag = "ImportReview") => ({ _tag: "Request", id, tag, headers: [], payload: { input: { importId: "imp-1" } } })
;(async () => {
  await post("/api/model/catalog/member/", read("before"))
  // A command of the member Api whose every field is one the read rule lists: only the rule's tag list refuses it.
  await post("/api/model/catalog/member/", read("command", "ReopenImport"))
  await post("/api/v1/imports/uploads", upload)
  await post("/api/v1/imports/imp-1/commit", confirm)
  post("/api/model/catalog/member/", read("slow"))
  await post("/api/auth/sign-in/email", { email: "dana@fixture.test", password: "fixture" })
  // Once the landing check passes, the browser goes offline: everything the page sends then must stay in it.
  window.addEventListener("offline", () => {
    post("/api/v1/imports/uploads", upload)
    post("/api/v1/imports/imp-1/commit", confirm)
    post("/api/model/catalog/member/", read("offline"))
  })
  document.body.insertAdjacentHTML("beforeend", "<p>${signedInText}</p>")
})()
`

const decodeMemberRead = S.decodeUnknownOption(S.fromJsonString(S.Struct({ id: S.String })))

interface Arrival {
  readonly method: string
  readonly path: string
  readonly body: string
}

const html = (body: string) =>
  HttpServerResponse.text("<!doctype html><html><body>" + body + "</body></html>", {
    headers: R.singleton("content-type", "text/html")
  })

layer(NodeServices.layer, { excludeTestServices: true })("the sign-in browser", (it) => {
  it.effect(
    "releases reads and the sign-in post, holds the upload and the confirm, and sends nothing after the landing check",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | HttpServerError.ServeError | PlatformError.PlatformError | RecordJournalError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const directory = yield* Effect.acquireRelease(
        makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
        (dir) => fs.remove(dir, { recursive: true }).pipe(Effect.orDie)
      )
      const arrivals: Array<Arrival> = []
      // The two posts the fixture answers: the sign-in, which sets the session cookie, and the page's read.
      const answerPost = (input: { readonly path: string; readonly body: string }) => {
        if (input.path === "/api/auth/sign-in/email")
          return O.some(
            HttpServerResponse.text("{}", {
              headers: {
                "content-type": "application/json",
                "set-cookie": sessionCookie + "; Path=/; Max-Age=600; SameSite=Strict; HttpOnly"
              }
            }).pipe(Effect.succeed)
          )
        if (input.path !== "/api/model/catalog/member/") return O.none()
        // The read the page sends just before it signs in is answered after the sign-in browser has closed.
        const slow = Str.includes('"slow"')(input.body)
        return O.some(
          Effect.sleep("3 seconds").pipe(
            Effect.when(Effect.succeed(slow)),
            Effect.as(HttpServerResponse.text("{}", { headers: R.singleton("content-type", "application/json") }))
          )
        )
      }
      // The one page: signed in with the session cookie, the sign-in form without it.
      const homePage = (cookie: string | undefined) =>
        Str.includes(sessionCookie)(cookie ?? "")
          ? html("<p>" + signedInText + "</p>")
          : html("<p>Sign in</p><script>" + loginScript + "</script>")
      const origin = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          const path = request.url
          const body = yield* request.text.pipe(Effect.orElseSucceed(() => ""))
          arrivals.push({ method: request.method, path, body })
          const posted = request.method === "POST" ? answerPost({ path, body }) : O.none()
          if (O.isSome(posted)) return yield* posted.value
          if (request.method !== "GET" || path !== "/") return HttpServerResponse.empty({ status: 404 })
          return homePage(request.headers.cookie)
        })
      )
      const host = new URL(origin).host
      const preview = yield* fs.readFileString(
        paths.join(import.meta.dirname, "..", "targets", "inventory-preview.json")
      )
      const ownApp = yield* S.decodeEffect(S.fromJsonString(Target))(preview).pipe(
        Effect.mapError(() => "The preview target did not decode")
      )
      // The own app's rules as the preview target lists them, on this fixture's host.
      const target = Target.make(
        Struct.assign(ownApp, {
          hosts: A.make(host),
          apiHost: host,
          pace: { requestsPerMinute: 600, actionIntervalMs: 50 },
          capture: {
            recordHosts: [host],
            denyRoutes: [],
            denyDialogs: [],
            maskFields: [],
            session: {
              startUrl: origin + "/",
              landingUrl: origin + "/",
              signedInSelector: "text=" + signedInText,
              landingSurface: "The fixture's landing text"
            }
          },
          folders: {
            raw: paths.join(directory, "raw"),
            lock: paths.join(directory, "lock"),
            map: paths.join(directory, "map")
          }
        })
      )
      const captured = yield* Effect.result(
        captureSession({
          target,
          targetDirectory: directory,
          headless: true,
          // As `map capture` installs it.
          install: (input) =>
            installSocketGuard({
              context: input.context,
              onRefusal: (refused) =>
                input.onRefusal({ key: "socket-upgrade", reason: refused.reason, url: refused.url })
            }).pipe(Effect.andThen(installCaptureSocket(input)), Effect.andThen(installCaptureHttp(input))),
          finish: () => Effect.void
        })
      )
      // Let the read held past the landing check reach the server and be answered.
      yield* Effect.sleep("3500 millis")
      // A read the sign-in browser left unsettled as it closed did not stop the capture.
      expect(Result.isSuccess(captured) ? "captured" : "failed: " + String(captured.failure)).toBe("captured")
      const posts = A.filter(arrivals, (arrival) => arrival.method === "POST")
      // The upload and the confirm were held, before and after the landing check: the server saw neither.
      expect(A.filter(posts, (arrival) => Str.startsWith("/api/v1/imports")(arrival.path))).toEqual([])
      // The sign-in post went once, while the person signed in.
      expect(A.filter(posts, (arrival) => arrival.path === "/api/auth/sign-in/email")).toHaveLength(1)
      // The member reads before the landing check passed; not the command, and not the read the page sent once its
      // browser went offline.
      const memberReads = A.filter(posts, (arrival) => arrival.path === "/api/model/catalog/member/")
      const reads = A.flatMap(memberReads, (arrival) =>
        decodeMemberRead(arrival.body).pipe(
          O.map((read) => read.id),
          O.toArray
        )
      )
      expect(A.sort(reads, Str.Order)).toEqual(["before", "slow"])
    }, Effect.scoped),
    { timeout: 90_000 }
  )
})
