/**
 * Inspect outstanding cleanup work from one atomic snapshot of the target's record journal.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt } from "@beep/cli-help/Mount"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CleanupReport, requestCleanup } from "./CleanupControl.task.ts"
import type { RecordJournalError } from "./RecordJournal.service.ts"
import { RecordJournal } from "./RecordJournal.service.ts"
import { currentRecords, openRequests } from "./RecordList.rules.ts"
import { RecordList, Target } from "./Target.schema.ts"

const { example } = examplesAt("bun run beep map")
const JournalReportFromJson = S.fromJsonString(
  S.Struct({
    target: Target.fields.id,
    pending: S.Array(RecordList.entry.cases.Pending).pipe(
      S.annotateKey({ description: "Writes with an unknown outcome" })
    ),
    confirmed: S.Array(RecordList.entry.cases.Confirmed).pipe(
      S.annotateKey({ description: "Last confirmed versions to compare with the server before deletion" })
    )
  })
).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

const inspect = Command.make(
  "inspect",
  { target: Flag.String("target").pipe(Flag.withDescription("Path to the target that owns the journal")) },
  Effect.fn("Map.inspectCleanup")(function* ({
    target
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | RecordJournalError,
    FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const data = yield* fs.readFileString(target)
    const policy = yield* Target.FromJson.decodeEffect(data).pipe(Effect.mapError(() => "Invalid target file"))
    const journal = yield* RecordJournal.inspect(policy)
    const report = yield* JournalReportFromJson.encodeEffect({
      target: journal.target,
      pending: A.sortWith(HashMap.values(openRequests(journal)), (entry) => entry.requestId, Order.String),
      confirmed: A.sortWith(HashMap.values(currentRecords(journal)), (entry) => entry.id, Order.String)
    })
    yield* Console.log(report)
  })
).pipe(
  Command.withDescription("List pending requests and last confirmed versions from the local journal."),
  example({
    words: "--target <file>",
    does: "Shows what the journal owner still needs to reconcile"
  })
)

/** Run cleanup in the signed-in owner or inspect the local journal.
 * @category programs
 */
export const cleanupCommand = Command.make(
  "cleanup",
  { target: Flag.String("target").pipe(Flag.withDescription("Target used by the signed-in capture owner")) },
  Effect.fn("Map.cleanupCommand")(function* ({
    target
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | RecordJournalError,
    FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const data = yield* fs.readFileString(target)
    const policy = yield* Target.FromJson.decodeEffect(data).pipe(Effect.mapError(() => "Invalid target file"))
    const report = yield* Effect.scoped(requestCleanup(policy))
    const encoded = yield* CleanupReport.FromJson.encodeEffect(report)
    yield* Console.log(encoded)
  })
).pipe(
  Command.withDescription("Reconcile records from the target's exclusive capture session"),
  example({ words: "--target <file>", does: "Asks the signed-in owner to remove unchanged journaled records" }),
  example({ words: "inspect --help", does: "Explains the local journal report" }),
  Command.withSubcommands([inspect])
)
