/**
 * One thing an import's events said that `DraftRows` reads its rows from, told by `_tag`. The one thing not to break:
 * each fact is keyed by what it is of, so the same fact kept twice is one fact and the rows read from a set of facts
 * do not depend on the order they came in.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { Columns } from "../../Import/values/Columns.value.ts"
import { $I } from "../../internal/identity.ts"
import { Change, HeldChange } from "../../values/Change.value.ts"
import { Flags } from "../../values/Flags.value.ts"
import { Label } from "../../values/Label.value.ts"
import { Patch } from "../../values/Patch.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { Rows } from "../../values/Rows.value.ts"
import { Step } from "../../values/Step.value.ts"
import { DraftStanding } from "./DraftStanding.value.ts"

/**
 * **Details**
 *
 * One thing an import's events said that `DraftRows` reads its rows from, told by `_tag`. Each is keyed by what it is
 * of (a matching, a row's act, a group's step, a change), so the same fact kept twice is one fact, and the rows read
 * from a set of facts do not depend on the order they came in:
 *
 * - `Matched`: what filled each field from one matching on; the staging's is matching 0, at change 0.
 * - `Own`: one act on one row (`act`), and the row's own decision after it: the change it holds (0 for none), whose it
 *   is, the matching it was made on, and its flags.
 * - `Group`: one act on a group of rows, by its step: its change, whose it is, the matching, its patch and its rows.
 * - `Undone`: the act on a group of that step was taken back by `change`.
 * - `Counted`: the import counted `change`; `group` when it counted an act on a group, whose rows come on the group.
 * - `Stood`: where the import stood from `change` on.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftFact = S.TaggedUnion({
  Matched: {
    matching: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The import's matching: 0 as staged, one more at each match" })
    ),
    change: Change.pipe(S.annotateKey({ description: "The change that recorded the match; 0 for the staging" })),
    by: S.String.pipe(
      absentAsNone({ description: "The member who matched; none for the staging" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    byName: S.String.pipe(
      absentAsNone({ description: "The matcher’s display name at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    columns: Columns.pipe(S.annotateKey({ description: "Which column fills each field, as the event says it" }))
  },
  Own: {
    row: RowKey.pipe(S.annotateKey({ description: "The row acted on" })),
    act: Change.pipe(S.annotateKey({ description: "The change of the act" })),
    step: Step.annotateKey({ description: "The step of the act" }),
    label: Label.annotateKey({ description: "The label of the act" }),
    actorName: S.String.pipe(
      absentAsNone({ description: "The actor’s display name at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    actor: S.String.annotateKey({ description: "The member who acted" }),
    redoes: Change.pipe(S.annotateKey({ description: "The undone change this act redoes" }), S.OptionFromOptionalKey),
    holds: HeldChange.pipe(
      S.annotateKey({ description: "The change of the decision the row holds after it, or none; 0 on the wire" })
    ),
    by: S.String.pipe(S.annotateKey({ description: "The member who made that decision" })),
    madeOn: S.Int.pipe(S.annotateKey({ description: "The import's matching that decision was made on" })),
    flags: Flags.pipe(S.annotateKey({ description: "That decision, as its flags' text" }))
  },
  Group: {
    step: Step.pipe(S.annotateKey({ description: "The step that names the group" })),
    change: Change.pipe(S.annotateKey({ description: "The change that recorded it" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made it" })),
    byName: S.String.pipe(
      absentAsNone({ description: "The group author’s display name at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    madeOn: S.Int.pipe(S.annotateKey({ description: "The import's matching it was made on" })),
    label: Label.annotateKey({ description: "The label of the group decision" }),
    patch: Patch.pipe(S.annotateKey({ description: "What it does to each of its rows, as one text" })),
    rows: Rows.pipe(S.annotateKey({ description: "The rows it names, as one text" }))
  },
  Undone: {
    step: Step.pipe(S.annotateKey({ description: "The step that names the group taken back" })),
    change: Change.pipe(S.annotateKey({ description: "The change that took it back" }))
  },
  Counted: {
    change: Change.pipe(S.annotateKey({ description: "A change the import counted" })),
    group: S.Boolean.pipe(S.annotateKey({ description: "Whether it counted an act on a group, not its undo" })),
    redoes: Change.pipe(
      S.annotateKey({ description: "The undone change this group redoes" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  Stood: {
    change: Change.pipe(S.annotateKey({ description: "The change from which the import stood so" })),
    standing: DraftStanding
  }
}).pipe($I.annotate("DraftFact", { description: "One thing an import's events said that its rows are read from" }))
/**
 * The decoded value of `DraftFact`. Branch with `DraftFact.match`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftFact = typeof DraftFact.Type
/**
 * The cases of `DraftFact`, each under its tag, and each one's encoded side.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftFact {
  export type Matched = Extract<DraftFact, { readonly _tag: "Matched" }>
  export namespace Matched {
    export interface Encoded {
      readonly _tag: "Matched"
      readonly matching: number
      readonly change: number
      readonly columns: string
      readonly by?: string
      readonly byName?: string
    }
  }
  export type Own = Extract<DraftFact, { readonly _tag: "Own" }>
  export namespace Own {
    export interface Encoded {
      readonly _tag: "Own"
      readonly row: string
      readonly act: number
      readonly step: string
      readonly label: string
      readonly actor: string
      readonly actorName?: string
      readonly redoes?: number
      readonly holds: number
      readonly by: string
      readonly madeOn: number
      readonly flags: string
    }
  }
  export type Group = Extract<DraftFact, { readonly _tag: "Group" }>
  export namespace Group {
    export interface Encoded {
      readonly _tag: "Group"
      readonly step: string
      readonly change: number
      readonly by: string
      readonly byName?: string
      readonly madeOn: number
      readonly label: string
      readonly patch: string
      readonly rows: string
    }
  }
  export type Undone = Extract<DraftFact, { readonly _tag: "Undone" }>
  export namespace Undone {
    export interface Encoded {
      readonly _tag: "Undone"
      readonly step: string
      readonly change: number
    }
  }
  export type Counted = Extract<DraftFact, { readonly _tag: "Counted" }>
  export namespace Counted {
    export interface Encoded {
      readonly _tag: "Counted"
      readonly change: number
      readonly group: boolean
      readonly redoes?: number
    }
  }
  export type Stood = Extract<DraftFact, { readonly _tag: "Stood" }>
  export namespace Stood {
    export interface Encoded {
      readonly _tag: "Stood"
      readonly change: number
      readonly standing: DraftStanding.Encoded
    }
  }
  export type Encoded = Matched.Encoded | Own.Encoded | Group.Encoded | Undone.Encoded | Counted.Encoded | Stood.Encoded
}

/** The import change that recorded this fact. */
export const changeOf = (fact: DraftFact): number => (DraftFact.guards.Own(fact) ? fact.act : fact.change)
