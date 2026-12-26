/**
 * How the knowledge CLI asks for a grant when it has none: the OAuth device flow, whose approval a person gives in
 * their own browser. The one thing not to break: the device code and the token stay redacted in this process, so
 * neither is printed, logged or written, and the grant ends with the run that asked for it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Invariant } from "@inventory/kernel/Invariant"
import type { KnowledgeScope } from "@inventory/knowledge-contract/values/KnowledgeScope.value"

import { $I } from "./identity.ts"

/** The RFC 8628 grant the token endpoint exchanges a device code under. */
const deviceGrantType = "urn:ietf:params:oauth:grant-type:device_code"

/**
 * Why asking for a grant ended without one.
 *
 * @see {@link SignInEnd.Encoded} for the words.
 * @category models
 */
export const SignInEnd = LiteralKit(["NoConnection", "NotOffered", "Denied", "Expired", "Unreadable"]).pipe(
  $I.annotate("SignInEnd", { description: "Why asking for a grant ended without one." })
)
export type SignInEnd = typeof SignInEnd.Type
export declare namespace SignInEnd {
  /**
   * The encoded form of SignInEnd.
   *
   * @see {@link SignInEnd} for the sentence each one ends with.
   * @category models
   */
  export type Encoded = "NoConnection" | "NotOffered" | "Denied" | "Expired" | "Unreadable"
}

/**
 * Asking for a grant ended without one
 *
 * **Details**
 *
 * Nothing was proposed or read.
 *
 * @see {@link KnowledgeNotGranted.Encoded} for the failure on the wire.
 * @category errors
 */
export class KnowledgeNotGranted extends S.TaggedError<KnowledgeNotGranted, { readonly brand: unique symbol }>(
  $I.id("KnowledgeNotGranted")
)(
  "KnowledgeNotGranted",
  { end: SignInEnd.annotateKey({ description: "Why there is no grant" }) },
  { description: "Asking for a grant ended without one" }
) {
  /** Encode the public failure without the device request or token. */
  static readonly encodeEffect = S.encodeEffect(this)

  /** What happened, and what to do next. */
  override get message(): string {
    return SignInEnd.match(this.end, {
      NoConnection: () => "Not sent: no connection.",
      NotOffered: () =>
        "Not sent: the site gave no device code. Check that KNOWLEDGE_CLIENT is the registered client's id and that KNOWLEDGE_SITE is the knowledge site.",
      Denied: () => "Not sent: Benjamin denied the request. Ask him why before you ask for another grant.",
      Expired: () =>
        "Not sent: the code expired before it was approved. Run the command again when Benjamin is there to approve it.",
      Unreadable: () =>
        "Not sent: the site's answer to the sign-in could not be read. Run the command again; if it repeats, tell Benjamin."
    })
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace KnowledgeNotGranted {
  /**
   * The encoded form of KnowledgeNotGranted.
   *
   * @see {@link KnowledgeNotGranted} for what the CLI says.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeNotGranted"
    readonly end: SignInEnd.Encoded
  }
}

/** The body that asks the site for a device code. */
class DeviceCodeRequest extends S.Opaque<DeviceCodeRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    client_id: S.String.annotateKey({ description: "The registered client" }),
    scope: S.String.annotateKey({ description: "The one scope the run needs" }),
    resource: S.String.annotateKey({ description: "The resource the site grants its scopes on" })
  }).pipe($I.annotate("DeviceCodeRequest", { description: "The body that asks the site for a device code" }))
) {}

/** The site's answer to a request for a device code. */
class DeviceCode extends S.Opaque<DeviceCode, { readonly brand: unique symbol }>()(
  S.Struct({
    device_code: S.RedactedFromValue(S.NonEmptyString).annotateKey({ description: "The secret this run polls with" }),
    // The code is printed on a terminal, so only the characters a user code is made of are read.
    user_code: S.String.check(S.isPattern(/^[A-Za-z0-9-]{4,32}$/)).annotateKey({
      description: "The code Benjamin compares and approves"
    }),
    expires_in: S.Int.check(S.isBetween({ minimum: 1, maximum: 3600 })).annotateKey({
      description: "Seconds the code can be approved for"
    }),
    interval: S.Int.check(S.isBetween({ minimum: 1, maximum: 60 })).annotateKey({
      description: "Seconds to wait between two polls"
    })
  }).pipe($I.annotate("DeviceCode", { description: "The site's answer to a request for a device code" }))
) {}

/** The token endpoint's answer once the code is approved. */
class IssuedGrant extends S.Opaque<IssuedGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    access_token: S.RedactedFromValue(S.NonEmptyString).annotateKey({ description: "The bearer grant" })
  }).pipe($I.annotate("IssuedGrant", { description: "The token endpoint's answer once the code is approved" }))
) {}

// literal-case: RFC 8628 spells the token endpoint's errors this way.
const DeviceError = LiteralKit(["authorization_pending", "slow_down", "access_denied", "expired_token"]).pipe(
  $I.annotate("DeviceError", { description: "Why the token endpoint gave no grant yet, or never will" })
)

