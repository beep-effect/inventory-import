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

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Role } from "./Role.schema.ts"
import { Sentence } from "./Text.schema.ts"
import { $KernelId } from "./internal/identity.ts"

const $I = $KernelId.create("AccessError")

/**
 * Why no member was resolved (Benjamin, 2026-11-29, "NotSignedIn keeps its tag and gains a cause"): no session,
 * or a page opened for another member than the session's now (somebody signed in, out or switched in another tab of
 * the same browser). Traces, logs and the person's words tell the two apart.
 *
 * @category schemas
 */
export const NotSignedInCause = LiteralKit(["NoSession", "AnotherMember"]).pipe(
  $I.annoteSchema("NotSignedInCause", {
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
export class NotSignedIn extends S.TaggedError<NotSignedIn, { readonly brand: unique symbol }>($I`NotSignedIn`)(
  "NotSignedIn",
  {
    reason: Sentence.pipe(S.annotateKey({ description: "What to do next, in words for the person." })),
    cause: NotSignedInCause.pipe(
      S.annotateKey({ description: "Why no member was resolved: no session, or another member's page." }),
      S.withConstructorDefault(Effect.succeed<NotSignedInCause>("NoSession"))
    )
  },
  $I.annoteError<NotSignedIn>("NotSignedIn", {
    description:
      "The request has no session, its person is in no organization yet, or its page was opened for another member.",
    httpApiStatus: 401
  })
) {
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
    readonly reason: Sentence.Encoded
    readonly cause: NotSignedInCause.Encoded
  }
}

/**
 * The member is known but their role is too low for this action. `required` is the role that would be allowed.
 *
 * @category errors
 */
export class Forbidden extends S.TaggedError<Forbidden, { readonly brand: unique symbol }>($I`Forbidden`)(
  "Forbidden",
  {
    reason: Sentence.pipe(
      S.annotateKey({ description: "Which role the person has and which one this needs. It never names the person." })
    ),
    required: Role.pipe(S.annotateKey({ description: "The lowest role that may do this." }))
  },
  $I.annoteError<Forbidden>("Forbidden", {
    description: "The member's role is too low for this action.",
    httpApiStatus: 403
  })
) {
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
    readonly reason: Sentence.Encoded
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
  $I`CrossSiteRequest`
)(
  "CrossSiteRequest",
  { reason: Sentence.pipe(S.annotateKey({ description: "What happened and what to do, in words for the person." })) },
  $I.annoteError<CrossSiteRequest>("CrossSiteRequest", {
    description: "A write that did not come from this app's own pages.",
    httpApiStatus: 403
  })
) {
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
    readonly reason: Sentence.Encoded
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
  $I`TooManyRequests`
)(
  "TooManyRequests",
  {
    reason: Sentence.pipe(
      S.annotateKey({ description: "What happened and how long to wait, in words for the person." })
    )
  },
  $I.annoteError<TooManyRequests>("TooManyRequests", {
    description: "One address asked too often within a minute.",
    httpApiStatus: 429
  })
) {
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
    readonly reason: Sentence.Encoded
  }
}
