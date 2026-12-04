/**
 * How Better Auth can fail through this driver: a call into it failed, or the settings cannot sign sessions safely.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"
import { minimumSecretLength } from "./internal/signingSecret.ts"

/**
 * Starting Better Auth (its database adapter and plugins), answering an /api/auth request, or looking a session up
 *
 * **Details**
 *
 * Which call into Better Auth failed: starting it, answering an /api/auth request, or looking a session up.
 *
 * @category models
 */
export const BetterAuthOperation = LiteralKit(["Start", "Handle", "Session"]).pipe(
  $I.annotate("BetterAuthOperation", {
    description:
      "Starting Better Auth (its database adapter and plugins), answering an /api/auth request, or looking a session up"
  })
)

/**
 * The decoded value of `BetterAuthOperation`.
 *
 * @category models
 */
export type BetterAuthOperation = typeof BetterAuthOperation.Type

/**
 * `BetterAuthOperation` on the wire.
 *
 * @category models
 */
export declare namespace BetterAuthOperation {
  export type Encoded = "Start" | "Handle" | "Session"
}

/**
 * The signing secret is missing or shorter than the required minimum length
 *
 * **Details**
 *
 * What is wrong with the sign-in secret in production: not set, or shorter than the signing minimum.
 *
 * @category models
 */
export const BetterAuthConfigProblem = LiteralKit(["MissingSecret", "ShortSecret"]).pipe(
  $I.annotate("BetterAuthConfigProblem", {
    description: "The signing secret is missing or shorter than the required minimum length"
  })
)

/**
 * The decoded value of `BetterAuthConfigProblem`.
 *
 * @category models
 */
export type BetterAuthConfigProblem = typeof BetterAuthConfigProblem.Type

/**
 * `BetterAuthConfigProblem` on the wire.
 *
 * @category models
 */
export declare namespace BetterAuthConfigProblem {
  export type Encoded = "MissingSecret" | "ShortSecret"
}

/**
 * A call into Better Auth failed
 *
 * **Details**
 *
 * A call into Better Auth threw or rejected. `operation` names which; `cause` keeps what it threw, for the log. A host
 * ends it as a server error: nothing a person sent can cause it.
 *
 * @category errors
 */
export class BetterAuthError extends S.TaggedError<BetterAuthError, { readonly brand: unique symbol }>(
  $I.id("BetterAuthError")
)(
  "BetterAuthError",
  {
    operation: BetterAuthOperation.pipe(
      S.annotateKey({
        description:
          "Starting Better Auth (its database adapter and plugins), answering an /api/auth request, or looking a session up"
      })
    ),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "What Better Auth threw or rejected with" })
    )
  },
  { description: "A call into Better Auth failed" }
) {}

/**
 * The encoded `BetterAuthError` for diagnostics.
 *
 * @category errors
 */
export declare namespace BetterAuthError {
  export interface Encoded {
    readonly _tag: "BetterAuthError"
    readonly operation: BetterAuthOperation.Encoded
    readonly cause: S.Json
  }
}

/**
 * The sign-in secret is missing or too short in production
 *
 * **Details**
 *
 * The settings cannot sign sessions safely: in production the secret is missing or shorter than the signing minimum.
 * Sessions signed with a guessable key could be forged, so the service does not start.
 *
 * @category errors
 */
export class BetterAuthConfigError extends S.TaggedError<BetterAuthConfigError, { readonly brand: unique symbol }>(
  $I.id("BetterAuthConfigError")
)(
  "BetterAuthConfigError",
  {
    problem: BetterAuthConfigProblem.pipe(
      S.annotateKey({ description: `The secret is not set, or is shorter than ${minimumSecretLength} characters` })
    )
  },
  {
    description: "The sign-in secret is missing or too short in production"
  }
) {
  /** What is wrong and how to fix it, in one sentence for whoever deploys. */
  override get message(): string {
    return (
      `BETTER_AUTH_SECRET is ${BetterAuthConfigProblem.match(this.problem, {
        MissingSecret: () => "not set",
        ShortSecret: () => `shorter than ${minimumSecretLength} characters`
      })}. ` + "Set it with `wrangler secret put BETTER_AUTH_SECRET` (a value from `openssl rand -base64 32`)."
    )
  }
}

/**
 * `BetterAuthConfigError` on the wire.
 *
 * @category errors
 */
export declare namespace BetterAuthConfigError {
  export interface Encoded {
    readonly _tag: "BetterAuthConfigError"
    readonly problem: BetterAuthConfigProblem.Encoded
  }
}

/**
 * Something the Better Auth driver relies on did not hold: a defect
 *
 * **Details**
 *
 * Something the driver relies on did not hold: the options it gave Better Auth did not read back, or a Worker's request
 * was not a web request. A broken invariant, so a defect, never a refusal a person reads (`docs/standards/errors.md`,
 * "A failure is a defect only where right code or a good deploy rules it out"). Where the kernel's `Invariant` is out
 * of reach, the driver names the defect with its own tag. `message` says what broke, never a value.
 *
 * @category errors
 */
export class BetterAuthInvariant extends S.TaggedError<BetterAuthInvariant, { readonly brand: unique symbol }>(
  $I.id("BetterAuthInvariant")
)(
  "BetterAuthInvariant",
  { message: S.String.pipe(S.annotateKey({ description: "What the driver relied on that did not hold" })) },
  {
    description: "Something the Better Auth driver relies on did not hold: a defect"
  }
) {}

/**
 * `BetterAuthInvariant` on the wire.
 *
 * @category errors
 */
export declare namespace BetterAuthInvariant {
  export interface Encoded {
    readonly _tag: "BetterAuthInvariant"
    readonly message: string
  }
}
