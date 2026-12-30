/**
 * What the members of the sharing journey do and read: an offline file typed into and shared, the list of its choices,
 * and the same import on a colleague's screen.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserContext, Page, Request } from "playwright-core"

import { deliveryWords } from "../../../../src/web/Offline/SharedWords.data.ts"
import { captureFailure } from "./Evidence.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { ensure, observe } from "./OfflineProbe.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { cold, prepare, press, selectFile, signIn, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import { purposeOf } from "./SharingRequest.rules.ts"
import type { ReadStore } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

/**
 * The seeded people of the journey. Dana and Marcus share an organization, and Elena manages another.
 *
 * @category constants
 */
export const people = { dana: "Dana Whitfield", elena: "Elena Sokolova", marcus: "Marcus Oyelaran" }

/**
 * What every drill of the sharing journey works with.
 *
 * @category models
 */
export interface SharingStand {
  readonly run: Rehearsal
  readonly store: ReadStore
  /** A browser profile nobody has used, whose traffic is expected to share a draft. */
  readonly profile: Effect.Effect<Profile, JourneyFailed, FileSystem.FileSystem | Scope.Scope>
  /** Count the Confirm requests this browser sends from now on. */
  readonly watch: (context: BrowserContext) => Effect.Effect<void>
  /** Confirm requests of every browser so far. */
  readonly confirms: Effect.Effect<number>
}

/**
 * Count the Confirm requests of several browsers together. No address or body is kept.
 *
 * @category constructors
 */
export const confirmCounter: Effect.Effect<Pick<SharingStand, "confirms" | "watch">> = Effect.sync(() => {
  const counted = { confirms: 0 }
  const request = (event: Request) => {
    const sent = { method: event.method(), url: new URL(event.url()), body: event.postData() }
    if (purposeOf(sent) === "Confirm") counted.confirms++
  }
  return {
    confirms: Effect.sync(() => counted.confirms),
    watch: (context) =>
      Effect.sync(() => {
        context.on("request", request)
      })
  }
})

/**
 * How long a page may take to say what became of a request after others failed. The sender pauses for at most a minute
 * and waits for an answer for at most half of one, so this leaves room for a pause, its request and the read after it.
 *
 * @category constants
 */
export const senderLimit = 150_000

/**
 * Wait for words that depend on the sender, which may be in a pause after requests that failed.
 *
 * @category programs
 */
export const comesToSay = (page: Page) => (text: string | RegExp) =>
  step(() => page.getByText(text).first().waitFor({ timeout: senderLimit }))

const failurePicture = (run: Rehearsal) => (page: Page) =>
  captureFailure({ page, folder: run.folder, picture: "failure-" + SecureRandom.uuidV4Unsafe() })

/**
 * Open a profile, watch what it confirms, and keep a picture if a later step fails.
 *
 * @category programs
 */
export const opened = ({ run, watch }: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly offline: boolean
  }): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const session = yield* input.profile.open(input.offline)
    yield* observe(session.context)
    yield* watch(session.context)
    yield* failurePicture(run)(session.page)
    return session
  })

/**
 * Open another tab of the same browser, with a picture of its own if a later step fails.
 *
 * @category programs
 */
export const anotherTab = ({ run }: SharingStand) =>
  Effect.fnUntraced(function* (context: BrowserContext): Effect.fn.Return<Page, Failure, Scope.Scope> {
    const page = yield* step(() => context.newPage())
    yield* failurePicture(run)(page)
    return page
  })

/**
 * The sentence of a file its colleagues can see. Text is matched without regard to case, so without the anchor "It will
 * be shared with colleagues who can see imports." would pass for it.
 *
 * @category constants
 */
export const sharedNow = /^Shared with colleagues who can see imports\./

/**
 * A browser signed in as `member` at the site.
 *
 * @category programs
 */
export const colleague = (stand: SharingStand) =>
  Effect.fnUntraced(function* (
    member: string
  ): Effect.fn.Return<Session, Failure, FileSystem.FileSystem | Scope.Scope> {
    const profile = yield* stand.profile
    const session = yield* opened(stand)({ profile, offline: false })
    yield* signIn(stand.run)({ page: session.page, member })
    return session
  })

/**
 * A browser prepared for offline work under the words that say a file will be shared, and closed again.
 *
 * @category programs
 */
export const preparedProfile = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly member: string
    readonly name: string
  }): Effect.fn.Return<Profile, Failure, FileSystem.FileSystem | Scope.Scope> {
    const profile = yield* stand.profile
    const session = yield* opened(stand)({ profile, offline: false })
    yield* prepare(stand.run)({ ...input, page: session.page, sharing: true })
    yield* session.close
    return profile
  })

/**
 * A copy of the clean sample under a name of its own. The private page takes no other contents. With `renamed` the SKU
 * column has a heading the site cannot match by itself.
 *
 * @category programs
 */
export const sampleCopy = ({ clean, folder }: Rehearsal) =>
  Effect.fnUntraced(function* (input: {
    readonly name: string
    readonly renamed?: boolean
  }): Effect.fn.Return<string, JourneyFailed, FileSystem.FileSystem> {
    const { name, renamed = false } = input
    const fs = yield* FileSystem.FileSystem
    const text = yield* fs.readFileString(clean).pipe(JourneyFailed.mapError())
    const path = `${folder}/${name}`
    yield* fs
      .writeFileString(path, renamed ? Str.replace(/^sku,/, "Bin X7,")(text) : text, { flag: "wx" })
      .pipe(JourneyFailed.mapError())
    return path
  })

/**
 * Match the column the site could not match, as a person does on the Match step.
 *
 * @category programs
 */
