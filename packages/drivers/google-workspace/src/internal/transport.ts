/**
 * The {@link transport} bounds retries and disables tracing for Drive and Docs reads.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"

import * as Credentials from "@distilled.cloud/gcp/Credentials"
import * as Errors from "@distilled.cloud/gcp/Errors"
import * as Retry from "@distilled.cloud/gcp/Retry"
import * as Docs from "@distilled.cloud/gcp/docs_v1"
import * as Drive from "@distilled.cloud/gcp/drive_v3"

import { ReadFailed } from "../Workspace.errors.ts"

/** Retry the page from its last acknowledged position.
 * @see {@link malformed} for invalid data that does not warrant a retry
 * @category constants
 */
export const uncertain = ReadFailed.make({ scopeMismatch: false, retryable: true })
/** A required response field was invalid.
 * @see {@link uncertain} for a failure that permits replay
 * @category constants
 */
export const malformed = ReadFailed.make({ scopeMismatch: false, retryable: false })

const denied = S.is(
  S.Struct({
    error: S.Struct({
      errors: S.NonEmptyArray(
        // literal-case: Drive returns these access-denial reasons verbatim.
        S.Struct({ reason: S.Literals(["insufficientFilePermissions", "forbidden", "appNotAuthorizedToFile"]) })
      )
    })
  })
)
const invalid = S.is(
  // literal-case: Google names the rejected query parameter pageToken.
  S.Struct({ error: S.Struct({ errors: S.NonEmptyArray(S.Struct({ location: S.Literal("pageToken") })) }) })
)

/** Distinguish access refusals from quota and authentication failures.
 * @category predicates
 */
export const inaccessible = (e: unknown) =>
  e instanceof Drive.NotFound ||
  e instanceof Docs.NotFound ||
  e instanceof Errors.NotFound ||
  ((e instanceof Drive.Forbidden || e instanceof Docs.Forbidden || e instanceof Errors.Forbidden) && denied(e.body))
/** Only a rejected page position warrants a fresh listing.
 * @category predicates
 */
export const expired = (e: unknown) =>
  (e instanceof Errors.UnknownGCPError && e.status === 410) ||
  ((e instanceof Errors.BadRequest || e instanceof Drive.BadRequest) && invalid(e.body))

/** MIME type of native Google Docs.
 * @category constants
 */
export const docType = "application/vnd.google-apps.document"
const metadata = "id,mimeType,parents,trashed,driveId"
/** Bind Distilled reads to the injected HTTP client with one retry policy.
 * @category constructors
 */
export const transport = (client: HttpClient.HttpClient) => {
  const bounded = HttpClient.retryTransient(client, {
    times: 2,
    retryOn: "errors-and-responses",
    schedule: Schedule.spaced("250 millis").pipe(Schedule.while(HttpClient.retryAfterAtMost("30 seconds")))
  })
  const run = <T, E>(operation: Effect.Effect<T, E, Drive.GcpOpContext>) =>
    operation.pipe(
      Retry.none,
      Effect.provideService(Credentials.Credentials, Effect.succeed({ accessToken: Redacted.make("offline-fixture") })),
      Effect.provideService(HttpClient.HttpClient, bounded),
      Effect.withTracerEnabled(false)
    )
  return {
    start: run(Drive.getStartPageTokenChanges({})),
    folder: (fileId: string) => run(Drive.getFiles({ fileId, fields: "id,mimeType,trashed,driveId" })),
    file: (fileId: string) =>
      run(Drive.getFiles({ fileId, fields: metadata + ",version,webViewLink,permissions(id,type,role)" })),
    body: (documentId: string) =>
      run(
        Docs.getDocuments({ documentId, includeTabsContent: true, suggestionsViewMode: "PREVIEW_WITHOUT_SUGGESTIONS" })
      ),
    list: ({ folder, pageToken }: { readonly folder: string; readonly pageToken: string | undefined }) =>
      run(
        Drive.listFiles({
          pageToken,
          spaces: "drive",
          corpora: "user",
          q: "'" + folder + "' in parents and trashed = false and mimeType = '" + docType + "'",
          fields: "nextPageToken,incompleteSearch,files(" + metadata + ")"
        })
      ),
    changes: (pageToken: string) =>
      run(
        Drive.listChanges({
          pageToken,
          includeRemoved: true,
          spaces: "drive",
          fields: "nextPageToken,newStartPageToken,changes(fileId,removed,file(" + metadata + "))"
        })
      )
  }
}
