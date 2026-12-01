/**
 * How Better Auth can fail through this driver: a call into it failed, or the settings cannot sign sessions safely.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $BetterAuthId } from "./internal/identity.ts"
import { minimumSecretLength } from "./internal/signingSecret.ts"

const $I = $BetterAuthId.create("BetterAuthError")

/**
 * Which call into Better Auth failed: starting it, answering an /api/auth request, or looking a session up.
 *
 * @category schemas
 */
export const BetterAuthOperation = LiteralKit(["start", "handle", "session"]).pipe(
  $I.annoteSchema("BetterAuthOperation", {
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
  export type Encoded = "start" | "handle" | "session"
}

/**
 * What is wrong with the sign-in secret in production: not set, or shorter than 32 characters.
 *
 * @category schemas
 */
export const BetterAuthConfigProblem = LiteralKit(["missingSecret", "shortSecret"]).pipe(
  $I.annoteSchema("BetterAuthConfigProblem", {
    description: `The secret is not set, or is shorter than ${minimumSecretLength} characters`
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
  export type Encoded = "missingSecret" | "shortSecret"
}

/**
 * A call into Better Auth threw or rejected. `operation` names which; `cause` keeps what it threw, for the log. A host
 * ends it as a server error: nothing a person sent can cause it.
 *
 * @category errors
 */
export class BetterAuthError extends S.TaggedError<BetterAuthError, { readonly brand: unique symbol }>(
  $I`BetterAuthError`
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
  $I.annoteError<BetterAuthError>("BetterAuthError", { description: "A call into Better Auth failed" })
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
 * The settings cannot sign sessions safely: in production the secret is missing or shorter than 32 characters.
 * Sessions signed with a guessable key could be forged, so the service does not start.
 *
 * @category errors
 */
export class BetterAuthConfigError extends S.TaggedError<BetterAuthConfigError, { readonly brand: unique symbol }>(
  $I`BetterAuthConfigError`
)(
  "BetterAuthConfigError",
  {
    problem: BetterAuthConfigProblem.pipe(
      S.annotateKey({ description: `The secret is not set, or is shorter than ${minimumSecretLength} characters` })
    )
  },
  $I.annoteError<BetterAuthConfigError>("BetterAuthConfigError", {
    description: "The sign-in secret is missing or too short in production"
  })
) {
  /** What is wrong and how to fix it, in one sentence for whoever deploys. */
  override get message(): string {
    return (
      `BETTER_AUTH_SECRET is ${BetterAuthConfigProblem.match(this.problem, {
        missingSecret: () => "not set",
        shortSecret: () => `shorter than ${minimumSecretLength} characters`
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
