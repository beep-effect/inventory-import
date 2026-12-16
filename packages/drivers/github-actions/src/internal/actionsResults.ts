/**
 * Where the runner's results backend is and how to reach it: the two variables a `uses:` step receives, the run and
 * job identifiers in the runtime token's scope, and the detail a consumer reports when either variable is missing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ActionEnvironmentShape } from "../ActionEnvironment.service.ts"
import { $I } from "./identity.ts"
import { payloadOf } from "./jwt.ts"

/**
 * The run and job identifiers the artifact protocol scopes every call to.
 *
 * **Example** (Validate backend identifiers)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { BackendIds } from "./actionsResults.ts"
 *
 * S.is(BackendIds)({ workflowRunBackendId: "run-1", workflowJobRunBackendId: "job-1" }) // => true
 * ```
 *
 * @see {@link BackendIds.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BackendIds extends S.Opaque<BackendIds, { readonly brand: unique symbol }>()(
  S.Struct({
    workflowRunBackendId: S.String.pipe(S.annotateKey({ description: "The workflow run's backend identifier." })),
    workflowJobRunBackendId: S.String.pipe(S.annotateKey({ description: "The workflow job run's backend identifier." }))
  }).pipe(
    $I.annotate("BackendIds", {
      description: "The run and job identifiers the artifact protocol scopes every call to."
    })
  )
) {}

export declare namespace BackendIds {
  /**
   * {@link BackendIds} as it is encoded.
   *
   * @see {@link BackendIds} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly workflowRunBackendId: string
    readonly workflowJobRunBackendId: string
  }
}

/**
 * Where the results backend is and how to talk to it.
 *
 * **Example** (Validate results backend coordinates)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * import { BackendIds, ResultsBackend } from "./actionsResults.ts"
 *
 * S.is(ResultsBackend)({
 *   baseUrl: "https://results.example/",
 *   token: Redacted.make("example token"),
 *   backendIds: Result.succeed(BackendIds.make({ workflowRunBackendId: "run-1", workflowJobRunBackendId: "job-1" }))
 * })
 * // => true
 * ```
 *
 * @see {@link ResultsBackend.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ResultsBackend extends S.Opaque<ResultsBackend, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Always ends in `/`, so a caller composes paths by concatenation. */
    baseUrl: S.String.pipe(
      S.annotateKey({
        description: "The results backend URL, normalized by resultsBackend to end in a slash."
      })
    ),
    /**
     * The runtime token.
     *
     * **Details**
     *
     * Wrapped on the way in, not unwrapped on the way out: it arrives from the environment as plaintext, and
     * `HttpClientRequest.bearerToken` accepts a `Redacted` directly, so this package's declassification seam is never
     * involved and `Redacted.value` is never called.
     */
    token: S.Redacted(S.String).pipe(
      S.annotateKey({
        description: "The runner's runtime token, preserved as a redacted value."
      })
    ),
    /**
     * The backend ids, or why they could not be read.
     *
     * **Details**
     *
     * A `Result` rather than a failure, because only the artifact protocol needs them: a runtime token with no
     * `Actions.Results` scope must not stop a cache save that never looks at one.
     */
    backendIds: S.Result(BackendIds, S.String).pipe(
      S.annotateKey({
        description: "Artifact backend identifiers, or why they could not be read."
      })
    )
  }).pipe(
    $I.annotate("ResultsBackend", {
      description: "Where the results backend is and how to talk to it."
    })
  )
) {}

