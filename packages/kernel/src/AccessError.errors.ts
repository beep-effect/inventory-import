/**
 * The four refusals every part of the API shares: nobody is signed in, the role is too low, a write came from
 * another site, or one address asked too often.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { Role } from "./Role.schema.ts"
import { $I } from "./internal/identity.ts"

/** The access decision whose words the reader sees. */
export const AccessReason = S.TaggedUnion({
  SignIn: {},
  NoOrganization: {},
  MembershipEnded: {},
  MembershipChanged: {},
  AnotherMember: {},
  CrossSite: {},
  TooOften: {},
  MemberRole: { role: Role, organization: S.String, required: Role },
  AgentRole: { agent: S.String, maxRole: Role, required: Role },
  NeedsEditor: { organization: S.String },
  FinishUpload: { organization: S.String }
}).pipe($I.annotate("AccessReason", { description: "The access decision explained to the person making the request" }))
export type AccessReason = typeof AccessReason.Type
export declare namespace AccessReason {
  export type Encoded =
    | { readonly _tag: "SignIn" }
    | { readonly _tag: "NoOrganization" }
    | { readonly _tag: "MembershipChanged" }
    | { readonly _tag: "MembershipEnded" }
    | { readonly _tag: "AnotherMember" }
    | { readonly _tag: "CrossSite" }
    | { readonly _tag: "TooOften" }
    | {
        readonly _tag: "MemberRole"
        readonly role: Role.Encoded
        readonly organization: string
        readonly required: Role.Encoded
      }
    | {
        readonly _tag: "AgentRole"
        readonly agent: string
        readonly maxRole: Role.Encoded
        readonly required: Role.Encoded
      }
    | { readonly _tag: "NeedsEditor"; readonly organization: string }
    | { readonly _tag: "FinishUpload"; readonly organization: string }
}
const accessReasons = {
  cases: AccessReason,
  en: {
    SignIn: "Sign in to continue.",
    NoOrganization: "You are signed in but not part of an organization yet.",
    MembershipChanged: "Your membership has changed. Reload this page.",
    MembershipEnded: "You are no longer a member of that organization.",
    AnotherMember: "This page was opened for somebody else than is signed in now. Load the page again.",
    CrossSite: "This request came from another site, so it was refused. Open the app itself and try again there.",
    TooOften: "Too many attempts from this address. Wait a minute, then try again.",
    MemberRole: "You are a {$role} in {$organization}. This needs the {$required} role: ask an admin there.",
    AgentRole:
      "{$agent} acts for you with at most the {$maxRole} role. This needs the {$required} role. Do this yourself to continue.",
    NeedsEditor: "Your role does not allow this in {$organization}. This needs the editor role: ask an admin there.",
    FinishUpload: "Finishing an upload in {$organization} needs the editor role: ask an admin there."
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof AccessReason>
export const sayAccessReason = English.words.say(accessReasons)

/**
 * Why no member was resolved (Benjamin, 2026-11-29, "NotSignedIn keeps its tag and gains a cause"): no session,
 * or a page opened for another member than the session's now (somebody signed in, out or switched in another tab of
 * the same browser). Traces, logs and the person's words tell the two apart.
 *
 * @category schemas
 */
export const NotSignedInCause = LiteralKit(["NoSession", "AnotherMember"]).pipe(
  $I.annotate("NotSignedInCause", {
    description: "Why no member was resolved: no session, or a page opened for another member than the session's.",
    examples: ["AnotherMember"]
  })
)

/**
 * One of the two causes of `NotSignedIn`.
 *
 * @category models
 */
export type NotSignedInCause = typeof NotSignedInCause.Type

/**
 * `NotSignedInCause` on the wire.
 *
 * @category models
 */
export declare namespace NotSignedInCause {
  export type Encoded = "NoSession" | "AnotherMember"
}

/**
 * No member could be resolved for this request. The reason says what to do, without echoing what was sent; the cause
 * says which case it is, "NoSession" unless it is made otherwise.
 *
 * @category errors
 */
export class NotSignedIn extends S.TaggedError<NotSignedIn, { readonly brand: unique symbol }>($I.id("NotSignedIn"))(
  "NotSignedIn",
  {
    detail: S.Union([
      AccessReason.cases.SignIn,
      AccessReason.cases.NoOrganization,
      AccessReason.cases.MembershipEnded,
      AccessReason.cases.MembershipChanged,
      AccessReason.cases.AnotherMember
    ]),
    cause: NotSignedInCause.pipe(
      S.annotateKey({ description: "Why no member was resolved: no session, or another member's page." }),
      S.withConstructorDefault(Effect.succeed<NotSignedInCause>("NoSession"))
    )
  },
  {
    description:
      "The request has no session, its person is in no organization yet, or its page was opened for another member.",
    httpApiStatus: 401
  }
) {
  get reason(): string {
    return sayAccessReason(this.detail)
  }
  /** A refusal: one Info line naming what was refused and why, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  /** Which case it is, on the line the reporter writes. */
  override get [ErrorReporter.attributes](): Readonly<Record<string, unknown>> {
    return {
      "app.not_signed_in.cause": NotSignedInCause.match(this.cause, {
        NoSession: () => "no session",
        AnotherMember: () => "another member"
      })
    }
  }
}

/**
 * `NotSignedIn` on the wire.
 *
 * @category errors
 */
export declare namespace NotSignedIn {
  export interface Encoded {
    readonly _tag: "NotSignedIn"
    readonly detail: Extract<
      AccessReason.Encoded,
      { readonly _tag: "SignIn" | "NoOrganization" | "MembershipEnded" | "MembershipChanged" | "AnotherMember" }
    >
    readonly cause: NotSignedInCause.Encoded
  }
}

/**
 * The member is known but their role is too low for this action. `required` is the role that would be allowed.
 *
 * @category errors
 */
export class Forbidden extends S.TaggedError<Forbidden, { readonly brand: unique symbol }>($I.id("Forbidden"))(
  "Forbidden",
  {
    detail: S.Union([
      AccessReason.cases.MemberRole,
      AccessReason.cases.AgentRole,
      AccessReason.cases.NeedsEditor,
      AccessReason.cases.FinishUpload
    ]),
    required: Role.pipe(S.annotateKey({ description: "The lowest role that may do this." }))
  },
  {
    description: "The member's role is too low for this action.",
    httpApiStatus: 403
  }
) {
  get reason(): string {
    return sayAccessReason(this.detail)
  }
  /** A refusal: one Info line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}

/**
 * `Forbidden` on the wire.
 *
 * @category errors
 */
export declare namespace Forbidden {
  export interface Encoded {
    readonly _tag: "Forbidden"
    readonly detail: Extract<
      AccessReason.Encoded,
      { readonly _tag: "MemberRole" | "AgentRole" | "NeedsEditor" | "FinishUpload" }
    >
    readonly required: Role.Encoded
  }
}

/**
 * A write that a page on another site asked the browser to send. Refused before identity is read, so it never acts
 * as anyone. The reason says what to do instead.
 *
 * @category errors
 */
export class CrossSiteRequest extends S.TaggedError<CrossSiteRequest, { readonly brand: unique symbol }>(
  $I.id("CrossSiteRequest")
)(
  "CrossSiteRequest",
  {},
  {
    description: "A write that did not come from this app's own pages.",
    httpApiStatus: 403
  }
) {
  get reason(): string {
    return sayAccessReason(AccessReason.cases.CrossSite.make({}))
  }
  /** A refusal: one Info line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}

/**
 * `CrossSiteRequest` on the wire.
 *
 * @category errors
 */
export declare namespace CrossSiteRequest {
  export interface Encoded {
    readonly _tag: "CrossSiteRequest"
  }
}

/**
 * One address sent more sign-ins, sign-ups and model requests in a minute than the coarse limit lets through.
 * Refused before sign-in or the model is reached; the exact limits behind it (Better Auth's, the day's model calls)
 * were not touched. The reason says how long to wait.
 *
 * @category errors
 */
export class TooManyRequests extends S.TaggedError<TooManyRequests, { readonly brand: unique symbol }>(
  $I.id("TooManyRequests")
)(
  "TooManyRequests",
  {},
  {
    description: "One address asked too often within a minute.",
    httpApiStatus: 429
  }
) {
  get reason(): string {
    return sayAccessReason(AccessReason.cases.TooOften.make({}))
  }
  /** A refusal: one Warn line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}

/**
 * `TooManyRequests` on the wire.
 *
 * @category errors
 */
export declare namespace TooManyRequests {
  export interface Encoded {
    readonly _tag: "TooManyRequests"
  }
}