/** The token endpoint's answer while there is no grant. */
class RefusedPoll extends S.Opaque<RefusedPoll, { readonly brand: unique symbol }>()(
  S.Struct({ error: DeviceError.annotateKey({ description: "The protocol error" }) }).pipe(
    $I.annotate("RefusedPoll", { description: "The token endpoint's answer while there is no grant" })
  )
) {}

const ended = (end: SignInEnd) => KnowledgeNotGranted.make({ end })

/** The seconds RFC 8628 adds to the wait each time the site answers `slow_down`. */
const slowerBy = 5

/** What the person is told while the run waits: where to approve, the code, and who may do it. */
const approvalLines = (asked: {
  readonly site: URL
  readonly code: DeviceCode
  readonly scope: KnowledgeScope
}): string =>
  A.join(
    [
      "Waiting for Benjamin's approval. Nothing is sent before it.",
      // Built from the site this run was given, never from an address in the answer.
      `  Open   ${asked.site.origin}/device?user_code=${encodeURIComponent(asked.code.user_code)}`,
      `  Code   ${asked.code.user_code}`,
      `  Scope  ${asked.scope}`,
      "Benjamin opens it in his own browser, checks the client and the scope, and approves. An agent never opens it.",
      `The code expires in ${Math.ceil(asked.code.expires_in / 60)} minutes.`
    ],
    "\n"
  )

/**
 * Asks the site for a grant with one scope and waits until the reviewer approves it in their own browser.
 *
 * **Details**
 *
 * The link and the code go to standard error, so standard output keeps the command's answer alone. The run polls at
 * the pace the site gives and stops when the code is approved, denied or expired.
 *
 * **Gotchas**
 *
 * The grant is this run's: it is held in memory, given to the one call that asked for it, and gone when the run ends.
 *
 * @category programs
 */
export const askForGrant = Effect.fn("KnowledgeCli.askForGrant")(function* (asked: {
  readonly site: URL
  readonly clientId: string
  readonly scope: KnowledgeScope
}): Effect.fn.Return<Redacted.Redacted<string>, KnowledgeNotGranted, HttpClient.HttpClient> {
  const client = yield* HttpClient.HttpClient
  const { origin } = asked.site
  const resource = `${origin}/mcp`
  const execute = (request: HttpClientRequest.HttpClientRequest) =>
    client
      .execute(request.pipe(HttpClientRequest.setHeader("origin", origin), HttpClientRequest.acceptJson))
      .pipe(Effect.mapError(() => ended("NoConnection")))

  const request = yield* HttpClientRequest.post(`${origin}/api/auth/device/code`).pipe(
    HttpClientRequest.schemaBodyJson(DeviceCodeRequest)(
      DeviceCodeRequest.make({ client_id: asked.clientId, scope: asked.scope, resource })
    ),
    Effect.catchTag("HttpBodyError", () =>
      Effect.die(Invariant.make({ message: "The device code request did not encode as JSON" }))
    )
  )
  const answer = yield* execute(request)
  if (answer.status >= 300) return yield* ended("NotOffered")
  const code = yield* HttpClientResponse.schemaBodyJson(DeviceCode)(answer).pipe(
    Effect.mapError(() => ended("Unreadable"))
  )
  yield* Console.error(approvalLines({ site: asked.site, code, scope: asked.scope }))

  const poll = HttpClientRequest.post(`${origin}/api/auth/oauth2/token`).pipe(
    HttpClientRequest.bodyUrlParams({
      grant_type: deviceGrantType,
      device_code: Redacted.value(code.device_code),
      client_id: asked.clientId,
      resource
    })
  )
  const waited = Effect.fnUntraced(function* (
    seconds: number
  ): Effect.fn.Return<Redacted.Redacted<string>, KnowledgeNotGranted> {
    yield* Effect.sleep(Duration.seconds(seconds))
    const polled = yield* execute(poll)
    if (polled.status < 300) {
      const issued = yield* HttpClientResponse.schemaBodyJson(IssuedGrant)(polled).pipe(
        Effect.mapError(() => ended("Unreadable"))
      )
      return issued.access_token
    }
    const refused = yield* HttpClientResponse.schemaBodyJson(RefusedPoll)(polled).pipe(
      Effect.mapError(() => ended("Unreadable"))
    )
    return yield* DeviceError.match(refused.error, {
      authorization_pending: () => waited(seconds),
      slow_down: () => waited(seconds + slowerBy),
      access_denied: () => Effect.fail(ended("Denied")),
      expired_token: () => Effect.fail(ended("Expired"))
    })
  })
  return yield* waited(code.interval).pipe(
    Effect.timeoutOption(Duration.seconds(code.expires_in)),
    Effect.flatMap(O.match({ onNone: () => Effect.fail(ended("Expired")), onSome: Effect.succeed }))
  )
})
