/**
 * Pass the deployment's public resource IDs from Alchemy's stage output to the hosted trial readback.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { integrationSiteWorker, turnstileTestKeys } from "@inventory/access-host/IntegrationStage"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

const resourceId = S.String.check(S.isPattern(/^[a-zA-Z0-9_-]{1,128}$/))
/** The public identifiers and URL of the deployed authentication trial. */
class TrialOutputs extends S.Opaque<TrialOutputs, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Alchemy's deployed stage identifier.
    stage: S.Literal("auth-integration"),
    url: S.URLFromString,
    authSiteWorker: S.Literal(integrationSiteWorker),
    authModelWorker: S.String.check(S.isPattern(/^inventory-modelworker-auth-[a-z0-9-]+$/)),
    authProjectId: resourceId,
    authBranchId: resourceId,
    authParentBranchId: resourceId,
    authHyperdriveId: resourceId,
    authRosterId: resourceId,
    authTurnstileSiteKey: S.Literal(turnstileTestKeys.siteKey)
  }).pipe(
    $I.annotate("TrialOutputs", { description: "Public resource identifiers for the deployed authentication trial" })
  )
) {
  static readonly FromJson = S.fromJsonString(TrialOutputs).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

const invalid = () =>
  CommandFailed.make({ message: "The Alchemy outputs do not identify the expected workers.dev trial." })

// Alchemy's console logger writes its records to stdout, so a redirected `alchemy state read` can carry lines such as
// `[13:32:47.120] INFO: Cloudflare: using environment variables (…)` above the JSON document it prints.
const alchemyLogLine = /^\[\d{2}:\d{2}:\d{2}\.\d{3}\] [A-Z]+:(?: |$)/

/**
 * The JSON document `alchemy state read` printed: from its opening brace to the end. Every line above it must be one
 * of Alchemy's own log records; anything else leaves the output unread.
 *
 * @category rules
 */
export const stateDocument = (text: string): O.Option<string> => {
  const lines = Str.split(text, "\n")
  return A.findFirstIndex(lines, Str.startsWith("{")).pipe(
    O.filter((start) => A.every(A.take(lines, start), (line) => alchemyLogLine.test(line))),
    O.map((start) => A.join(A.drop(lines, start), "\n"))
  )
}

/**
 * Select single-line identifiers from the stage output, on the pinned site Worker and its workers.dev origin.
 *
 * @category programs
 */
export const trialOutputLines = Effect.fn("auth.trialOutputLines")(function* (input: {
  readonly json: string
}): Effect.fn.Return<ReadonlyArray<string>, CommandFailed> {
  const document = stateDocument(input.json)
  if (O.isNone(document)) return yield* invalid()
  const outputs = yield* TrialOutputs.FromJson.decodeUnknownEffect(document.value).pipe(Effect.mapError(invalid))
  const { url, authSiteWorker } = outputs
  const [site] = Str.split(url.hostname, ".")
  if (
    !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/$/.test(url.href) ||
    site !== authSiteWorker ||
    outputs.authBranchId === outputs.authParentBranchId
  )
    return yield* invalid()
  return [
    `AUTH_INTEGRATION_SITE_WORKER=${authSiteWorker}`,
    `AUTH_INTEGRATION_MODEL_WORKER=${outputs.authModelWorker}`,
    `AUTH_INTEGRATION_TURNSTILE_HOST=${url.hostname}`,
    `AUTH_INTEGRATION_PROJECT_ID=${outputs.authProjectId}`,
    `AUTH_INTEGRATION_BRANCH_ID=${outputs.authBranchId}`,
    `AUTH_INTEGRATION_PARENT_ID=${outputs.authParentBranchId}`,
    `AUTH_INTEGRATION_HYPERDRIVE_ID=${outputs.authHyperdriveId}`,
    `AUTH_INTEGRATION_ROSTER_ID=${outputs.authRosterId}`,
    `AUTH_INTEGRATION_TURNSTILE_SITE_KEY=${outputs.authTurnstileSiteKey}`
  ]
})

/**
 * Read the public stage output saved by the Alchemy state command.
 *
 * @category commands
 */
export const authTrialOutputsCommand = Command.make(
  "trial-outputs",
  {
    file: Flag.String("file").pipe(
      Flag.withDescription("JSON from alchemy state read inventory/auth-integration/output")
    )
  },
  Effect.fnUntraced(function* ({ file }): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const json = yield* fs.readFileString(file).pipe(Effect.mapError(invalid))
    const lines = yield* trialOutputLines({ json })
    for (const line of lines) yield* Console.log(line)
  })
).pipe(
  Command.withDescription("Read the authentication trial's identifiers from the deployed Alchemy stage"),
  example({
    words: "--file trial.json",
    does: "Emits the verified host and public IDs for the trial's readback"
  })
)
