/**
 * The remote-extraction policies, their layers, and the guard that consults them.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { LangExtractError } from "../Extraction/Extraction.errors.ts"
import type { LangExtractRequest } from "../Extraction/ExtractionModel.schema.ts"
import type { LangExtractRemotePolicyShape } from "./ServiceService.ts"
import { LangExtractRemotePolicy } from "./ServiceService.ts"

const allowRemoteExtraction: LangExtractRemotePolicyShape["allowRemoteExtraction"] = () => Effect.succeed(true)

/**
 * Policy instance that permits remote LangExtract generation.
 *
 * **Example** (Permit every request)
 *
 * ```ts
 * import { allowRemoteExtractionPolicy } from "@beep/langextract/Service/ServicePolicy"
 *
 * typeof allowRemoteExtractionPolicy.allowRemoteExtraction // => "function"
 * ```
 *
 * @category constants
 */
export const allowRemoteExtractionPolicy = LangExtractRemotePolicy.of({ allowRemoteExtraction })

/**
 * Layer that permits remote LangExtract generation.
 *
 * **Example** (Provide the permissive policy)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { allowRemoteExtractionPolicyLayer } from "@beep/langextract/Service/ServicePolicy"
 *
 * Layer.isLayer(allowRemoteExtractionPolicyLayer) // => true
 * ```
 *
 * @category layers
 */
export const allowRemoteExtractionPolicyLayer = Layer.succeed(LangExtractRemotePolicy, allowRemoteExtractionPolicy)

/**
 * Config-driven policy layer: `BEEP_LANGEXTRACT_ALLOW_REMOTE=true` is required before request text may be sent to
 * the injected language model.
 *
 * **Example** (Read the policy from config)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { remoteExtractionPolicyFromConfig } from "@beep/langextract/Service/ServicePolicy"
 *
 * Layer.isLayer(remoteExtractionPolicyFromConfig) // => true
 * ```
 *
 * @category layers
 */
export const remoteExtractionPolicyFromConfig = Layer.effect(
  LangExtractRemotePolicy,
  Effect.gen(function* () {
    const allowRemote = yield* Config.Boolean("BEEP_LANGEXTRACT_ALLOW_REMOTE").pipe(Config.withDefault(false))
    const allowRemoteExtraction: LangExtractRemotePolicyShape["allowRemoteExtraction"] = () =>
      Effect.succeed(allowRemote)
    return LangExtractRemotePolicy.of({ allowRemoteExtraction })
  })
)

const policyAllows = Effect.fnUntraced(function* (options: {
  readonly policy: O.Option<LangExtractRemotePolicyShape>
  readonly request: LangExtractRequest
}): Effect.fn.Return<boolean> {
  return yield* options.policy.pipe(
    O.match({
      onNone: () => Effect.succeed(false),
      onSome: (remotePolicy) => remotePolicy.allowRemoteExtraction(options.request)
    })
  )
})

/**
 * Fails closed unless the optional remote policy explicitly allows a request.
 *
 * **Details**
 *
 * An absent policy denies extraction: the guard reads `false` when the `Option` is `none`, and fails with a sanitized
 * `RemotePolicyDenied` error instead of letting request text reach a remote provider.
 *
 * @category programs
 */
export const ensureRemoteExtractionAllowed: {
  /**
   * Data-last: the request first, giving a guard over the optional policy.
   *
   * **Example** (Guard a request in a pipe)
   *
   * ```ts
   * import type { LangExtractRequest } from "@beep/langextract/Extraction/ExtractionModel"
   * import { ensureRemoteExtractionAllowed } from "@beep/langextract/Service/ServicePolicy"
   *
   * const guard = (request: LangExtractRequest) => ensureRemoteExtractionAllowed(request)
   * typeof guard // => "function"
   * ```
   */
  (
    request: LangExtractRequest
  ): (policy: O.Option<LangExtractRemotePolicyShape>) => Effect.Effect<void, LangExtractError>
  /**
   * Data-first: the optional policy and the request in one call.
   *
   * **Example** (Deny when no policy is present)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import type { LangExtractRequest } from "@beep/langextract/Extraction/ExtractionModel"
   * import { ensureRemoteExtractionAllowed } from "@beep/langextract/Service/ServicePolicy"
   *
   * const authorize = (request: LangExtractRequest) => ensureRemoteExtractionAllowed(O.none(), request)
   * typeof authorize // => "function"
   * ```
   */
  (policy: O.Option<LangExtractRemotePolicyShape>, request: LangExtractRequest): Effect.Effect<void, LangExtractError>
} = dual(
  2,
  Effect.fn("LangExtractService.ensureRemoteExtractionAllowed")(function* (
    policy: O.Option<LangExtractRemotePolicyShape>,
    request: LangExtractRequest
  ): Effect.fn.Return<void, LangExtractError> {
    const allowed = yield* policyAllows({ policy, request })
    if (!allowed) {
      return yield* LangExtractError.fromReason("RemotePolicyDenied", {
        details: { captureTextDigest: request.source.textDigest },
        message: "Remote LangExtract generation denied by policy."
      })
    }
  })
)