export const matchSku = (page: Page) =>
  step(() => page.getByLabel("File column for SKU", { exact: true }).click()).pipe(
    Effect.andThen(step(() => page.getByRole("option", { name: "A: Bin X7", exact: true }).click())),
    Effect.andThen(press(page)("Continue to Review"))
  )

/** What a person types into one cell of the offline review. */
interface Quantity {
  readonly sku: string
  readonly value: string
}

const quantityOf = (page: Page) => (sku: string) => page.getByLabel("Quantity on hand for " + sku, { exact: true })

/**
 * Type a quantity into the offline review and press Enter.
 *
 * @category programs
 */
export const typeQuantity = (page: Page) =>
  Effect.fnUntraced(function* ({ sku, value }: Quantity): Effect.fn.Return<void, StepThrew> {
    const field = quantityOf(page)(sku)
    yield* step(() => field.fill(value))
    yield* step(() => field.press("Enter"))
  })

/**
 * Require that the offline review reads this quantity.
 *
 * @category programs
 */
export const readsQuantity = (page: Page) =>
  Effect.fnUntraced(function* ({ sku, value }: Quantity): Effect.fn.Return<void, Failure> {
    const now = yield* step(() => quantityOf(page)(sku).inputValue())
    yield* ensure(`The offline review reads ${now} for ${sku} and not ${value}.`)(now === value)
  })

/**
 * Open the private page without a network and choose a file there.
 *
 * @category programs
 */
export const chosenOffline = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly path: string
  }): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const session = yield* opened(stand)({ profile: input.profile, offline: true })
    yield* cold(session)("Choose a synthetic CSV")
    yield* selectFile(session.page)(input.path)
    return session
  })

/**
 * Take the network away and open the private page again. Its worker is not told when the network goes, so only a page
 * opened without one keeps a choice waiting instead of trying to send it.
 *
 * @category programs
 */
export const reopenedOffline = ({ page, context }: Pick<Session, "context" | "page">) =>
  step(() => context.setOffline(true)).pipe(
    Effect.andThen(step(() => page.reload())),
    Effect.andThen(visible(page)("Saved on this device"))
  )

const list = (page: Page) => page.getByRole("region", { name: "Your choices", exact: true }).getByRole("listitem")

/** What the page says of one choice. */
interface Said {
  readonly choice: string
  readonly word: string
}

/**
 * Wait until the list of choices gives `choice` this status, and give the whole line.
 *
 * @category programs
 */
export const choiceSays = (page: Page) =>
  Effect.fnUntraced(function* ({ choice, word }: Said): Effect.fn.Return<string, StepThrew> {
    const line = list(page)
      .filter({ has: page.getByText(choice, { exact: true }) })
      .filter({ has: page.getByText(word, { exact: true }) })
      .first()
    yield* step(() => line.waitFor({ timeout: senderLimit }))
    return yield* step(() => line.innerText()).pipe(Effect.map(Str.replace(/\s+/g, " ")))
  })

/**
 * Wait until every listed choice reached the import, and give their number.
 *
 * @category programs
 */
export const allArrived = (page: Page) =>
  Effect.fnUntraced(function* (count: number): Effect.fn.Return<void, Failure> {
    yield* comesToSay(page)("Saved on this device · Every choice has its answer")
    const lines = yield* step(() => list(page).allInnerTexts())
    const arrived = A.filter(lines, Str.startsWith(deliveryWords.Accepted.word))
    yield* ensure(`${arrived.length} of ${lines.length} choices reached the import, and ${count} were made.`)(
      lines.length === count && arrived.length === count
    )
  })

/**
 * The address of the shared import's online Review, from the link the offline page offers.
 *
 * @category programs
 */
export const reviewAddress = Effect.fn("journey.sharing.reviewAddress")(function* (
  page: Page
): Effect.fn.Return<string, Failure> {
  const link = page.getByRole("link", { name: "Open the online Review", exact: true })
  const address = yield* step(() => link.getAttribute("href"))
  return yield* O.match(O.fromNullOr(address), {
    onNone: () => Effect.fail(JourneyFailed.make({ message: "The offline page links to no online Review." })),
    onSome: (href) => Effect.succeed(new URL(href, page.url()).href)
  })
})

/**
 * Choose a file in a prepared browser without a network, type 3846 for its first row and go online. Give the open
 * session once that choice reached the import.
 *
 * @category programs
 */
export const sharedFrom = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly fileName: string
  }): Effect.fn.Return<Session, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { profile, fileName } = input
    const path = yield* sampleCopy(stand.run)({ name: fileName })
    const session = yield* chosenOffline(stand)({ profile, path })
    const { page } = session
    yield* typeQuantity(page)({ sku: "SHH-9574", value: "3846" })
    yield* visible(page)("Saved on this device · Pending actions 1")
    yield* session.reconnect
    yield* allArrived(page)(1)
    return session
  })

/**
 * Prepare a browser, choose a file there without a network, type 3846 for its first row and go online. Give the open
 * session once that choice reached the import.
 *
 * @category programs
 */
export const sharedDraft = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly member: string
    readonly name: string
    readonly fileName: string
  }): Effect.fn.Return<
    { readonly session: Session; readonly profile: Profile; readonly address: string },
    Failure,
    FileSystem.FileSystem | Scope.Scope
  > {
    const { member, name, fileName } = input
    const profile = yield* preparedProfile(stand)({ member, name })
    const session = yield* sharedFrom(stand)({ profile, fileName })
    const address = yield* reviewAddress(session.page)
    return { session, profile, address }
  })
