/**
 * Carries the inventory's changes into the copy, and builds the copy again when it cannot be carried on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ChangeLogShape } from "./ChangeLog.port.ts"
import { ChangeLog } from "./ChangeLog.port.ts"
import { ComparisonCopy } from "./ComparisonCopy.port.ts"
import { Reconciliation } from "./Reconciliation.port.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import type { CopyProgress } from "./values/CopyProgress.value.ts"
import type { LogPage } from "./values/LogPage.value.ts"
import { LogEntry } from "./values/LogPage.value.ts"
import { Reconciled } from "./values/Reconciled.value.ts"
import { RelayOutcome } from "./values/RelayOutcome.value.ts"

/**
 * CaughtUp: the copy holds every change. Rebuild: the copy follows another log. Departed: there is no log. The rest
 * are the reasons a copy stops
 */
const Drained = LiteralKit(["CaughtUp", "Rebuild", "Departed", "Gap", "Unreadable", "Superseded"]).pipe(
  $I.annotate("Drained", { description: "Where taking an organization's changes ended" })
)
type Drained = typeof Drained.Type

type Services = ChangeLog | ComparisonCopy | Reconciliation | SecureRandom.SecureRandom
type Troubled = StorageUnavailable | UnreadableItem

/** One organization's work, and how many items or entries one read asks for. */
interface Work {
  readonly organizationId: OrganizationId
  readonly take: number
}

const headOf = (progress: CopyProgress): ScopeHead =>
  ScopeHead.make(Struct.pick(progress, ["organizationId", "source", "position"]))

/** Whether the copy follows another log than this one, or is ahead of it. */
const astray = ({ page, progress }: { readonly page: LogPage; readonly progress: CopyProgress }): boolean =>
  page.head.source !== progress.source || page.head.position < progress.position

/** What a page without entries means: nothing is left to do, or entries are gone. */
const whenEmpty = ({ page, progress }: { readonly page: LogPage; readonly progress: CopyProgress }): Drained =>
  page.head.position === progress.position ? "CaughtUp" : "Gap"

/** Makes the entries in order, up to the first that cannot be made. None when all were. */
const applyAll = Effect.fnUntraced(function* (input: {
  readonly generation: ComparisonGenerationId
  readonly entries: ReadonlyArray<LogEntry>
}): Effect.fn.Return<O.Option<Drained>, StorageUnavailable, ComparisonCopy> {
  const copies = yield* ComparisonCopy
  for (const entry of input.entries) {
    if (LogEntry.guards.Unreadable(entry)) {
      return O.some("Unreadable")
    }
    const outcome = yield* copies.apply({ generation: input.generation, change: entry.change })
    if (outcome === "Gap" || outcome === "Superseded") {
      return O.some(outcome)
    }
  }
  return O.none()
})

/** Takes changes until none are left or one cannot be taken. */
const takeChanges = Effect.fnUntraced(function* (
  work: Work
): Effect.fn.Return<Drained, StorageUnavailable, ChangeLog | ComparisonCopy> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(work.organizationId)
  if (O.isNone(progress)) {
    return "Superseded"
  }
  const { generation, position } = progress.value
  const page = yield* log.read({ organizationId: work.organizationId, after: position, take: work.take })
  if (O.isNone(page)) {
    return "Departed"
  }
  const now = { page: page.value, progress: progress.value }
  if (astray(now)) {
    return "Rebuild"
  }
  if (A.isReadonlyArrayEmpty(page.value.entries)) {
    return whenEmpty(now)
  }
  const stopped = yield* applyAll({ generation, entries: page.value.entries })
  return O.isSome(stopped) ? stopped.value : yield* takeChanges(work)
})

/**
 * Tells the log how far the copy has come, whatever ended the reading. A crash between a change and this note leaves
 * entries the copy already holds, and the next pass notes them here.
 */
const acknowledgeCopy = Effect.fnUntraced(function* (
  work: Work
): Effect.fn.Return<void, StorageUnavailable, ChangeLog | ComparisonCopy> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(work.organizationId)
  if (O.isSome(progress)) {
    yield* log.acknowledge(headOf(progress.value))
    yield* log.prune(work)
  }
})

/** Compares the copy with the inventory and publishes it when they match. None when they differ. */
const checkAndPublish = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<O.Option<RelayOutcome>, StorageUnavailable | UnreadableItem, ComparisonCopy | Reconciliation> {
  const copies = yield* ComparisonCopy
  const reconciliation = yield* Reconciliation
  const found = yield* reconciliation.compare(organizationId)
  if (Reconciled.guards.Differs(found)) {
    return O.none()
  }
  const behind = RelayOutcome.cases.Behind.make({ organizationId })
  if (!Reconciled.guards.Matches(found)) {
    return O.some(behind)
  }
  const marker = CoverageMarker.make(found.marker)
  const published = yield* copies.publish(marker)
  return O.some(published ? RelayOutcome.cases.Current.make({ organizationId, marker }) : behind)
})

/** Removes the copy of an organization the inventory no longer has. */
const dropCopy = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<RelayOutcome, StorageUnavailable, ComparisonCopy> {
  const copies = yield* ComparisonCopy
  yield* copies.drop(organizationId)
  return RelayOutcome.cases.Dropped.make({ organizationId })
})

/** Carries the copy on and checks it. None when only a new build can help. */
const carryOn = Effect.fnUntraced(function* (
  work: Work
): Effect.fn.Return<O.Option<RelayOutcome>, Troubled, ChangeLog | ComparisonCopy | Reconciliation> {
  const { organizationId } = work
  const drained = yield* takeChanges(work)
  if (drained === "Departed") {
    const dropped = yield* dropCopy(organizationId)
    return O.some(dropped)
  }
  if (drained === "Rebuild") {
    return O.none()
  }
  yield* acknowledgeCopy(work)
  return drained === "CaughtUp"
    ? yield* checkAndPublish(organizationId)
    : O.some(RelayOutcome.cases.Stopped.make({ organizationId, reason: drained }))
})

