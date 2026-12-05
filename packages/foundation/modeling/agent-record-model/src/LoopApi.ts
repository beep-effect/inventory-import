/**
 * The agent loop's own door into the private bucket: it keeps a replay candidate once under the key the Worker gives
 * it, lists one repository's candidates and reads one back. Only the loop's credential opens it, and it reaches
 * nothing outside `loop/`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"

import { PutResult } from "./CandidateStore.ts"
import { RepositoryName } from "./Common.schema.ts"
import { ObjectKey } from "./Evidence.schema.ts"
import { ReplayCandidate } from "./ReplayCandidate.schema.ts"

const errors = [HttpApiError.Unauthorized, HttpApiError.InternalServerError] as const

/**
 * The loop's endpoints: put a candidate once, list a repository's keys, read one candidate.
 *
 * @category services
 */
export const loopGroup = HttpApiGroup.make("loop").add(
  HttpApiEndpoint.put("put", "/loop/candidate", { payload: ReplayCandidate, success: PutResult, error: errors }),
  HttpApiEndpoint.get("keys", "/loop/candidates", {
    query: { repository: RepositoryName },
    success: S.Array(ObjectKey),
    error: errors
  }),
  HttpApiEndpoint.get("get", "/loop/candidate", {
    query: { key: ObjectKey },
    success: ReplayCandidate,
    error: [...errors, HttpApiError.NotFound, HttpApiError.BadRequest]
  })
)
