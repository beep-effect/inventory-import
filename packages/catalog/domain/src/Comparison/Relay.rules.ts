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

/**
 * Work that may build a copy, and how it asks where the log stands. A pass over the organizations only asks, so that
 * it never makes a log for one that left since it was listed.
 */
interface BuildWork extends Work {
  readonly start: ChangeLogShape["head"]
}

/** How carrying a build on ended, and whether a new build may repair what stopped it. */
interface Carried {
  readonly outcome: RelayOutcome
  readonly anew: boolean
}

const headOf = (progress: CopyProgress): ScopeHead =>
  ScopeHead.make(Struct.pick(progress, ["organizationId", "source", "position"]))

/** Whether the copy follows another log than this one, or is ahead of it. */
const astray = ({ page, progress }: { readonly page: LogPage; readonly progress: CopyProgress }): boolean =>
  page.head.source !== progress.source || page.head.position < progress.position

/** Whether the copy still stands where it did: the same build, at the same position. */
const unmoved = Effect.fnUntraced(function* (
  before: CopyProgress
): Effect.fn.Return<boolean, StorageUnavailable, ComparisonCopy> {
  const copies = yield* ComparisonCopy
  const now = yield* copies.progress(before.organizationId)
  return O.exists(now, ({ generation, position }) => generation === before.generation && position === before.position)
})

/**
 * What a page without entries means: nothing is left to do, or entries are gone. None when the copy moved since its
 * progress was read. Another relay may take and prune the changes between the two reads, so they are to be read again.
 */
const whenEmpty = Effect.fnUntraced(function* ({
  page,
  progress
}: {
  readonly page: LogPage
  readonly progress: CopyProgress
}): Effect.fn.Return<O.Option<Drained>, StorageUnavailable, ComparisonCopy> {
  if (page.head.position === progress.position) {
    return O.some("CaughtUp")
  }
  const gap = yield* unmoved(progress)
  return gap ? O.some("Gap") : O.none()
})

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
  const { entries } = page.value
  const stopped = yield* A.isReadonlyArrayEmpty(entries) ? whenEmpty(now) : applyAll({ generation, entries })
  return O.isSome(stopped) ? stopped.value : yield* takeChanges(work)
})

/**
 * Tells the log how far the copy has come, whatever ended the reading. A crash between a change and this note leaves
 * entries the copy already holds, and the next pass notes them here. Every entry the copy holds is then removed, a page
 * at a time.
 */
const acknowledgeCopy = Effect.fnUntraced(function* (
  work: Work
): Effect.fn.Return<void, StorageUnavailable, ChangeLog | ComparisonCopy> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(work.organizationId)
  if (O.isSome(progress)) {
    yield* log.acknowledge(headOf(progress.value))
    yield* log.prune(work).pipe(Effect.repeat({ while: (removed) => removed >= work.take }))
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

/**
 * Whether the build that takes changes was never published. A change it misses may have been pruned after another
 * relay's build took it, so nothing is lost and a new build repairs it. One that a published build misses is lost.
 */
const neverPublished = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<boolean, StorageUnavailable, ComparisonCopy> {
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(organizationId)
  return O.exists(progress, ({ standing }) => standing === "Replaying")
})

/** Carries the copy on and checks it. */
const carryOn = Effect.fnUntraced(function* (
  work: Work
): Effect.fn.Return<Carried, Troubled, ChangeLog | ComparisonCopy | Reconciliation> {
  const { organizationId } = work
  const differs: Carried = {
    outcome: RelayOutcome.cases.Stopped.make({ organizationId, reason: "Differs" }),
    anew: true
  }
  const drained = yield* takeChanges(work)
  if (drained === "Departed") {
    const outcome = yield* dropCopy(organizationId)
    return { outcome, anew: false }
  }
  if (drained === "Rebuild") {
    return differs
  }
  yield* acknowledgeCopy(work)
  if (drained === "CaughtUp") {
    const checked = yield* checkAndPublish(organizationId)
    return O.match(checked, { onNone: () => differs, onSome: (outcome) => ({ outcome, anew: false }) })
  }
  const anew = drained === "Gap" ? yield* neverPublished(organizationId) : false
  return { outcome: RelayOutcome.cases.Stopped.make({ organizationId, reason: drained }), anew }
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

/**
 * Builds the copy from the stored items, and carries it on from where the log stood before the first was read. Without
 * a log there is no organization to copy. One that leaves after this looked is dropped when its changes are read.
 */
const build = Effect.fnUntraced(function* (work: BuildWork): Effect.fn.Return<Carried, Troubled, Services> {
  const copies = yield* ComparisonCopy
  const random = yield* SecureRandom.SecureRandom
  const { organizationId, take } = work
  const head = yield* work.start(organizationId)
  if (O.isNone(head)) {
    const outcome = yield* dropCopy(organizationId)
    return { outcome, anew: false }
  }
  const id = yield* random.uuidV4()
  const generation = ComparisonGenerationId.make(id)
  yield* copies.begin({ generation, head: head.value })
  const filled = yield* fillFrom({ organizationId, take, generation, after: O.none() })
  return filled
    ? yield* carryOn(work)
    : { outcome: RelayOutcome.cases.Stopped.make({ organizationId, reason: "Superseded" }), anew: false }
})

/** What the first try came to, or one new build where that may repair it. Never a second. */
const orBuildAnew = Effect.fnUntraced(function* (input: {
  readonly work: BuildWork
  readonly first: Effect.Effect<Carried, Troubled, Services>
}): Effect.fn.Return<RelayOutcome, Troubled, Services> {
  const tried = yield* input.first
  const { outcome } = tried.anew ? yield* build(input.work) : tried
  return outcome
})

/** Carries on a build that is full, and starts a new one in every other case. */
const relay = Effect.fnUntraced(function* (work: BuildWork): Effect.fn.Return<RelayOutcome, Troubled, Services> {
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(work.organizationId)
  const full = O.exists(progress, ({ standing }) => standing !== "Filling")
  return yield* orBuildAnew({ work, first: full ? carryOn(work) : build(work) })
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
 * stays readable until the new one is checked. A build that cannot be finished, because another relay moved the log
 * on meanwhile, is started once more. An organization that does not exist any more is answered `Dropped`.
 *
 * @category programs
 */
export const backfill = Effect.fn("Comparison.backfill")(function* (
  work: Work
): Effect.fn.Return<RelayOutcome, StorageUnavailable, Services> {
  const log = yield* ChangeLog
  const opening: BuildWork = { ...work, start: log.open }
  return yield* stopWhenUnreadable({
    organizationId: work.organizationId,
    work: orBuildAnew({ work: opening, first: build(opening) })
  })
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
 * anew. A copy that follows another log or differs from the inventory is built anew once here, and so is one that
 * misses a change before it was ever published. An organization that leaves during the pass is dropped.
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
    (organizationId) => stopWhenUnreadable({ organizationId, work: relay({ organizationId, take, start: log.head }) }),
    { concurrency: 1 }
  )
  const copied = yield* allIds({ take, after: O.none(), pageAfter: copies.organizations })
  const dropped = yield* Effect.forEach(copied, dropDeparted, { concurrency: 1 })
  return A.appendAll(relayed, A.getSomes(dropped))
})
