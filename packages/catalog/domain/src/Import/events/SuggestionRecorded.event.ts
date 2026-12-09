/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"

/**
 * A suggestion was recorded; it writes nothing
 *
 * **Details**
 *
 * A suggestion was asked for. It changes nothing a person decided and takes no change number. `by` is the member it
 * was asked for; `agent` is the name of the agent that asked for them (the kernel's `AgentRun.agent`, such as
 * "Suggestions"). It is an optional key on the wire, as decision 35 asks of a new field, so an event stored without it
 * still reads, as `O.none()`.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "SuggestionRecorded",
  {
    by: S.String,
    agent: S.String.pipe(
      absentAsNone({ description: "The agent that asked for the person, left out when the person asked" })
    )
  },
  $I.named("SuggestionRecorded", { description: "A suggestion was recorded; it writes nothing" })
) {}

/**
 * Counts one more suggestion in an open import's opening; any other state is left as it was.
 *
 * **Details**
 *
 * It reads the state alone, and moves neither the change number nor the matching.
 *
 * **Example** (Count a suggestion)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const after = SuggestionRecorded.evolve(before)
 *
 * if (ImportState.guards.Open(after)) {
 *   after.suggestions // => 1
 *   after.changes // => 0
 * }
 * ```
 *
 * @category combinators
 */
export const evolve = (s: ImportState.State): ImportState.State =>
  ImportState.guards.Open(s) ? ImportState.Open.make(Struct.assign(s, { suggestions: s.suggestions + 1 })) : s
