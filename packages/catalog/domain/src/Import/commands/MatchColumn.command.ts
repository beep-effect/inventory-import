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
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Step } from "../../values/Step.value.ts"
import type { OpenImportRefusal } from "../Import.rejection.ts"
import {
  ConfirmedSince,
  ImportNotFound,
  MatchedSince,
  NotOpen,
  NotPermitted,
  WithdrawnSince,
  openImport
} from "../Import.rejection.ts"
import type * as ImportState from "../Import.state.ts"
import * as ColumnMatched from "../events/ColumnMatched.event.ts"
import { Columns } from "../values/Columns.value.ts"
import { ColumnsText } from "../values/FieldColumns.value.ts"
import { isWithdrawn } from "../values/WithdrawnActs.value.ts"

/** The step of a match that can be withdrawn; a match sent without one never is. */
const MatchStep = Step.pipe(
  S.annotateKey({ description: "The id the screen gave the match at the press, when it can be withdrawn" }),
  S.OptionFromOptional,
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * Match a column to a field, naming the last match the sender saw
 *
 * **Details**
 *
 * `columns` is every field's column after the match; `saw` is the matching the sender's screen has; `opening` is the
 * import's count of confirms as the screen had it, so a match made before a confirm is not taken after a reopen. `step`
 * is the id a `WithdrawAct` names to withdraw the match; no event records it.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "MatchColumn",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      columns: Columns.pipe(commandText(ColumnsText)),
      saw: S.Int,
      opening: S.Int,
      step: MatchStep
    },
    events: [ColumnMatched.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen, WithdrawnSince, ConfirmedSince, MatchedSince]
  },
  $I.named("MatchColumn", { description: "Match a column to a field, naming the last match the sender saw" })
) {
  static readonly is = S.is(this)
}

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
export type Refusal = OpenImportRefusal | WithdrawnSince | ConfirmedSince | MatchedSince

/**
 * Records a match on an open import as one `ColumnMatched`, at the next change number and the next matching.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer; `ImportNotFound`
 * for an import never staged or another organization's; `NotOpen` for an import that is not open; `WithdrawnSince` when
 * the sender withdrew the match's `step`; `ConfirmedSince` when `opening` is not the import's count of confirms;
 * `MatchedSince` when `saw` is not its matching.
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
   * **Example** (Record the next matching after a column change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), columns: '{"sku":0}', saw: 0, opening: 0 })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.matching // => 1
   * ```
   */
  (cmd: Command): (self: ImportState.State) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record the next matching after a column change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), columns: '{"sku":0}', saw: 0, opening: 0 })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.matching // => 1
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
    // Asked before every other check: after one, a withdrawn match could be answered "no change", which reads as taken.
    if (
      O.isSome(cmd.step) &&
      isWithdrawn({ withdrawn: s.withdrawn, act: { by: actor.memberId, step: cmd.step.value } })
    ) {
      return yield* WithdrawnSince.make({})
    }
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
        by: actor.memberId,
        operator: actor.operator
      })
    ]
  })
)
