/**
 * A named copy of the messy sample for one take-back and the receipt left before pressing Confirm.
 * Only the named import on the same origin can be recovered on a retry.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Page } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import { $I } from "../../../../src/internal/identity.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { step, stepLimit, writeSample } from "./Sample.task.ts"
import { safeToRecover } from "./TakeBack.rules.ts"

/**
 * Hold the evidence root through recovery, confirmation and receipt cleanup. Only the winner of the
 * exclusive create registers a release. A hard stop leaves a marker for inspection, never a timed takeover.
 *
 * @category programs
 */
export const ownRecovery = Effect.fn("journey.takeBack.ownRecovery")(function* (
  root: string
): Effect.fn.Return<void, JourneyFailed, FileSystem.FileSystem | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const marker = `${root}/take-back.lock`
  yield* Effect.acquireRelease(
    fs
      .writeFileString(marker, "Take-back in progress. Keep pending-take-back.json for recovery.\n", { flag: "wx" })
      .pipe(
        Effect.mapError((error) =>
          JourneyFailed.make({
            message:
              error.reason._tag === "AlreadyExists"
                ? `Take-back is locked at ${marker}. Wait for the owner. After a hard stop, verify it has exited before removing only the lock.`
                : `Could not lock ${marker}. Check the evidence folder permissions.`
          })
        )
      ),
    () =>
      fs
        .remove(marker)
        .pipe(Effect.catch(() => Console.warn(`Could not release ${marker}. Check the lock before retrying.`)))
  )
})

class PendingTakeBack extends S.Opaque<PendingTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    baseline: S.optionalKey(S.Natural).pipe(S.annotateKey({ description: "Items listed before the import" })),
    origin: S.NonEmptyString.pipe(S.annotateKey({ description: "The site that accepted the upload" })),
    id: ImportId.pipe(S.annotateKey({ description: "The draft about to be confirmed" })),
    run: Uuid.pipe(S.annotateKey({ description: "The random identifier in the uploaded filename" }))
  }).pipe($I.annotate("PendingTakeBack", { description: "One journey's outstanding take-back" }))
) {}
const receipt = S.fromJsonString(PendingTakeBack).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const nameOf = (run: string): string => `take-back-${run}.csv`

interface RecoveryView {
  readonly id: string
  readonly fileName: string
  readonly status: ImportView["status"]
  readonly press: O.Option<{ readonly seen: number }>
  readonly result: O.Option<{ readonly created: number; readonly updated: number }>
  readonly takeBack: {
    readonly confirms: ReadonlyArray<string>
    readonly removable: number
    readonly restorable: number
    readonly changedCount: number
  }
}

interface Site {
  readonly origin: string
  readonly folder: string
  readonly url: () => string
  readonly read: (address: string) => Effect.Effect<RecoveryView, StepThrew | JourneyFailed>
  readonly submitTakeBack: (request: {
    readonly address: string
    readonly seen: number
  }) => Effect.Effect<boolean, StepThrew>
}

/**
 * Use the signed-in browser session for both recovery requests. Never follow a redirect with preview credentials.
 *
 * @category constructors
 */
export const recoverySite = (input: {
  readonly page: Page
  readonly origin: string
  readonly folder: string
  readonly headers: R.ReadonlyRecord<string, string>
}): Site => {
  const { page, headers, origin, folder } = input
  return {
    origin,
    folder,
    url: () => page.url(),
    read: Effect.fnUntraced(function* (address: string): Effect.fn.Return<ImportView, StepThrew | JourneyFailed> {
      const response = yield* step(() => page.request.get(address, { headers, maxRedirects: 0 }))
      if (!response.ok())
        return yield* JourneyFailed.make({ message: `Could not check pending import: HTTP ${response.status()}` })
      const data: unknown = yield* step(() => response.json())
      return yield* ImportView.decodeUnknownEffect(data).pipe(JourneyFailed.mapError())
    }),
    submitTakeBack: Effect.fnUntraced(function* (request: {
      readonly address: string
      readonly seen: number
    }): Effect.fn.Return<boolean, StepThrew> {
      const commandId = yield* Effect.sync(() => SecureRandom.uuidV4Unsafe())
      const response = yield* step(() =>
        page.request.post(`${request.address}/take-back`, {
          data: { seen: request.seen, commandId },
          headers: R.set(headers, "origin", origin),
          timeout: stepLimit,
          maxRedirects: 0
        })
      )
      return response.ok()
    })
  }
}

