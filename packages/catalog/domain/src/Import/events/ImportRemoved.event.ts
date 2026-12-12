/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"

/**
 * An import with nothing in force was removed
 *
 * **Details**
 *
 * Only an open import is removed, and only once no item it created is in force and no confirm of it stands.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ImportRemoved",
  {
    change: Change,
    by: S.String,
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member at the press, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  $I.named("ImportRemoved", { description: "An import with nothing in force was removed" })
) {}

/**
 * Turns an open import into a removed one that keeps its organization and committed confirm history. Other states are unchanged.
 *
 * **Details**
 *
 * It reads the state alone: nothing of the event stays with a removed import.
 *
 * **Example** (Remove an open import)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const after = ImportRemoved.evolve(before)
 *
 * after.status // => "Removed"
 * ImportRemoved.evolve(ImportState.Unstaged.make({})).status // => "Unstaged"
 * ```
 *
 * @category combinators
 */
export const evolve = (s: ImportState.State): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Removed.make({ organizationId: s.organizationId, planHistory: s.planHistory })
    : s
