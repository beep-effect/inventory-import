/**
 * Run a human sign-in, verify the reopened session, and capture the observed landing and subsequent actions.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type * as G from "graphql"
import type { BrowserContext, Page, Route } from "playwright-core"

import { CaptureFinalizerDefect } from "./Capture.errors.ts"
import type { Refusal } from "./CaptureRefusals.task.ts"
import { captureRefusals } from "./CaptureRefusals.task.ts"
import { readCaptureSchema } from "./CaptureSchema.task.ts"
import { DriverEndpointReceipt } from "./DriverEndpoint.schema.ts"
import { Decision } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import { harUrlFilter } from "./Har.rules.ts"
import { recordNetwork } from "./Har.task.ts"
import type { RecordJournalError, RecordJournalShape } from "./RecordJournal.service.ts"
import { guard } from "./RequestGuard.rules.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import type { AttachStreamTarget } from "./Streams.task.ts"
import type { CaptureManifest } from "./Target.schema.ts"
import { RecordList, Target } from "./Target.schema.ts"
import { withVerifiedSession } from "./VerifiedSession.task.ts"
import { routeRequests } from "./internal/routes.ts"

interface CapturePolicy {
  readonly context: BrowserContext
  readonly target: Target
  readonly pace: SessionPace
  readonly journal?: RecordJournalShape
  readonly schema?: G.GraphQLSchema
  readonly onRefusal: Refusal
  readonly stop: (reason: string) => void
  readonly mayWrite: () => boolean
  readonly signingIn: () => boolean
}

type Session = NonNullable<Target["capture"]["session"]>

/**
 * The recording page of a verified session, on its landing surface
 *
 * @category models
 */
export interface RecordedPage {
  readonly page: Page
  readonly pace: SessionPace
  /** The run's raw folder, outside every repository. */
  readonly directory: string
}

const tab = (context: BrowserContext) =>
  Effect.try({ try: () => context.pages(), catch: () => "Could not open the capture page" }).pipe(
    Effect.flatMap(
      A.match({
        onEmpty: () =>
          Effect.tryPromise({ try: () => context.newPage(), catch: () => "Could not open the capture page" }),
        onNonEmpty: (pages) => Effect.succeed(A.headNonEmpty(pages))
      })
    )
  )
const navigate = ({ page, url, pace }: { readonly page: Page; readonly url: string; readonly pace: SessionPace }) =>
  pace.action(
    Effect.tryPromise({
      try: () => page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 }),
      catch: () => "The guarded page could not be opened"
    })
  )

const landing = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly session: Session
  readonly timeout: number
}): Effect.fn.Return<boolean, string> {
  const { page, session, timeout } = input
  const unverified = "Could not verify the signed-in landing surface"
  const expected = yield* Effect.try({ try: () => new URL(session.landingUrl), catch: () => unverified })
  const matches = (url: URL) =>
    url.origin === expected.origin &&
    url.pathname === expected.pathname &&
    (Str.isEmpty(expected.search) || expected.search === url.search) &&
    (Str.isEmpty(expected.hash) || expected.hash === url.hash)
  yield* Effect.tryPromise({
    try: () => page.waitForURL(matches, { timeout, waitUntil: "domcontentloaded" }),
    catch: () => unverified
  })
  yield* Effect.tryPromise({
    try: () => page.locator(session.signedInSelector).waitFor({ state: "visible", timeout }),
    catch: () => unverified
  })
  return yield* Effect.try({ try: () => matches(new URL(page.url())), catch: () => unverified })
})

