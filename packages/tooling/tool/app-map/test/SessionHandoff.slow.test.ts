/**
 * A local sign-in issues an HTTP-only cookie. Reopen Chrome and use the landing page to check the session before recording.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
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

import { withStatics } from "@beep/schema/SchemaUtils"

import { interceptBrowser } from "../src/BrowserGuard.task.ts"
import { Decision, pass, refuse } from "../src/Guard.rules.ts"
import { recordHar } from "../src/Har.task.ts"
import { makeRawFolder } from "../src/RawFolder.task.ts"
import type { RecordJournalError } from "../src/RecordJournal.service.ts"
import { Target } from "../src/Target.schema.ts"
import { withVerifiedSession } from "../src/VerifiedSession.task.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const SessionReceiptFromJson = S.fromJsonString(
  S.Struct({ checkedAt: S.String, signedIn: S.Boolean, landingSurface: S.String })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))
const ArchiveFromJson = S.fromJsonString(
  S.Struct({ log: S.Struct({ entries: S.Array(S.Struct({ request: S.Struct({ url: S.String }) })) }) })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))
const sessionCookie = "demo_session=local-session-marker"

layer(NodeServices.layer)("recording handoff", (it) => {
  for (const outcome of ["retained", "revoked"]) {
    it.effect(
      "checks the reopened landing page when the server session is " + outcome,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | string
        | ReadonlyArray<string>
        | HttpServerError.ServeError
        | PlatformError.PlatformError
        | S.SchemaError
        | RecordJournalError
        | { readonly receipt: string; readonly result: string },
        FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
      > {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const directory = yield* Effect.acquireRelease(
          makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
          (dir) => fs.remove(dir, { recursive: true }).pipe(Effect.orDie)
        )
        let revoked = false
        const origin = yield* originFor(
          HttpServerRequest.HttpServerRequest.pipe(
            Effect.map((request) => {
              if (request.url === "/signin")
                return HttpServerResponse.text("Sign-in complete", {
                  headers: R.singleton("set-cookie", sessionCookie + "; Path=/; Max-Age=600; SameSite=Strict; HttpOnly")
                })
              if (request.url === "/catalog") return HttpServerResponse.text("Catalog recording")
              const signedIn = !revoked && Str.includes(request.headers.cookie ?? "", sessionCookie)
              return HttpServerResponse.text(signedIn ? "Fixture home" : "Sign in again")
            })
          )
        )
        const host = new URL(origin).host
        const target = Target.make({
          id: "profile-check",
          hosts: [host],
          apiHost: host,
          graphqlPaths: [],
          denyPaths: [],
          rules: [],
          pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
          capture: { recordHosts: [host], denyRoutes: ["/signin"], denyDialogs: [], maskFields: [] },
          components: [],
          secrets: [],
          folders: {
            raw: paths.join(directory, "raw"),
            lock: paths.join(directory, "lock"),
            map: paths.join(directory, "map")
          }
        })
        const phases: Array<string> = []
        let firstClosed = false
        const landingCounts: Array<number> = []
        const services = yield* Effect.context<never>()
        const outcomeResult = yield* Effect.result(
          withVerifiedSession({
            target,
            targetDirectory: directory,
            headless: true,
            installGuard: ({ context, pace }) =>
              Effect.promise(() => {
                phases.push("guard")
                return context.route("**/*", (route) => {
                  const req = route.request()
                  const url = new URL(req.url())
                  const decision = pace.request(req.url(), (count) => {
                    if (req.method() !== "GET" || url.host !== host) return refuse("Outside loopback fixture")
                    if (url.pathname === "/landing") landingCounts.push(count)
                    return pass
                  })
                  return Effect.runPromiseWith(services)(
                    decision.pipe(
                      Effect.flatMap((result) =>
                        Decision.guards.Pass(result)
                          ? Effect.promise(() => route.continue())
                          : Effect.promise(() => route.abort("blockedbyclient"))
                      )
                    )
                  )
                })
              }).pipe(
                // The owned browser is sealed at launch: it goes online only once the guard holds it with a judge. The
                // judge passes the fixture's own host; the route above keeps the test's policy and its counts.
                Effect.andThen(
                  interceptBrowser({
                    owner: context,
                    judge: (request) =>
                      Effect.succeed(new URL(request.url).host === host ? pass : refuse("Outside loopback fixture")),
                    onRefusal: () => undefined
                  })
                )
              ),
            signIn: Effect.fnUntraced(function* ({ context }): Effect.fn.Return<void> {
              phases.push("sign in")
              context.on("close", () => {
                firstClosed = true
              })
              const page = yield* Effect.promise(() => context.newPage())
              yield* Effect.promise(() => page.goto(origin + "/signin"))
              yield* Effect.promise(() => page.goto(origin + "/landing"))
              yield* Effect.promise(() => page.getByText("Fixture home", { exact: true }).waitFor())
            }),
            inspect: Effect.fnUntraced(function* ({ context }): Effect.fn.Return<{
              readonly signedIn: boolean
              readonly landingSurface: string
            }> {
              expect(firstClosed).toBe(true)
              phases.push("check")
              revoked = outcome === "revoked"
              const page = yield* Effect.promise(() => context.newPage())
              yield* Effect.promise(() => page.goto(origin + "/landing"))
              const signedIn = yield* Effect.promise(() => page.getByText("Fixture home", { exact: true }).isVisible())
              const landingSurface = signedIn ? "Fixture home" : "Sign in again"
              yield* Effect.promise(() => page.getByText(landingSurface, { exact: true }).waitFor())
              return { signedIn, landingSurface }
            }),
            record: Effect.fnUntraced(function* ({
              context,
              directory: runDirectory
            }): Effect.fn.Return<string, string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
              phases.push("record")
              const first = yield* fs.readDirectory(runDirectory)
              expect(first).toContain("session-check.json")
              const page = yield* Effect.promise(() => context.newPage())
              const manifest = yield* recordHar({
                context,
                target: Target.make(Struct.assign(target, { folders: { ...target.folders, raw: runDirectory } })),
                targetDirectory: directory,
                during: Effect.promise(() => page.goto(origin + "/catalog")).pipe(Effect.asVoid)
              })
              const [file] = manifest.files
              assertTrue(file !== undefined)
              return file.path
            })
          })
        )
        // A session that stopped before the landing page says where, in the phases it reached and its failure.
        const stoppedAt =
          "phases " +
          A.join(phases, ", ") +
          "; " +
          Result.match(outcomeResult, { onFailure: Formatter.format, onSuccess: () => "the session completed" })
        expect(landingCounts, stoppedAt).toHaveLength(2)
        expect(landingCounts[1]).toBeGreaterThan(landingCounts[0] ?? 0)
        const runs = yield* fs.readDirectory(target.folders.raw)
        expect(runs).toHaveLength(1)
        const [run] = runs
        assertTrue(run !== undefined)
        const runFolder = paths.join(target.folders.raw, run)
        const contents = yield* fs.readFileString(paths.join(runFolder, "session-check.json"))
        const receipt = yield* SessionReceiptFromJson.decodeEffect(contents, { onExcessProperty: "error" })
        expect(receipt.checkedAt).toMatch(/^\d{4}-\d\d-\d\dT/)
        expect(receipt.signedIn).toBe(outcome === "retained")
        expect(receipt.landingSurface).toBe(outcome === "retained" ? "Fixture home" : "Sign in again")
        if (outcome === "retained") {
          expect(phases).toEqual(["guard", "sign in", "guard", "check", "record"])
          const { result } = yield* Effect.fromResult(outcomeResult)
          const har = yield* fs.readFileString(result)
          const saved = yield* ArchiveFromJson.decodeEffect(har)
          const urls = A.map(saved.log.entries, (item) => item.request.url)
          expect(urls).toContain(origin + "/catalog")
          expect(urls).not.toContain(origin + "/landing")
          expect(urls).not.toContain(origin + "/signin")
        } else {
          expect(phases).toEqual(["guard", "sign in", "guard", "check"])
          const failure = yield* outcomeResult.pipe(Effect.fromResult, Effect.flip)
          expect(failure).toContain("reopened browser is signed out")
          const entries = yield* fs.readDirectory(runFolder)
          expect(A.filter(entries, (name) => Str.startsWith(name, "run-"))).toEqual([])
        }
      }, Effect.scoped),
      { timeout: 20000 }
    )
  }
})