/** Copies the stored items, a page at a time, into the build. False when another build took its place. */
const fillFrom = Effect.fnUntraced(function* (
  build: Work & { readonly generation: ComparisonGenerationId; readonly after: O.Option<string> }
): Effect.fn.Return<boolean, Troubled, ChangeLog | ComparisonCopy> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const { organizationId, generation, after, take } = build
  const items = yield* log.scan({ organizationId, after, take })
  const last = items.length < take
  const stored = yield* copies.fill({ organizationId, generation, items, last })
  if (last || !stored) {
    return stored
  }
  return yield* fillFrom({ organizationId, generation, take, after: O.map(A.last(items), Struct.get("sku")) })
})

/** Builds the copy from the stored items, and carries it on from where the log stood before the first was read. */
const build = Effect.fnUntraced(function* (work: Work): Effect.fn.Return<RelayOutcome, Troubled, Services> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const random = yield* SecureRandom.SecureRandom
  const { organizationId, take } = work
  const head = yield* log.open(organizationId)
  const id = yield* random.uuidV4()
  const generation = ComparisonGenerationId.make(id)
  yield* copies.begin({ generation, head })
  const filled = yield* fillFrom({ organizationId, take, generation, after: O.none() })
  if (!filled) {
    return RelayOutcome.cases.Stopped.make({ organizationId, reason: "Superseded" })
  }
  const carried = yield* carryOn(work)
  return O.isSome(carried) ? carried.value : RelayOutcome.cases.Stopped.make({ organizationId, reason: "Differs" })
})

/** Carries on a build that is full, and starts a new one in every other case. */
const relay = Effect.fnUntraced(function* (work: Work): Effect.fn.Return<RelayOutcome, Troubled, Services> {
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(work.organizationId)
  if (!O.exists(progress, ({ standing }) => standing !== "Filling")) {
    return yield* build(work)
  }
  const carried = yield* carryOn(work)
  return O.isSome(carried) ? carried.value : yield* build(work)
})

/** A stored item that cannot be read stops its own organization and no other. */
const stopWhenUnreadable = Effect.fnUntraced(function* (input: {
  readonly organizationId: OrganizationId
  readonly work: Effect.Effect<RelayOutcome, Troubled, Services>
}): Effect.fn.Return<RelayOutcome, StorageUnavailable, Services> {
  return yield* Effect.catchTag(input.work, "UnreadableItem", () =>
    Effect.succeed(RelayOutcome.cases.Stopped.make({ organizationId: input.organizationId, reason: "Unreadable" }))
  )
})

/**
 * Builds one organization's copy anew and publishes it
 *
 * **When to use**
 *
 * After `relayAll` answered `Stopped`, once what stopped it is repaired, and for an organization that has no log yet.
 *
 * **Details**
 *
 * The log is opened first and its position noted, then the stored items are read page by page, then every change
 * after that position is made. A change to an item that was read already arrives that way. The copy published before
 * stays readable until the new one is checked.
 *
 * @category programs
 */
export const backfill = Effect.fn("Comparison.backfill")(function* (
  work: Work
): Effect.fn.Return<RelayOutcome, StorageUnavailable, Services> {
  return yield* stopWhenUnreadable({ organizationId: work.organizationId, work: build(work) })
})

/** Every page of ids that `pageAfter` gives, `take` at a time. */
const allIds = Effect.fnUntraced(function* (input: {
  readonly take: number
  readonly after: O.Option<OrganizationId>
  readonly pageAfter: ChangeLogShape["organizations"]
}): Effect.fn.Return<ReadonlyArray<OrganizationId>, StorageUnavailable> {
  const { take, after, pageAfter } = input
  const page = yield* pageAfter({ after, take })
  if (page.length < take) {
    return page
  }
  const rest = yield* allIds({ take, pageAfter, after: A.last(page) })
  return A.appendAll(page, rest)
})

/** Drops the copy when the inventory has no log of the organization any more. */
const dropDeparted = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<O.Option<RelayOutcome>, StorageUnavailable, ChangeLog | ComparisonCopy> {
  const log = yield* ChangeLog
  const head = yield* log.head(organizationId)
  if (O.isSome(head)) {
    return O.none()
  }
  const dropped = yield* dropCopy(organizationId)
  return O.some(dropped)
})

/**
 * One pass over every organization: carries each copy on, checks it, and drops the copies nobody has any more
 *
 * **Details**
 *
 * One organization that stops does not hold up another. It stays as it was last published until `backfill` builds it
 * anew. A copy that follows another log, or that differs from the inventory, is built anew once here.
 *
 * **Gotchas**
 *
 * Storage that cannot be reached ends the pass. Run it again: every step may be repeated.
 *
 * @category programs
 */
export const relayAll = Effect.fn("Comparison.relayAll")(function* (pages: {
  /** How many items, changes or organizations one read asks for. */
  readonly take: number
}): Effect.fn.Return<ReadonlyArray<RelayOutcome>, StorageUnavailable, Services> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const { take } = pages
  const held = yield* allIds({ take, after: O.none(), pageAfter: log.organizations })
  const relayed = yield* Effect.forEach(
    held,
    (organizationId) => stopWhenUnreadable({ organizationId, work: relay({ organizationId, take }) }),
    { concurrency: 1 }
  )
  const copied = yield* allIds({ take, after: O.none(), pageAfter: copies.organizations })
  const dropped = yield* Effect.forEach(copied, dropDeparted, { concurrency: 1 })
  return A.appendAll(relayed, A.getSomes(dropped))
})
