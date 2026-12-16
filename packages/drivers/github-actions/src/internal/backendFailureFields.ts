/**
 * The fields every failure of the Actions results backend carries, shared by the cache's and the artifact store's
 * errors.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * The status, detail and cause a results-backend failure records beside its reason.
 *
 * **When to use**
 *
 * Spread into the fields of an error raised by a service that speaks the results backend's Twirp protocol, so the
 * cache and the artifact store describe a failed exchange the same way.
 *
 * **Example** (Read the shared field names)
 *
 * ```ts
 * import * as R from "effect/Record"
 *
 * import { backendFailureFields } from "./backendFailureFields.ts"
 *
 * R.keys(backendFailureFields) // => ["status", "detail", "cause"]
 * ```
 *
 * @category models
 */
export const backendFailureFields = {
  status: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The HTTP status, when the backend answered." })),
  detail: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "What went wrong, when the reason alone does not say." })
  ),
  cause: S.optionalKey(S.Defect()).pipe(
    S.annotateKey({ description: "The underlying failure, preserved structurally." })
  )
}