const needsNoRecovery = (view: RecoveryView): boolean =>
  ImportStatus.is.TakenBack(view.status) ||
  (ImportStatus.is.Open(view.status) && O.isNone(view.result) && A.isReadonlyArrayEmpty(view.takeBack.confirms))

const recoveryVersion = Effect.fn("journey.takeBack.recoveryVersion")(function* (
  view: RecoveryView
): Effect.fn.Return<number, JourneyFailed> {
  if (
    !ImportStatus.is.Imported(view.status) ||
    O.isNone(view.press) ||
    O.isNone(view.result) ||
    !safeToRecover({
      created: view.result.value.created,
      updated: view.result.value.updated,
      restorable: view.takeBack.restorable,
      changedCount: view.takeBack.changedCount,
      removable: view.takeBack.removable,
      confirmations: A.length(view.takeBack.confirms)
    })
  )
    return yield* JourneyFailed.make({ message: `Pending import ${view.id} is not safe to take back automatically` })
  return view.press.value.seen
})

const recover = Effect.fn("journey.takeBack.recover")(function* (
  input: Site & { readonly pending: PendingTakeBack }
): Effect.fn.Return<void, StepThrew | JourneyFailed> {
  const { pending, origin } = input
  if (origin !== pending.origin)
    return yield* JourneyFailed.make({
      message: "Pending take-back belongs to a different origin. Use its original site or another evidence folder."
    })
  const address = `${origin}/api/v1/imports/${pending.id}`
  const read = Effect.fnUntraced(function* (): Effect.fn.Return<RecoveryView, StepThrew | JourneyFailed> {
    const view = yield* input.read(address)
    if (view.id !== pending.id || view.fileName !== nameOf(pending.run))
      return yield* JourneyFailed.make({ message: "The pending import does not match this journey's receipt" })
    return view
  })
  const view = yield* read()
  if (needsNoRecovery(view)) return yield* Console.log(`Recovery: ${pending.id} is ${view.status}, no reversal needed`)
  const seen = yield* recoveryVersion(view)
  yield* Console.log(`Recovery: taking back ${pending.id} at revision ${seen}`)
  const accepted = yield* input.submitTakeBack({ address, seen })
  if (!accepted || !ImportStatus.is.TakenBack((yield* read()).status))
    return yield* JourneyFailed.make({
      message: `Could not finish pending take-back ${pending.id}. Retry with the same evidence folder.`
    })
})

/**
 * Recover a previous attempt in this evidence folder and prepare the file and confirmation receipt.
 *
 * @category programs
 */
export const prepareSample = Effect.fn("journey.takeBack.prepareSample")(function* (
  input: Site & {
    readonly evidenceRoot: string
    readonly samplePath: string
    readonly readBaseline: (expected?: number) => Effect.Effect<number, JourneyFailed | StepThrew>
  }
): Effect.fn.Return<
  {
    readonly baseline: number
    readonly expected: number
    readonly name: string
    readonly path: string
    readonly beforeConfirm: () => Effect.Effect<void, JourneyFailed>
    readonly finished: Effect.Effect<void, JourneyFailed>
  },
  JourneyFailed | StepThrew,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const file = `${input.evidenceRoot}/pending-take-back.json`
  const finished = fs.remove(file).pipe(JourneyFailed.mapError())
  let baseline: number
  if (yield* fs.exists(file).pipe(JourneyFailed.mapError())) {
    const pending = yield* fs.readFileString(file).pipe(Effect.flatMap(receipt.decodeEffect), JourneyFailed.mapError())
    yield* recover({ ...input, pending })
    baseline = yield* input.readBaseline(pending.baseline)
    yield* finished
  } else baseline = yield* input.readBaseline()
  const run = yield* Effect.sync(() => SecureRandom.uuidV4Unsafe())
  const name = nameOf(run)
  const { path, expected } = yield* writeSample({ folder: input.folder, samplePath: input.samplePath, name, run })
  const beforeConfirm = Effect.fnUntraced(function* (): Effect.fn.Return<void, JourneyFailed> {
    const address = new URL(input.url())
    const id = yield* S.decodeUnknownEffect(ImportId)(address.searchParams.get("import")).pipe(JourneyFailed.mapError())
    if (address.origin !== input.origin)
      return yield* JourneyFailed.make({ message: "Unexpected origin at confirmation" })
    const encoded = yield* receipt
      .encodeEffect(PendingTakeBack.make({ origin: input.origin, id, run, baseline }))
      .pipe(JourneyFailed.mapError())
    yield* fs.writeFileString(file, encoded, { flag: "wx" }).pipe(JourneyFailed.mapError())
  })
  return { name, path, baseline, beforeConfirm, finished, expected }
})
