/**
 * How Better Auth can fail through this driver: a call into it failed, or the settings cannot sign sessions safely.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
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
 * @see {@link BetterAuthOperation.Encoded} for the input alternatives including `"Start"` and `"Handle"`
 * @category models
 */
export const BetterAuthOperation = LiteralKit(["Start", "Handle", "Session"]).pipe(
  $I.annotate("BetterAuthOperation", {
    description:
      "Starting Better Auth (its database adapter and plugins), answering an /api/auth request, or looking a session up"
  })
)

export type BetterAuthOperation = typeof BetterAuthOperation.Type

export declare namespace BetterAuthOperation {
  /**
   * The driver operation as `Start`, `Handle` or `Session`.
   *
   * @see {@link BetterAuthOperation} for the schema that distinguishes the cases including `"Start"` and `"Handle"`
   * @category models
   */
  export type Encoded = "Start" | "Handle" | "Session"
}

/**
 * The signing secret is missing or shorter than the required minimum length
 *
 * **Details**
 *
 * What is wrong with the sign-in secret in production: not set, or shorter than the signing minimum.
 *
 * @see {@link BetterAuthConfigProblem.Encoded} for the input alternatives `"MissingSecret"` and `"ShortSecret"`
 * @category models
 */
export const BetterAuthConfigProblem = LiteralKit(["MissingSecret", "ShortSecret"]).pipe(
  $I.annotate("BetterAuthConfigProblem", {
    description: "The signing secret is missing or shorter than the required minimum length"
  })
)

export type BetterAuthConfigProblem = typeof BetterAuthConfigProblem.Type

export declare namespace BetterAuthConfigProblem {
  /**
   * The configuration failure as `MissingSecret` or `ShortSecret`.
   *
   * @see {@link BetterAuthConfigProblem} for the schema that distinguishes the cases `"MissingSecret"` and `"ShortSecret"`
   * @category models
   */
  export type Encoded = "MissingSecret" | "ShortSecret"
}

/**
 * A call into Better Auth failed
 *
 * **Details**
 *
 * A call into Better Auth threw or rejected. The {@link BetterAuthOperation} identifies the call and `cause` keeps what it threw, for the log. A host
 * ends it as a server error: nothing a person sent can cause it.
 *
 * @see {@link BetterAuthError.Encoded} for fields such as `_tag` and `operation`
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
) {
  /** Keep the original cause and identify the Better Auth operation that failed. */
  static readonly fromOperationError = (operation: BetterAuthOperation) => (cause: unknown) =>
    BetterAuthError.make({ operation, cause })

  /** Translate failure of the named operation while preserving the Effect error channel. */
  static readonly mapError = (operation: BetterAuthOperation) =>
    Effect.mapError(BetterAuthError.fromOperationError(operation))

  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace BetterAuthError {
  /**
   * The failed driver operation and its serialized cause.
   *
   * @see {@link BetterAuthError} for the schema that checks fields such as `_tag` and `operation`
   * @category models
   */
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
 * @see {@link BetterAuthConfigError.Encoded} for the `_tag` and `problem` fields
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

export declare namespace BetterAuthConfigError {
  /**
   * The reason the production signing configuration was refused.
   *
   * @see {@link BetterAuthConfigError} for the schema that checks the `_tag` and `problem` fields
   * @category models
   */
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
 * was not a web request. These are defects because correct code and deployment rule them out. The driver uses its
 * own defect tag without depending on the kernel. The message names the broken invariant without including values.
 *
 * @see {@link BetterAuthInvariant.Encoded} for the `_tag` and `message` fields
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

export declare namespace BetterAuthInvariant {
  /**
   * The message identifying the driver's broken invariant.
   *
   * @see {@link BetterAuthInvariant} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BetterAuthInvariant"
    readonly message: string
  }
}

/**
 * Typed failure of an effectified `auth.api.*` call from `@alchemy.run/better-auth`.
 *
 * @category errors
 */
export { BetterAuthApiError } from "@alchemy.run/better-auth/Errors"
