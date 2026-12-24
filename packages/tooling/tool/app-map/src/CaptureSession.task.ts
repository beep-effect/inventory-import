/**
 * Run a human sign-in, verify the reopened session, and capture the observed landing and subsequent actions.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type * as G from "graphql"
import type { BrowserContext, Frame, Page } from "playwright-core"

import type { HeldRequest } from "./BrowserGuard.task.ts"
import { frameIdOf } from "./BrowserGuard.task.ts"
import { CaptureFinalizerDefect } from "./Capture.errors.ts"
import type { Refusal } from "./CaptureRefusals.task.ts"
import { captureRefusals, signInClosed } from "./CaptureRefusals.task.ts"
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

interface CapturePolicy {
  readonly context: BrowserContext
  readonly target: Target
  readonly pace: SessionPace
  readonly journal?: RecordJournalShape
  readonly schema?: G.GraphQLSchema
  readonly onRefusal: Refusal
  /** Say a line in the terminal, such as a read that passed on its shape alone. */
  readonly say: (line: string) => void
  readonly stop: (reason: string) => void
  readonly isStopped: () => boolean
  readonly mayWrite: () => boolean
  readonly signingIn: () => boolean
  readonly observe: (request: HeldRequest) => Effect.Effect<void, string>
  // Aborted when the sign-in browser's landing check passes: a transport still running then is cancelled.
  readonly released?: AbortSignal
}

// The observer of held requests while the recording runs: it attaches an event source's frame before release.
type Observer = (request: HeldRequest) => Effect.Effect<void, string>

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

// Chrome names an event source's request XHR while it is held; an event source always asks for an event stream.
const eventSource = (request: HeldRequest) =>
  request.resourceType === "EventSource" ||
  R.some(
    request.headers,
    (value, name) => Str.toLowerCase(name) === "accept" && Str.toLowerCase(value) === "text/event-stream"
  )

// The page and frame a held request's frame identifier names, among the context's open pages.
const frameOf = ({ context, frameId }: { readonly context: BrowserContext; readonly frameId: string }) =>
  A.findFirst(
    A.flatMap(context.pages(), (page) => page.frames()),
    (frame: Frame) => O.exists(frameIdOf(frame), (id) => id === frameId)
  )

// Attach the page before its first recorded navigation, and attach an event source's page and isolated frame while
// the browser-wide guard holds its request, before it is answered.
const observePage = Effect.fn("Map.observeCapturePage")(function* <E, R>(input: {
  readonly context: BrowserContext
  readonly attach: AttachStreamTarget
  readonly stop: (reason: string) => void
  readonly observe: (observer: Observer | undefined) => void
  readonly visit: (page: Page) => Effect.Effect<void, E, R>
}): Effect.fn.Return<void, E | string, R> {
  const services = yield* Effect.context<never>()
  const fork = Effect.runForkWith(services)
  const observeRequest = Effect.fnUntraced(function* (request: HeldRequest): Effect.fn.Return<void, string> {
    if (!eventSource(request)) return
    const frame =
      request.frameId === undefined ? O.none() : frameOf({ context: input.context, frameId: request.frameId })
    if (O.isNone(frame)) return yield* Effect.fail("The frame of an event source could not be found")
    const page = frame.value.page()
    yield* input.attach(page)
    if (frame.value !== page.mainFrame() && new URL(frame.value.url()).origin !== new URL(page.url()).origin)
      yield* input.attach(frame.value)
  })
  const observed = (request: HeldRequest) =>
    observeRequest(request).pipe(
      Effect.tapError(() => Effect.sync(() => input.stop("A stream source could not be observed.")))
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
    Effect.sync(() => input.observe(observed)),
    visitObserved,
    () => Effect.sync(() => input.observe(undefined))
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

// The target's session settings, once its landing is eligible for recording and its start and landing pass the policy.
const sessionSettings = Effect.fn("Map.sessionSettings")(function* (
  target: Target
): Effect.fn.Return<NonNullable<Target["capture"]["session"]>, string> {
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
      req: GuardRequest.make({
        url,
        method: "GET",
        headers: R.empty<string, string>(),
        apiRequestsLastMinute: 0,
        socket: false,
        signingIn
      })
    })
    if (!Decision.guards.Pass(decision))
      return yield* Effect.fail("A configured session URL is outside the target policy.")
  }
  return session
})

/** Orchestrate the authenticated capture lifecycle using the supplied offline-installed request policy.
 * @category programs
 */
