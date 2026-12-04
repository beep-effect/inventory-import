/**
 * One command of the import, and what the import decides of it; it returns no rejection of its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import type { OpenImportRefusal } from "../Import.rejection.ts"
import { ConfirmedSince, ImportNotFound, MatchedSince, NotOpen, NotPermitted, openImport } from "../Import.rejection.ts"
import type * as ImportState from "../Import.state.ts"
import * as ColumnMatched from "../events/ColumnMatched.event.ts"
import { Columns } from "../values/Columns.value.ts"
import { ColumnsText } from "../values/FieldColumns.value.ts"

/**
 * Match a column to a field, naming the last match the sender saw
 *
 * **Details**
 *
 * `columns` is every field's column after the match; `saw` is the matching the sender's screen has; `opening` is the
 * import's count of confirms as the screen had it, so a match made before a confirm is not taken after a reopen.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "MatchColumn",
  {
    middleware: [Session],
    input: { importId: ImportKey, columns: Columns.pipe(commandText(ColumnsText)), saw: S.Int, opening: S.Int },
    events: [ColumnMatched.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen, ConfirmedSince, MatchedSince]
  },
  { description: "Match a column to a field, naming the last match the sender saw" }
) {}

/**
 * Events returned by `MatchColumn`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<ColumnMatched.Event>

/**
 * Refusals returned by `MatchColumn`.
 *
 * @category errors
 */
export type Refusal = OpenImportRefusal | ConfirmedSince | MatchedSince

/**
 * Records a match on an open import as one `ColumnMatched`, at the next change number and the next matching.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged or another organization's; `NotOpen` for an import that is not open;
 * `ConfirmedSince` when `opening` is not the import's count of confirms; `MatchedSince` when `saw` is not its
 * matching.
 *
 * **Gotchas**
 *
 * The same columns again are no match: it records nothing, so neither the change number nor the matching moves.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(self)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (cmd: Command): (self: ImportState.State) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(self, cmd)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (self: ImportState.State, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.MatchColumn")(function* (
    before: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const { actor, state: s } = yield* openImport(before)
    if (cmd.opening !== s.confirms) return yield* ConfirmedSince.make({})
    if (cmd.saw !== s.matching) return yield* MatchedSince.make({ matching: s.matching })
    // Every field reads this already, by its heading or by hand: nothing is recorded, and nothing is taken back.
    if (s.columns === cmd.columns) return []
    return [
      ColumnMatched.Event.make({
        change: s.changes + 1,
        matching: s.matching + 1,
        columns: cmd.columns,
        byName: O.some(actor.name),
        by: actor.memberId
      })
    ]
  })
)
