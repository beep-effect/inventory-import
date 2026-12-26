/**
 * `agents search`: find messages by their words in the sessions of the store, on this machine and nowhere else.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { AuthorKind } from "@beep/agent-record-model/Message"
import { MessageQuery, MessageSearch, SearchPhrase } from "@beep/agent-record-model/MessageSearch"
import { LocalDateFromString } from "@beep/schema/LocalDate"

import type { EnrollmentUnreadable, RefusalsStopped, TransferStopped } from "./AgentRecordTool.errors.ts"
import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { examples } from "./Door.data.ts"
import { rebuildMachine, rebuildMachineFlags } from "./MachineRecord.command.ts"
import { authorWords, foundLines } from "./MessageLines.rules.ts"
import { makeMessageSearch } from "./MessageSearch.service.ts"
import { messagesFolder } from "./Messages.task.ts"
import { heldRefusals } from "./RefusedSessions.task.ts"

/**
 * Print the messages that hold every word asked for, the newest first.
 *
 * @see {@link foundLines} for what it prints
 * @category programs
 */
export const searchCommand = Command.make(
  "search",
  {
    words: Argument.String("words").pipe(
      Argument.withDescription("The words to find, all in one message; put a phrase in quotes"),
      Argument.withSchema(SearchPhrase),
      Argument.atLeast(1),
      Argument.filterMap(O.liftPredicate(A.isReadonlyArrayNonEmpty), () => "Give at least one word to find.")
    ),
    by: Flag.ChoiceWithValue(
      "by",
      A.map(AuthorKind.literals, (kind) => Tuple.make(authorWords[kind], kind))
    ).pipe(Flag.withDescription("Only messages that this kind of author wrote"), Flag.optional),
    session: Flag.String("session").pipe(
      Flag.withDescription("Only messages of the session with this id"),
      Flag.withSchema(S.NonEmptyString),
      Flag.optional
    ),
    since: Flag.String("since").pipe(
      Flag.withDescription("Only messages from this UTC day on, as YYYY-MM-DD; leaves out those with no time"),
      Flag.withSchema(LocalDateFromString),
      Flag.optional
    ),
    limit: Flag.Int("limit").pipe(
      Flag.withDescription("The most messages to show, the newest first (default 20)"),
      Flag.withSchema(MessageQuery.fields.limit),
      Flag.withDefault(20)
    ),
    whole: Flag.Boolean("whole").pipe(
      Flag.withDescription("Show each message whole, not only the part around the first word found"),
      Flag.withDefault(false)
    ),
    ...rebuildMachineFlags
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    | Config.ConfigError
    | EnrollmentUnreadable
    | TransferStopped
    | RefusalsStopped
    | ViewStopped
    | PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path
  > {
    const { url } = yield* rebuildMachine(args)
    const folder = yield* messagesFolder(url)
    const held = yield* heldRefusals(url)
    const refused = O.match(held, { onNone: () => ({ entries: [] }), onSome: ({ list }) => list })
    const { words, whole } = args
    const found = yield* MessageSearch.pipe(
      Effect.flatMap(({ find }) =>
        find(
          MessageQuery.make({
            words,
            by: args.by,
            session: args.session,
            since: O.map(args.since, (day) => day.toDateTime()),
            limit: args.limit
          })
        )
      ),
      Effect.provideServiceEffect(MessageSearch, makeMessageSearch({ folder, refused })),
      Effect.catchTag("MessagesUnreadable", (error) => ViewStopped.make({ reason: error.message }))
    )
    yield* Console.log(A.join(foundLines({ found, words, whole }), "\n"))
  })
).pipe(
  Command.withDescription(
    "Find messages of Claude Code sessions by their words, in the private table that build-briefings gathers on this machine"
  ),
  examples([
    { words: '"merge queue" red', does: "Shows the newest messages that hold the phrase and the word" },
    { words: "deploy --by person --since 2031-01-01", does: "Shows what a person wrote about it since that day" }
  ])
)