// Attach the page before its first recorded navigation and attach isolated frame stream sources before release.
const observePage = Effect.fn("Map.observeCapturePage")(function* <E, R>(input: {
  readonly context: BrowserContext
  readonly attach: AttachStreamTarget
  readonly stop: (reason: string) => void
  readonly visit: (page: Page) => Effect.Effect<void, E, R>
}): Effect.fn.Return<void, E | string, R> {
  const services = yield* Effect.context<never>()
  const fork = Effect.runForkWith(services)
  const observeRoute = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void, string> {
    const request = route.request()
    if (request.resourceType() === "eventsource") {
      const frame = request.frame()
      const page = frame.page()
      yield* input.attach(page)
      if (frame !== page.mainFrame() && new URL(frame.url()).origin !== new URL(page.url()).origin)
        yield* input.attach(frame)
    }
    yield* Effect.tryPromise({ try: () => route.fallback(), catch: () => "Could not release an observed request" })
  })
  const observed = (route: Route) =>
    observeRoute(route).pipe(
      Effect.catchCause(() =>
        Effect.sync(() => input.stop("A stream source could not be observed.")).pipe(
          Effect.andThen(
            Effect.tryPromise({
              try: () => route.abort("blockedbyclient"),
              catch: () => "Could not refuse an unobserved request"
            }).pipe(Effect.ignore({ log: "Debug", message: "An unobserved request was already settled when refused" }))
          )
        )
      )
    )
  const visitObserved = Effect.fnUntraced(function* (): Effect.fn.Return<void, E | string, R> {
    const page = yield* tab(input.context)
    yield* input.attach(page)
    const opened = (next: Page) => {
      fork(
        input
          .attach(next)
          .pipe(Effect.catchCause(() => Effect.sync(() => input.stop("A new page could not be observed."))))
      )
    }
    input.context.on("page", opened)
    yield* input.visit(page).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          input.context.off("page", opened)
        })
      )
    )
  })
  yield* Effect.acquireUseRelease(
    routeRequests({ context: input.context, handle: observed, failure: "Could not install stream observation" }),
    visitObserved,
    ({ unroute }) =>
      unroute.pipe(
        Effect.ignore({ log: "Debug", message: "Stream observation was not detached; the context's close detaches it" })
      )
  )
})

const writeRefusals = Effect.fnUntraced(function* (input: {
  readonly directory: string
  readonly receipt: Effect.Effect<string, S.SchemaError>
}): Effect.fn.Return<void, S.SchemaError | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const report = yield* input.receipt
  yield* fs.writeFileString(paths.join(input.directory, "refusals.json"), report, { flag: "wx", mode: 0o600 })
})

/** Orchestrate the authenticated capture lifecycle using the supplied offline-installed request policy.
 * @category programs
 */
export const captureSession = Effect.fn("Map.captureSession")(function* <E, R>(input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly headless: boolean
  /** Publish a loopback debugging address on standard output once recording starts, for one driver to attach. */
  readonly driverEndpoint?: boolean
  readonly install: (policy: CapturePolicy) => Effect.Effect<void, string>
  /** What runs while the verified session records: the page on its landing surface, its pace and the run's folder. */
  readonly finish: (session: RecordedPage) => Effect.Effect<void, E, R>
}): Effect.fn.Return<
  { readonly receipt: string; readonly result: CaptureManifest },
  E | string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | R
