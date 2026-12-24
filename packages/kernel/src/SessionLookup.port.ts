/**
 * The shared session lookup and member check used by the API and each model's session middleware. The access host
 * implements both. The session determines who acts, and a request's headers can only narrow who may act.
 *
 * **Details**
 *
 * A verdict is trusted for at most one minute. A guarded live read also checks that the member remains in their
 * organization before sending an update.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Headers from "effect/http/Headers"

import { AccessReason, NotSignedIn } from "./AccessError.errors.ts"
import type { UserId } from "./Ids.id.ts"
import { Member } from "./Member.schema.ts"
import type { StorageUnavailable } from "./Storage.errors.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/** The most time a session verdict may be trusted. */
const trustedFor = Duration.minutes(1)

/**
 * Who a request's session acts as, and until when that answer may be trusted
 *
 * **Details**
 *
 * A model's `Session` layer sets a live read to expire at `until`. A command or query reads `member` and judges
 * the session again on every call.
 *
 * **Example** (A verdict made now, for a session that lasts for days)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
 * import { Member } from "@inventory/kernel/Member"
 * import { SessionVerdict } from "@inventory/kernel/SessionLookup"
 *
 * const dana = Member.make({
 *   id: MemberId.make("mem_dana"),
 *   name: "Dana Whitfield",
 *   role: "editor",
 *   organizationId: OrganizationId.make("org_prairie"),
 *   organizationName: "Prairie Supply"
 * })
 * const at = DateTime.makeUnsafe("2026-11-27T09:00:00.000Z")
 *
 * const verdict = SessionVerdict.judged({
 *   member: dana,
 *   at,
 *   sessionEnds: O.none(),
 *   operator: false,
 *   impersonator: O.none()
 * })
 * DateTime.formatIso(verdict.until) // => "2026-11-27T09:01:00.000Z"
 * ```
 *
 * @see {@link SessionVerdict.Encoded} for fields such as `member` and `operator`
 * @category models
 */
export class SessionVerdict extends S.Opaque<SessionVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    member: S.suspend(() => Member).pipe(S.annotateKey({ description: "The member the request acts as" })),
    operator: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the signed-in account is on the named operator list. Those accounts cannot change memberships"
      })
    ),
    impersonator: DisplayName.pipe(
      S.annotateKey({
        description: "The operator signed in as this person. None: the person signed in themselves"
      }),
      S.OptionFromNullOr
    ),
    until: S.DateTimeUtc.pipe(
      S.annotateKey({
        description:
          "When the verdict stops being trusted: at most a minute after it was made, never after the session ends"
      })
    )
  }).pipe(
    $I.annotate("SessionVerdict", {
      description: "Who a request's session acts as, and until when that answer may be trusted"
    })
  )
) {
  /**
   * The verdict made `at` a moment about `member`: trusted until the earlier of one minute later and the session's
   * end, when the session's end is known. A live read ends at `until`, so a session that is revoked or ends is
   * noticed within a minute, there as on a command or a query, which is judged on every call.
   */
  static readonly judged = (made: {
    readonly member: Member
    readonly at: DateTime.Utc
    readonly sessionEnds: O.Option<DateTime.Utc>
    readonly operator: boolean
    readonly impersonator: O.Option<DisplayName>
  }): SessionVerdict => {
    const atMost = DateTime.addDuration(made.at, trustedFor)
    return SessionVerdict.make({
      member: made.member,
      operator: made.operator,
      impersonator: made.impersonator,
      until: O.match(made.sessionEnds, { onNone: () => atMost, onSome: (end) => DateTime.min(end, atMost) })
    })
  }

  /**
   * What every span and log line inside the request carries about who acts: ids and the role, never a name or an
   * email.
   */
  static readonly annotations = (verdict: SessionVerdict) => Member.annotations(verdict.member)

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace SessionVerdict {
  /**
   * A resolved member and expiry as they cross the session lookup boundary.
   *
   * @see {@link SessionVerdict} for the schema that checks fields such as `member` and `operator`
   * @category models
   */
  export interface Encoded {
    readonly member: Member.Encoded
    readonly operator: boolean
    readonly impersonator: DisplayName.Encoded | null
    readonly until: DateTime.Utc
  }
}

/**
 * What the session lookup does: who a session acts as, and whether a member is still in their organization.
 *
 * @category services
 */
export interface SessionLookupShape {
  /**
   * Who the session on these headers acts as, or `NotSignedIn` with what to do: sign in, join an organization, or
   * load a page opened for somebody else than is signed in now. `StorageUnavailable` when the session or the member
   * could not be read.
   */
  readonly verdictOf: (headers: Headers.Headers) => Effect.Effect<SessionVerdict, NotSignedIn | StorageUnavailable>
  /**
   * The member as their organization's record holds them now: none once they were removed, or when they were never
   * in that organization. A guarded read asks it on every push, so that a removed member receives nothing
   * more. The usage model's `AllowanceToday` makes that check. `StorageUnavailable` means the lookup could not
   * read the member's record.
   */
  readonly memberNow: (
    member: Pick<Member, "id" | "organizationId">
  ) => Effect.Effect<O.Option<Member>, StorageUnavailable>
  /**
   * The account a named operator signed in with on these headers: none when the account is not on the operator list,
   * or when an operator is signed in as somebody else. A session needs no membership. A cookie-free MCP bearer
   * must still have both consent and membership in the granted organization. `NotSignedIn` when there is no session; `StorageUnavailable` when it could not be
   * read.
   */
  readonly operatorOf: (headers: Headers.Headers) => Effect.Effect<O.Option<UserId>, NotSignedIn | StorageUnavailable>
}

/**
 * The session lookup and the member check, for every model's `Session` middleware and every guarded read. The access
 * context's host implements it; a model's host is to turn its verdict into the model's own `CurrentActor` and, for a
 * live read, the verdict's expiry.
 *
 * @category services
 */
export class SessionLookup extends Context.Service<SessionLookup, SessionLookupShape>()($I.id("SessionLookup")) {}

/**
 * A `verdictOf` that finds no session on any request: every call is refused `NotSignedIn`, asked to sign in.
 *
 * **When to use**
 *
 * In a lookup made for a story, a proof or a test whose session names who acts by another way, so that no request is
 * ever given a member from headers.
 *
 * @category predicates
 */
export const noVerdict: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
  function* (): Effect.fn.Return<never, NotSignedIn> {
    return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
  }
)

/**
 * An `operatorOf` that finds no operator on any request.
 *
 * **When to use**
 *
 * In a lookup made for a story, a proof or a test that never reaches the access model's admin path, so that no request
 * is ever taken for an operator's.
 *
 * @category predicates
 */
export const noOperator: SessionLookupShape["operatorOf"] = Effect.fn("SessionLookup.operatorOf")(
  function* (): Effect.fn.Return<O.Option<UserId>> {
    return O.none()
  }
)
