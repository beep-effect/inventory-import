/**
 * The history of an organization's closed days of model calls, and the list of organizations with a day still to
 * close, which the model Worker's daily cron reads. The one thing not to break: a day is in the history with the count
 * its `DayClosed` recorded, once, however often it was closed, and only an admin of the organization reads it.
 *
 * **Details**
 *
 * `AllowanceDays` is on the usage member Api for the admin's page "Model calls today": its `validate` lets an admin of
 * the key's organization read, while the member record holds them and their role there is admin. It keeps the last 90
 * closed days; an older day leaves it as a new one closes, and the `DayClosed` events stay. `DaysToClose` is the cron's
 * own read and is never served.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { Allowance } from "./Allowance.aggregate.ts"
import { AllowanceNotFound } from "./Allowance.rejection.ts"
import { UtcDay } from "./Allowance.state.ts"
import { memberReading } from "./AllowanceToday.view.ts"

/**
 * How many closed days the history of an organization's model calls keeps: the last 90.
 *
 * **Details**
 *
 * As a day past the 90th closes, the oldest leaves the history; its `DayClosed` stays recorded.
 *
 * @category constants
 */
export const daysKept = 90

/**
 * One closed UTC day of an organization's model calls and how many it took
 *
 * **Details**
 *
 * One line of the history: the day closed and the count `DayClosed` recorded for it.
 *
 * @see {@link ClosedDay.Encoded} for the `day` and `calls` fields
 * @category models
 */
export class ClosedDay extends S.Opaque<ClosedDay, { readonly brand: unique symbol }>()(
  S.Struct({
    day: UtcDay.pipe(S.annotateKey({ description: "The UTC day closed, as days since 1970-01-01" })),
    calls: S.Int.pipe(S.annotateKey({ description: "How many model calls the day took" }))
  }).pipe(
    $I.annotate("ClosedDay", {
      description: "One closed UTC day of an organization's model calls and how many it took"
    })
  )
) {}
export declare namespace ClosedDay {
  /**
   * The encoded day and count of one closed day.
   *
   * @see {@link ClosedDay} for the schema that checks the `day` and `calls` fields
   * @category models
   */
  export interface Encoded {
    readonly day: UtcDay.Encoded
    readonly calls: number
  }
}

/**
 * An organization's closed days of model calls, oldest first
 *
 * **Details**
 *
 * Each closed day once, in the order the days were closed, at most the last `daysKept`. A day closed again (a clock
 * behind it reopened it) keeps its place and takes the later count.
 *
 * @see {@link AllowanceDaysState.Encoded} for the `days` field
 * @category models
 */
export class AllowanceDaysState extends S.Opaque<AllowanceDaysState, { readonly brand: unique symbol }>()(
  S.Struct({
    days: S.Array(ClosedDay).pipe(S.annotateKey({ description: "Each closed day with its count, oldest first" }))
  }).pipe(
    $I.annotate("AllowanceDaysState", { description: "An organization's closed days of model calls, oldest first" })
  )
) {
  /**
   * Record a closed day: added at the end, or its count replaced where the day is already listed, then the oldest
   * days beyond `daysKept` left out.
   */
  static readonly close: {
    /**
     * Data-first. Record the closed day in a particular history.
     *
     * **Example** (A day closed twice is listed once, with the later count)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as DateTime from "effect/DateTime"
     *
     * import { AllowanceDaysState, ClosedDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
     *
     * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
     * const once = AllowanceDaysState.close(AllowanceDaysState.make({ days: [] }), ClosedDay.make({ day, calls: 3 }))
     *
     * const twice = AllowanceDaysState.close(once, ClosedDay.make({ day, calls: 4 }))
     *
     * A.map(twice.days, (closed) => closed.calls)
     * // => [4]
     * ```
     */
    (s: AllowanceDaysState, closed: ClosedDay): AllowanceDaysState
    /**
     * Data-last. Set the closed day before the history is read.
     *
     * **Example** (A later day is added after the earlier)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { AllowanceDaysState, ClosedDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
     *
     * const monday = ClosedDay.make({ day: DateTime.makeUnsafe("2026-11-30T00:00:00Z"), calls: 7 })
     * const tuesday = ClosedDay.make({ day: DateTime.makeUnsafe("2026-12-01T00:00:00Z"), calls: 2 })
     *
     * AllowanceDaysState.close(tuesday)(AllowanceDaysState.make({ days: [monday] })).days.length
     * // => 2
     * ```
     */
    (closed: ClosedDay): (s: AllowanceDaysState) => AllowanceDaysState
  } = dual(2, (s: AllowanceDaysState, closed: ClosedDay): AllowanceDaysState =>
    AllowanceDaysState.make({
      days: A.takeRight(
        A.some(s.days, (listed) => DateTime.Equivalence(listed.day, closed.day))
          ? A.map(s.days, (listed) => (DateTime.Equivalence(listed.day, closed.day) ? closed : listed))
          : A.append(s.days, closed),
        daysKept
      )
    })
  )
}
export declare namespace AllowanceDaysState {
  /**
   * The encoded history of closed days.
   *
   * @see {@link AllowanceDaysState} for the schema that checks the `days` field
   * @category models
   */
  export interface Encoded {
    readonly days: ReadonlyArray<ClosedDay.Encoded>
  }
}

