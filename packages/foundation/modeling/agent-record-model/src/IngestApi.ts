/**
 * The writer supplies only the run and file at the ingest boundary.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"

import { Sha256 } from "./Common.schema.ts"
import { eraseGroup } from "./EraseApi.ts"
import { Enrollment } from "./Evidence.schema.ts"
import { EvidenceFile, RunName, WriterToken } from "./Ingest.schema.ts"
import { loopGroup } from "./LoopApi.ts"
import { rebuildGroup } from "./RebuildApi.ts"
import { witnessReadGroup } from "./WitnessReadApi.ts"

const errors = [HttpApiError.Unauthorized, HttpApiError.InternalServerError] as const
const location = { params: { run: RunName }, query: { file: EvidenceFile } }

/**
 * Writer token management, evidence ingestion, rebuild, erasure, and Witness reads.
 *
 * @category models
 */
export class IngestApi extends HttpApi.make("agentRecord").add(
  HttpApiGroup.make("ingest").add(
    HttpApiEndpoint.post("issue", "/writers", {
      payload: Enrollment,
      success: WriterToken.pipe(HttpApiSchema.asText()),
      error: errors
    }),
    HttpApiEndpoint.delete("revoke", "/writers/:digest", { params: { digest: Sha256 }, error: errors }),
    HttpApiEndpoint.put("append", "/runs/:run", {
      ...location,
      payload: S.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
      error: [...errors, HttpApiError.Conflict]
    }),
    HttpApiEndpoint.delete("denyErase", "/runs/:run", { ...location, error: [...errors, HttpApiError.Forbidden] })
  ),
  rebuildGroup,
  eraseGroup,
  witnessReadGroup,
  loopGroup
) {}
