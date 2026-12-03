/**
 * A revoked digest must cease authorizing new writes immediately.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as Redacted from "effect/Redacted"
import type * as HttpApiError from "effect/http-api/HttpApiError"

import type { Sha256 } from "@beep/agent-record-model/Common"
import type { Enrollment } from "@beep/agent-record-model/Evidence"
import type { EvidenceFile, RunName } from "@beep/agent-record-model/Ingest"

/** A credential is revealed only at the transport and digest boundaries. */
export interface WriterTokensShape {
  readonly issue: (input: {
    readonly credential: Redacted.Redacted<string>
    readonly enrollment: Enrollment
  }) => Effect.Effect<Redacted.Redacted<string>, HttpApiError.Unauthorized | HttpApiError.InternalServerError>
  readonly revoke: (input: {
    readonly credential: Redacted.Redacted<string>
    readonly digest: Sha256
  }) => Effect.Effect<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError>
  readonly identify: (
    credential: Redacted.Redacted<string>
  ) => Effect.Effect<Enrollment, HttpApiError.Unauthorized | HttpApiError.InternalServerError>
  readonly append: (input: {
    readonly credential: Redacted.Redacted<string>
    readonly run: RunName
    readonly file: EvidenceFile
    readonly bytes: Uint8Array
  }) => Effect.Effect<void, HttpApiError.Unauthorized | HttpApiError.InternalServerError | HttpApiError.Conflict>
}

/** The administrative and writer capabilities over one bucket. */
export class WriterTokens extends Context.Service<WriterTokens, WriterTokensShape>()(
  "@beep/agent-record-ingest/WriterTokens.service/WriterTokens"
) {}