/**
 * An organization's last 90 closed days of model calls and how many each took, read by its admins
 *
 * **Details**
 *
 * Keyed by the allowance it reads, so each key fills itself from its own allowance's history the first time it is
 * read. Guarded by the session: `AllowanceDaysLive` lets only an admin of the key's organization read it.
 *
 * @category models
 */
export class AllowanceDays extends Domain.View(
  "AllowanceDays",
  {
    from: [Allowance],
    key: Allowance,
    middleware: [Session],
    rejects: [AllowanceNotFound, Forbidden, StorageUnavailable],
    state: AllowanceDaysState,
    initial: AllowanceDaysState.make({ days: [] }),
    evolve: {
      DayClosed: (s, e) => AllowanceDaysState.close(s, ClosedDay.make({ day: e.day, calls: e.calls }))
    },
    // Rebuild each key from its history, keeping only the last 90 closed days.
    version: 1
  },
  $I.named("AllowanceDays", {
    description: "An organization's last 90 closed days of model calls and how many each took, read by its admins"
  })
) {}

/**
 * Who may read a key of `AllowanceDays`: an admin of the organization the key is, while the organization's record
 * still holds them as an admin. A member of another organization, or one removed since their session was read, is
 * refused `AllowanceNotFound`, as `AllowanceToday` refuses them; a member whose role there is below admin is refused
 * the kernel's `Forbidden`, in the words every admin-only call of the app says ("This needs the admin role"). The
 * role is the record's at the read, not the session's, so an admin made an editor sees nothing more at the key's next
 * change.
 *
 * @category layers
 */
export const AllowanceDaysLive = AllowanceDays.toLayer(
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    const reader = memberReading(sessions)
    return Effect.fn("AllowanceDays.validate")(function* (request): Effect.fn.Return<
      void,
      AllowanceNotFound | Forbidden | StorageUnavailable,
      CurrentActor
    > {
      const member = yield* reader(request.key.id)
      if (!Member.allows(member, "admin")) {
        return yield* Forbidden.make({
          detail: AccessReason.cases.MemberRole.make({
            role: member.role,
            organization: member.organizationName,
            required: "admin"
          }),
          required: "admin"
        })
      }
    })
  })
)

/**
 * The one key of the list of days still to close
 *
 * **Details**
 *
 * `DaysToClose` lists every organization's open day under this one key.
 *
 * @see {@link DaysToCloseKey.Encoded} for the `"All"` input for DaysToCloseKey
 * @see {@link DaysToCloseState} for the state stored under this key
 * @category models
 */
export const DaysToCloseKey = LiteralKit(["All"]).pipe(
  $I.annotate("DaysToCloseKey", {
    description: "The one key of the list of days still to close"
  })
)
export type DaysToCloseKey = typeof DaysToCloseKey.Type
export declare namespace DaysToCloseKey {
  /**
   * The key as it is stored.
   *
   * @see {@link DaysToCloseKey} for the schema that checks the `"All"` input for DaysToCloseKey
   * @category models
   */
  export type Encoded = "All"
}

/**
 * An organization whose day of model calls is counted and not yet closed
 *
 * **Details**
 *
 * The organization and the day its allowance counts, as the last `CallTaken` named it.
 *
 * @see {@link OpenDay.Encoded} for the `organizationId` and `day` fields
 * @category models
 */
