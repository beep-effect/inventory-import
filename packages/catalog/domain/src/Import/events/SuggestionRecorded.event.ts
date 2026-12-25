/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { Role } from "@inventory/kernel/Role"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"

/** An event stored before a pass had a number, or an opening, reads 0: no pass was started by it. */
const unnumbered = Effect.succeed(0)

/**
 * A suggestion was recorded; it writes nothing
 *
 * **Details**
 *
 * Suggestions were asked for, and a pass is to work them out. It changes nothing a person decided and takes no change
 * number. `by` is the member who asked; `agent` is the name of the agent that asked for them (the kernel's
 * `AgentRun.agent`, such as "Suggestions"). `byName` and `role` are the member's display name and role at the press:
 * the pass acts as that member with that role, whatever the member's role is by the time it runs. `pass` is the number
 * of this suggestion in its opening, from 1, and `opening` the import's count of confirms at the press, so the end of a
 * pass is taken only by the opening that asked for it. Each of the five is an optional key on the wire, as decision 35
 * asks of a new field: an event stored without them still reads, with no agent, no name, no role and the number 0,
 * which starts no pass.
 *
 * @see {@link Event.Encoded} for fields such as `_tag` and `by`
 * @category models
 */
export class Event extends Domain.Event(
  "SuggestionRecorded",
  {
    by: S.String,
    agent: S.String.pipe(
      absentAsNone({ description: "The agent that asked for the person, left out when the person asked" })
    ),
    byName: S.String.pipe(
      absentAsNone({ description: "The asker's display name at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    role: Role.pipe(
      absentAsNone({ description: "The asker's role at the press: the pass acts with it" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    pass: S.Int.pipe(
      S.annotateKey({ description: "The number of this suggestion in its opening, from 1; 0 starts no pass" }),
      S.withConstructorDefault(unnumbered),
      S.withDecodingDefaultTypeKey(unnumbered)
    ),
    opening: S.Int.pipe(
      S.annotateKey({ description: "The import's count of confirms at the press" }),
      S.withConstructorDefault(unnumbered),
      S.withDecodingDefaultTypeKey(unnumbered)
    )
  },
  $I.named("SuggestionRecorded", { description: "A suggestion was recorded; it writes nothing" })
) {
  static readonly is = S.is(this)
}

export declare namespace Event {
  /**
   * The `Event` shape as it is encoded.
   *
   * @see {@link Event} for the schema that checks fields such as `_tag` and `by`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SuggestionRecorded"
    readonly by: string
    readonly agent?: string
    readonly byName?: string
    readonly role?: Role.Encoded
    readonly pass?: number
    readonly opening?: number
  }
}

/**
 * Counts one more suggestion in an open import's opening and marks its pass as running; any other state is left as it
 * was.
 *
 * **Details**
 *
 * It moves neither the change number nor the matching. The pass that runs is the event's `pass`: an event stored
 * before a pass had a number carries 0, and marks none.
 *
 * **Example** (Count a suggestion)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const after = SuggestionRecorded.evolve(before, SuggestionRecorded.Event.make({ by: "ana", agent: O.none(), pass: 1 }))
 *
 * if (ImportState.guards.Open(after)) {
 *   after.suggestions // => 1
 *   after.passAt // => 1
 *   after.changes // => 0
 * }
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Open.make(Struct.assign(s, { suggestions: s.suggestions + 1, passAt: e.pass }))
    : s
)