export const captureSession = Effect.fn("Map.captureSession")(function* <E, R>(input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly headless: boolean
  readonly signInOnScreen?: boolean
  /** Publish the filtered loopback relay address on standard output once recording starts, for one driver to attach. */
  readonly driverEndpoint?: boolean
  /** An earlier run of the same target whose browser profile, and the session it holds, this run starts from. */
  readonly resume?: string | undefined
  readonly install: (policy: CapturePolicy) => Effect.Effect<void, string>
  /** What runs while the verified session records: the page on its landing surface, its pace and the run's folder. */
  readonly finish: (session: RecordedPage) => Effect.Effect<void, E, R>
}): Effect.fn.Return<
  { readonly receipt: string; readonly result: CaptureManifest },
  E | string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | R
> {
  const { target, targetDirectory } = input
  const session = yield* sessionSettings(target)
  const schema =
    session.schemaFile === undefined
      ? undefined
      : yield* readCaptureSchema({ directory: targetDirectory, file: session.schemaFile })
  const services = yield* Effect.context<never>()
  const runFork = Effect.runForkWith(services)
  const control = yield* captureRefusals({
    hosts: target.hosts,
    quietHosts: target.capture.quietHosts ?? [],
    say: (line) => {
      runFork(Console.error(line))
    }
  })
  let recording = false
  // Sign-in hosts and sign-in redirects pass only on the first launch, until the landing check succeeds.
  let signingIn = false
  // The sign-in browser goes offline and closes once its landing check passes. It never sends a listed write (the
  // guard holds every write while `mayWrite` is false), and from the landing check on it sends nothing at all: a
  // request it leaves unsettled as it closes stops nothing, and what it is refused then is logged, never counted.
  let signedIn = false
  let launches = 0
  // The sign-in browser's own signal, aborted when its scope closes with the landing check, or with the session.
  const signInScope = yield* Scope.make()
  const signInReleases = yield* Effect.abortSignal.pipe(Scope.provide(signInScope))
  let observer: Observer | undefined
  const said = MutableHashSet.empty<string>()
  let run: string | undefined
  return yield* withVerifiedSession({
    ownerTransport: true,
    target,
    targetDirectory,
    headless: input.headless,
    onDriverRefusal: control.refuseDriver,
    signInOnScreen: input.signInOnScreen ?? false,
    ...(input.driverEndpoint === undefined ? {} : { driverEndpoint: input.driverEndpoint }),
    resume: input.resume,
    onDirectory: (directory) => {
      run = directory
    },
    installGuard: ({ context, pace, journal }) => {
      launches += 1
      const signInBrowser = launches === 1
      // Once the session stops, its browser goes offline too: the handlers already release nothing after the stop.
      // Once: a browser already closed has nothing to take offline, and the handlers release nothing either way.
      let takenOffline = false
      const offline = () => {
        if (takenOffline || !control.isStopped()) return
        takenOffline = true
        runFork(
          Effect.tryPromise({
            try: () => context.setOffline(true),
            catch: () => "The browser could not go offline"
          }).pipe(Effect.ignore({ log: "Debug", message: "The stopped session's browser was already closed" }))
        )
      }
      return input.install({
        context,
        target,
        pace,
        ...(journal === undefined ? {} : { journal }),
        ...(schema === undefined ? {} : { schema }),
        stop: (reason) => {
          if (signInBrowser && signedIn) return
          control.stop(reason)
          offline()
        },
        say: (text) => {
          // Each line once, named by its browser: a page asks the same read again and again.
          const line = (signInBrowser ? "Sign-in browser: " : "Recording browser: ") + text
          if (MutableHashSet.has(said, line)) return
          MutableHashSet.add(said, line)
          runFork(Console.error(line))
        },
        onRefusal: (refused) => {
          if (signInBrowser && signedIn) return control.onRefusal({ ...refused, key: signInClosed })
          control.onRefusal(refused)
          offline()
        },
        // The sign-in browser releases nothing once its landing check passed.
        isStopped: () => control.isStopped() || (signInBrowser && signedIn),
        // The sign-in browser never writes, whatever the recording browser is doing.
        mayWrite: () => !signInBrowser && recording && !control.isStopped(),
        signingIn: () => signingIn && !control.isStopped(),
        observe: (request) => (observer === undefined ? Effect.void : observer(request)),
        ...(signInBrowser ? { released: signInReleases } : {})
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
          // Its handler releases nothing from here on, and a request it is still carrying to its server is cancelled;
          // offline, the browser cannot send what it has not yet sent.
          signedIn = true
          yield* Scope.close(signInScope, Exit.void)
          yield* Effect.tryPromise({
            try: () => context.setOffline(true),
            catch: () => "The sign-in browser could not go offline"
          }).pipe(Effect.ignore({ log: "Debug", message: "The sign-in browser closed before it was taken offline" }))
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
              observe: (next) => {
                observer = next
              },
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
    Effect.ensuring(Scope.close(signInScope, Exit.void)),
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