> {
  const { target, targetDirectory } = input
  const session = target.capture.session
  if (session === undefined) return yield* Effect.fail("Configure the target's capture.session landing check.")
  const filter = harUrlFilter(target)
  if (O.isNone(filter) || !filter.value.test(session.landingUrl))
    return yield* Effect.fail("The signed-in landing URL must be eligible for recording.")
  // The sign-in may start on a sign-in host; the landing is always on the target's own hosts.
  for (const [url, signingIn] of [
    [session.startUrl, true],
    [session.landingUrl, false]
  ] as const) {
    const decision = guard({
      target,
      records: RecordList.make({ target: target.id, entries: [] }),
      req: GuardRequest.make({ url, method: "GET", headers: {}, apiRequestsLastMinute: 0, socket: false, signingIn })
    })
    if (!Decision.guards.Pass(decision))
      return yield* Effect.fail("A configured session URL is outside the target policy.")
  }
  const schema =
    session.schemaFile === undefined
      ? undefined
      : yield* readCaptureSchema({ directory: targetDirectory, file: session.schemaFile })
  const control = yield* captureRefusals()
  let recording = false
  // Sign-in hosts and sign-in redirects pass only on the first launch, until the landing check succeeds.
  let signingIn = false
  // The sign-in browser closes once its landing check passes. A request it leaves unsettled as it closes, cut off by
  // the close, stops nothing: that browser records nothing and may not write, and its handler releases nothing more.
  let signedIn = false
  let launches = 0
  let run: string | undefined
  return yield* withVerifiedSession({
    target,
    targetDirectory,
    headless: input.headless,
    ...(input.driverEndpoint === undefined ? {} : { driverEndpoint: input.driverEndpoint }),
    onDirectory: (directory) => {
      run = directory
    },
    installGuard: ({ context, pace, journal }) => {
      launches += 1
      const signInBrowser = launches === 1
      return input.install({
        context,
        target,
        pace,
        ...(journal === undefined ? {} : { journal }),
        ...(schema === undefined ? {} : { schema }),
        stop: (reason) => {
          if (signInBrowser && signedIn) return
          control.stop(reason)
        },
        onRefusal: control.onRefusal,
        mayWrite: () => recording && !control.isStopped(),
        signingIn: () => signingIn && !control.isStopped()
      })
    },
    signIn: ({ context, pace }) =>
      control.untilStopped(
        Effect.gen(function* () {
          const page = yield* tab(context)
          yield* Console.error(
            "Sign in in the opened browser. It will reopen when the configured landing surface appears."
          )
          signingIn = true
          yield* navigate({ page, url: session.startUrl, pace })
          const landed = yield* landing({ page, session, timeout: input.headless ? 30000 : 0 })
          signingIn = false
          if (!landed) return yield* Effect.fail("The signed-in page changed during verification.")
          signedIn = true
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              signingIn = false
            })
          )
        )
      ),
    inspect: ({ context, pace }) =>
      control.untilStopped(
        Effect.gen(function* () {
          const page = yield* tab(context)
          yield* navigate({ page, url: session.landingUrl, pace })
          return {
            signedIn: yield* landing({ page, session, timeout: 15000 }).pipe(Effect.orElseSucceed(() => false)),
            landingSurface: session.landingSurface
          }
        })
      ),
    record: ({ context, directory, pace, driverEndpoint }) =>
      recordNetwork({
        context,
        target: Target.make(Struct.assign(target, { folders: { ...target.folders, raw: directory } })),
        targetDirectory,
        during: (attach) =>
          control.untilStopped(
            observePage({
              context,
              attach,
              stop: control.stop,
              visit: Effect.fnUntraced(
                function* (page): Effect.fn.Return<void, E | string, R> {
                  recording = true
                  yield* navigate({ page, url: session.landingUrl, pace })
                  if (!(yield* landing({ page, session, timeout: 15000 })))
                    return yield* Effect.fail("The recorded landing surface was lost.")
                  if (O.isSome(driverEndpoint)) {
                    const published = yield* S.encodeEffect(DriverEndpointReceipt)({
                      driverEndpoint: driverEndpoint.value
                    }).pipe(Effect.mapError(() => "The driver endpoint could not be published."))
                    yield* Console.log(published)
                  }
                  yield* input.finish({ page, pace, directory })
                  if (control.isStopped())
                    return yield* Effect.fail("The capture session ended after a policy refusal.")
                },
                Effect.ensuring(
                  Effect.sync(() => {
                    recording = false
                  })
                )
              )
            })
          )
      })
  }).pipe(
    Effect.ensuring(
      Effect.suspend(() =>
        run === undefined
          ? Effect.void
          : writeRefusals({ directory: run, receipt: control.receipt }).pipe(
              Effect.catch(() =>
                Effect.die(CaptureFinalizerDefect.make({ message: "The refusal receipt could not be written." }))
              )
            )
      )
    )
  )
})