export declare namespace ResultsBackend {
  /**
   * {@link ResultsBackend} as it is encoded.
   *
   * @see {@link ResultsBackend} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly baseUrl: string
    readonly token: Redacted.Redacted<string>
    readonly backendIds: Result.Result<BackendIds.Encoded, string>
  }
}

/**
 * The variable naming the backend. Absent outside a `uses:` step.
 *
 * **Example** (Read the results URL variable name)
 *
 * ```ts
 * import { RESULTS_URL } from "./actionsResults.ts"
 *
 * RESULTS_URL // => "ACTIONS_RESULTS_URL"
 * ```
 *
 * @category constants
 */
export const RESULTS_URL = "ACTIONS_RESULTS_URL"

/**
 * The variable holding the run-scoped credential. Absent outside a `uses:` step.
 *
 * **Example** (Read the runtime token variable name)
 *
 * ```ts
 * import { RUNTIME_TOKEN } from "./actionsResults.ts"
 *
 * RUNTIME_TOKEN // => "ACTIONS_RUNTIME_TOKEN"
 * ```
 *
 * @category constants
 */
export const RUNTIME_TOKEN = "ACTIONS_RUNTIME_TOKEN"

/**
 * The misconfiguration detail every results-backend consumer reports when {@link resultsBackend} fails: it names the
 * missing variable, and says why it is missing, the single most common misuse of these services.
 *
 * @category formatting
 */
export const misconfiguredDetail: {
  /**
   * Data-first: the missing variable and the service that needed it.
   *
   * **Example** (Explain a missing results URL)
   *
   * ```ts
   * import { misconfiguredDetail, RESULTS_URL } from "./actionsResults.ts"
   *
   * misconfiguredDetail(RESULTS_URL, "cache")
   * // => "ACTIONS_RESULTS_URL is not set — the cache is only reachable from a `uses:` step, never from `run:`"
   * ```
   */
  (variable: string, service: string): string
  /**
   * Data-last: the service, giving a function of the missing variable.
   *
   * **Example** (Explain a missing runtime token in a pipe)
   *
   * ```ts
   * import { misconfiguredDetail, RUNTIME_TOKEN } from "./actionsResults.ts"
   *
   * misconfiguredDetail("artifact service")(RUNTIME_TOKEN)
   * // => "ACTIONS_RUNTIME_TOKEN is not set — the artifact service is only reachable from a `uses:` step, never from `run:`"
   * ```
   */
  (service: string): (variable: string) => string
} = dual(
  2,
  (variable: string, service: string): string =>
    `${variable} is not set — the ${service} is only reachable from a \`uses:\` step, never from \`run:\``
)

const resultsScopeIds = (entry: string): Result.Result<BackendIds, string> => {
  const parts = Str.split(entry, ":")
  return O.match(
    O.all({ run: A.get(parts, 1), job: A.get(parts, 2) }).pipe(
      O.filter(({ job, run }) => A.length(parts) === 3 && Str.isNonEmpty(run) && Str.isNonEmpty(job))
    ),
    {
      onNone: () => Result.fail(`the runtime token's Actions.Results scope is malformed: "${entry}"`),
      onSome: ({ job, run }) =>
        Result.succeed(BackendIds.make({ workflowRunBackendId: run, workflowJobRunBackendId: job }))
    }
  )
}

const scopeIds = (scope: string): Result.Result<BackendIds, string> =>
  O.match(
    A.findFirst(
      Str.split(scope, " "),
      (entry) => Str.startsWith("Actions.Results:")(entry) || entry === "Actions.Results"
    ),
    {
      onNone: () => Result.fail("the runtime token carries no `Actions.Results` scope"),
      onSome: resultsScopeIds
    }
  )

/**
 * The run and job ids the artifact protocol needs, from the runtime token's `scp` claim.
 *
 * **Details**
 *
 * The scope is space-separated and the interesting entry is `Actions.Results:<run>:<job>`. Exported so its own
 * failures are tested directly rather than through four RPC round trips.
 *
 * **Example** (Read artifact backend scope)
 *
 * ```ts
 * import * as Base64Url from "effect/encoding/Base64Url"
 * import * as Result from "effect/Result"
 *
 * import { backendIdsFrom } from "./actionsResults.ts"
 *
 * const claims = Base64Url.encode(new TextEncoder().encode('{"scp":"Actions.Results:run1:job1"}'))
 * Result.isSuccess(backendIdsFrom(`e30.${claims}.signature`)) // => true
 * ```
 *
 * @category converting
 */
export const backendIdsFrom = (token: string): Result.Result<BackendIds, string> =>
  Result.match(payloadOf(token), {
    onFailure: (failure) => Result.fail(`the runtime token is not a readable JWT: ${failure.detail}`),
    onSuccess: (claims) => {
      const scope = P.hasProperty(claims, "scp") ? claims.scp : undefined
      return P.isString(scope) ? scopeIds(scope) : Result.fail("the runtime token carries no `scp` claim")
    }
  })

/**
 * Read the results-backend coordinates from the runner environment.
 *
 * **Details**
 *
 * Fails with the name of whichever variable is missing. Both are injected only into `uses:` steps, so their absence
 * is the single most common way one of these three services is misused, and a caller that reads the name can say so.
 *
 * Takes the environment shape, not the service: the layer resolves `ActionEnvironment` once at construction and
 * every member's `R` stays `never`. The variables themselves are read per call, because resolving them at
 * construction would make merely composing the layer fail outside Actions, including for an action that never
 * touches the cache.
 *
 * **Gotchas**
 *
 * This shared cache, artifact and blob-cache coordinate reader stays free of Azure SDK imports so light consumers
 * cannot acquire a blob client through a helper. JWT scope claims only scope requests; they authorize nothing, so
 * this reader deliberately does not verify signatures.
 *
 * **Example** (Compose a results backend lookup)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
 *
 * import { resultsBackend } from "./actionsResults.ts"
 *
 * const program = Effect.flatMap(ActionEnvironment, resultsBackend)
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export const resultsBackend = Effect.fn("resultsBackend")(function* (
  env: ActionEnvironmentShape
): Effect.fn.Return<ResultsBackend, string> {
  const url = yield* env.getOptional(RESULTS_URL)
  const token = yield* env.getOptional(RUNTIME_TOKEN)
  if (O.isNone(url)) {
    return yield* Effect.fail(RESULTS_URL)
  }
  if (O.isNone(token)) {
    return yield* Effect.fail(RUNTIME_TOKEN)
  }
  return ResultsBackend.make({
    baseUrl: Str.endsWith("/")(url.value) ? url.value : `${url.value}/`,
    token: Redacted.make(token.value),
    backendIds: backendIdsFrom(token.value)
  })
})
