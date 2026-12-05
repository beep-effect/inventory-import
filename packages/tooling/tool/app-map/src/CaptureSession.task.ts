/**
 * Run a human sign-in, verify the reopened session, and capture the observed landing and subsequent actions.
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import type * as G from "graphql"
import type { BrowserContext, Page, Route } from "playwright-core"

import { captureRefusals } from "./CaptureRefusals.task.ts"
import { readCaptureSchema } from "./CaptureSchema.task.ts"
import { GuardRequest } from "./Guard.schema.ts"
import { harUrlFilter } from "./Har.rules.ts"
import { recordNetwork } from "./Har.task.ts"
import type { RecordJournalShape } from "./RecordJournal.service.ts"
import { guard } from "./RequestGuard.rules.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import type { AttachStreamTarget } from "./Streams.task.ts"
import { RecordList, Target } from "./Target.schema.ts"
import { withVerifiedSession } from "./VerifiedSession.task.ts"

interface CapturePolicy {
  readonly context: BrowserContext
  readonly target: Target
  readonly pace: SessionPace
  readonly journal?: RecordJournalShape
  readonly schema?: G.GraphQLSchema
  readonly onRefusal: (key: string, reason: string) => void
  readonly stop: (reason: string) => void
  readonly mayWrite: () => boolean
}

const browser = <A>(work: () => Promise<A>, reason: string) => Effect.tryPromise({ try: work, catch: () => reason })
const tab = (context: BrowserContext) =>
  browser(async () => context.pages()[0] ?? (await context.newPage()), "Could not open the capture page")
const navigate = (page: Page, url: string, pace: SessionPace) =>
  pace.action(
    browser(
      () => page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 }),
      "The guarded page could not be opened"
    )
  )

const landing = (page: Page, session: NonNullable<Target["capture"]["session"]>, timeout: number) =>
  browser(async () => {
    const expected = new URL(session.landingUrl)
    const matches = (url: URL) =>
      url.origin === expected.origin &&
      url.pathname === expected.pathname &&
      (expected.search === "" || expected.search === url.search) &&
      (expected.hash === "" || expected.hash === url.hash)
    await page.waitForURL(matches, { timeout, waitUntil: "domcontentloaded" })
    await page.locator(session.signedInSelector).waitFor({ state: "visible", timeout })
    return matches(new URL(page.url()))
  }, "Could not verify the signed-in landing surface")

// Attach the page before its first recorded navigation and attach isolated frame stream sources before release.
const observePage = Effect.fn("Map.observeCapturePage")(function* <E, R>(input: {
  readonly context: BrowserContext
  readonly attach: AttachStreamTarget
  readonly stop: (reason: string) => void
  readonly visit: (page: Page) => Effect.Effect<void, E, R>
}) {
  const execute = Effect.runPromiseWith(yield* Effect.context<never>())
  const intercept = async (route: Route) => {
    try {
      const request = route.request()
      if (request.resourceType() === "eventsource") {
        const frame = request.frame()
        const page = frame.page()
        await execute(input.attach(page))
        if (frame !== page.mainFrame() && new URL(frame.url()).origin !== new URL(page.url()).origin)
          await execute(input.attach(frame))
      }
      await route.fallback()
    } catch {
      input.stop("A stream source could not be observed.")
      await route.abort("blockedbyclient").catch(() => undefined)
    }
  }
  yield* Effect.acquireUseRelease(
    browser(() => input.context.route("**/*", intercept), "Could not install stream observation"),
    () =>
      Effect.gen(function* () {
        const page = yield* tab(input.context)
        yield* input.attach(page)
        const opened = (next: Page) => {
          void execute(input.attach(next)).catch(() => input.stop("A new page could not be observed."))
        }
        input.context.on("page", opened)
        yield* input.visit(page).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              input.context.off("page", opened)
            })
          )
        )
      }),
    () =>
      browser(() => input.context.unroute("**/*", intercept), "Could not detach stream observation").pipe(Effect.ignore)
  )
})

/** Orchestrate the authenticated capture lifecycle using the supplied offline-installed request policy.
 * @category programs
 */
export const captureSession = Effect.fn("Map.captureSession")(function* <E, R>(input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly headless: boolean
  readonly install: (policy: CapturePolicy) => Effect.Effect<void, string>
  readonly finish: Effect.Effect<void, E, R>
}) {
  const { target, targetDirectory } = input
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const session = target.capture.session
  if (session === undefined) return yield* Effect.fail("Configure the target's capture.session landing check.")
  const filter = harUrlFilter(target)
  if (O.isNone(filter) || !filter.value.test(session.landingUrl))
    return yield* Effect.fail("The signed-in landing URL must be eligible for recording.")
  for (const url of [session.startUrl, session.landingUrl]) {
    const decision = guard({
      target,
      records: RecordList.make({ target: target.id, entries: [] }),
      req: GuardRequest.make({ url, method: "GET", headers: {}, apiRequestsLastMinute: 0, socket: false })
    })
    if (decision._tag !== "Pass") return yield* Effect.fail("A configured session URL is outside the target policy.")
  }
  const schema =
    session.schemaFile === undefined ? undefined : yield* readCaptureSchema(targetDirectory, session.schemaFile)
  const control = yield* captureRefusals()
  let recording = false
  let run: string | undefined
  return yield* withVerifiedSession({
    target,
    targetDirectory,
    headless: input.headless,
    onDirectory: (directory) => {
      run = directory
    },
    installGuard: (context, pace, journal) =>
      input.install({
        context,
        target,
        pace,
        ...(journal === undefined ? {} : { journal }),
        ...(schema === undefined ? {} : { schema }),
        stop: control.stop,
        onRefusal: control.onRefusal,
        mayWrite: () => recording && !control.isStopped()
      }),
    signIn: (context, pace) =>
      control.untilStopped(
        Effect.gen(function* () {
          const page = yield* tab(context)
          yield* Console.error(
            "Sign in in the opened browser. It will reopen when the configured landing surface appears."
          )
          yield* navigate(page, session.startUrl, pace)
          if (!(yield* landing(page, session, input.headless ? 30000 : 0)))
            return yield* Effect.fail("The signed-in page changed during verification.")
        })
      ),
    inspect: (context, pace) =>
      control.untilStopped(
        Effect.gen(function* () {
          const page = yield* tab(context)
          yield* navigate(page, session.landingUrl, pace)
          return {
            signedIn: yield* landing(page, session, 15000).pipe(Effect.orElseSucceed(() => false)),
            landingSurface: session.landingSurface
          }
        })
      ),
    record: (context, directory, pace) =>
      recordNetwork({
        context,
        target: Target.make({ ...target, folders: { ...target.folders, raw: directory } }),
        targetDirectory,
        during: (attach) =>
          control.untilStopped(
            observePage({
              context,
              attach,
              stop: control.stop,
              visit: (page) =>
                Effect.gen(function* () {
                  recording = true
                  yield* navigate(page, session.landingUrl, pace)
                  if (!(yield* landing(page, session, 15000)))
                    return yield* Effect.fail("The recorded landing surface was lost.")
                  yield* Console.error("Recording the verified session. Press Enter or close standard input to finish.")
                  yield* input.finish
                  if (control.isStopped())
                    return yield* Effect.fail("The capture session ended after a policy refusal.")
                }).pipe(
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
          : control.receipt.pipe(
              Effect.flatMap((report) =>
                fs.writeFileString(paths.join(run!, "refusals.json"), report, { flag: "wx", mode: 0o600 })
              ),
              Effect.orDie
            )
      )
    )
  )
})