export class OpenDay extends S.Opaque<OpenDay, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization with a day to close" })),
    day: UtcDay.pipe(S.annotateKey({ description: "The UTC day still counted, as days since 1970-01-01" }))
  }).pipe(
    $I.annotate("OpenDay", { description: "An organization whose day of model calls is counted and not yet closed" })
  )
) {}
export declare namespace OpenDay {
  /**
   * The encoded organization and day.
   *
   * @see {@link OpenDay} for the schema that checks the `organizationId` and `day` fields
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly day: UtcDay.Encoded
  }
}

/**
 * Every organization with a day counted and not yet closed
 *
 * **Details**
 *
 * One entry an organization: a call sets the day it counts, a closing of that day takes the entry off.
 *
 * @see {@link DaysToCloseState.Encoded} for the `open` field
 * @category models
 */
export class DaysToCloseState extends S.Opaque<DaysToCloseState, { readonly brand: unique symbol }>()(
  S.Struct({
    open: S.Array(OpenDay).pipe(S.annotateKey({ description: "Each organization with a day to close" }))
  }).pipe($I.annotate("DaysToCloseState", { description: "Every organization with a day counted and not yet closed" }))
) {
  /** List an organization's counted day, replacing the day it listed before. */
  static readonly opened: {
    /**
     * Data-first. List the day in a particular list.
     *
     * **Example** (A later call moves the organization's day on)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import { DaysToCloseState, OpenDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const monday = OpenDay.make({ organizationId, day: DateTime.makeUnsafe("2026-11-30T00:00:00Z") })
     * const tuesday = OpenDay.make({ organizationId, day: DateTime.makeUnsafe("2026-12-01T00:00:00Z") })
     *
     * DaysToCloseState.opened(DaysToCloseState.make({ open: [monday] }), tuesday).open.length
     * // => 1
     * ```
     */
    (s: DaysToCloseState, open: OpenDay): DaysToCloseState
    /**
     * Data-last. Set the day before the list is read.
     *
     * **Example** (A first call lists the organization)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import { DaysToCloseState, OpenDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
     *
     * DaysToCloseState.opened(OpenDay.make({ organizationId, day }))(DaysToCloseState.make({ open: [] })).open.length
     * // => 1
     * ```
     */
    (open: OpenDay): (s: DaysToCloseState) => DaysToCloseState
  } = dual(2, (s: DaysToCloseState, open: OpenDay): DaysToCloseState =>
    DaysToCloseState.make({
      open: A.append(
        A.filter(s.open, (listed) => listed.organizationId !== open.organizationId),
        open
      )
    })
  )

  /** Take an organization off the list when the day it lists is the one closed. */
  static readonly closed: {
    /**
     * Data-first. Take the closed day off a particular list.
     *
     * **Example** (The closed day leaves the list)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import { DaysToCloseState, OpenDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
     *
     * const open = OpenDay.make({
     *   organizationId: OrganizationId.make("org_prairie"),
     *   day: DateTime.makeUnsafe("2026-12-01T00:00:00Z")
     * })
     *
     * DaysToCloseState.closed(DaysToCloseState.make({ open: [open] }), open).open.length
     * // => 0
     * ```
     */
    (s: DaysToCloseState, shut: OpenDay): DaysToCloseState
    /**
     * Data-last. Set the closed day before the list is read.
     *
     * **Example** (A closing of an earlier day leaves a later one listed)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import { DaysToCloseState, OpenDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const monday = OpenDay.make({ organizationId, day: DateTime.makeUnsafe("2026-11-30T00:00:00Z") })
     * const tuesday = OpenDay.make({ organizationId, day: DateTime.makeUnsafe("2026-12-01T00:00:00Z") })
     *
     * DaysToCloseState.closed(monday)(DaysToCloseState.make({ open: [tuesday] })).open.length
     * // => 1
     * ```
     */
    (shut: OpenDay): (s: DaysToCloseState) => DaysToCloseState
  } = dual(2, (s: DaysToCloseState, shut: OpenDay): DaysToCloseState =>
    DaysToCloseState.make({
      open: A.filter(
        s.open,
        (listed) => listed.organizationId !== shut.organizationId || !DateTime.Equivalence(listed.day, shut.day)
      )
    })
  )
}
export declare namespace DaysToCloseState {
  /**
   * The encoded list of open days.
   *
   * @see {@link DaysToCloseState} for the schema that checks the `open` field
   * @category models
   */
  export interface Encoded {
    readonly open: ReadonlyArray<OpenDay.Encoded>
  }
}

/**
 * Every organization with a day of model calls still to close
 *
 * **Details**
 *
 * One key, `"All"`, for every organization: what the daily cron reads to know whom to send `CloseDay`. It reads
 * every call and every closing; keyed by a value, the deploy fills it from the history.
 *
 * @category models
 */
export class DaysToClose extends Domain.View(
  "DaysToClose",
  {
    from: [Allowance],
    key: DaysToCloseKey,
    keyOf: {
      CallTaken: () => "All",
      DayClosed: () => "All"
    },
    state: DaysToCloseState,
    initial: DaysToCloseState.make({ open: [] }),
    evolve: {
      CallTaken: (s, e) => DaysToCloseState.opened(s, OpenDay.make({ organizationId: e.organizationId, day: e.day })),
      DayClosed: (s, e) => DaysToCloseState.closed(s, OpenDay.make({ organizationId: e.organizationId, day: e.day }))
    }
  },
  $I.named("DaysToClose", { description: "Every organization with a day of model calls still to close" })
) {}
