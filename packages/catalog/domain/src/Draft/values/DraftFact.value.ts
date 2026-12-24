/**
 * One thing an import's events said that `DraftRows` reads its rows from, told by `_tag`. The one thing not to break:
 * each fact is keyed by what it is of, so the same fact kept twice is one fact and the rows read from a set of facts
 * do not depend on the order they came in.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { absentAsNone } from "@beep/schema/Wire"

import { DisplayName } from "@inventory/kernel/Text"

import { Columns } from "../../Import/values/Columns.value.ts"
import { ActionNotice } from "../../Review/values/ActionNotice.value.ts"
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
 * The typed action notice stored alongside a draft decision or history entry.
 *
 * @see {@link recordedNoticeField.Encoded} for the `ActionNotice.Encoded` input for recordedNoticeField
 * @category models
 */
export const recordedNoticeField = ActionNotice.pipe(
  absentAsNone({ description: "The action label's message case and parameters, absent on older decisions" }),
  S.withConstructorDefault(Effect.succeedNone),
  $I.annotate("RecordedNoticeField", {
    description: "The typed action notice stored alongside a draft decision or history entry."
  })
)

export type recordedNoticeField = typeof recordedNoticeField.Type

export declare namespace recordedNoticeField {
  /**
   * The action notice stored when a draft decision carries one.
   *
   * @see {@link recordedNoticeField} for the schema that checks the `ActionNotice.Encoded` input for recordedNoticeField
   * @category models
   */
  export type Encoded = ActionNotice.Encoded
}

/**
 * One thing an import's events said that its rows are read from
 *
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
 * @see {@link DraftFact.Encoded} for the input alternatives including `Matched.Encoded` and `Own.Encoded`
 * @category models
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
    operator: DisplayName.pipe(
      absentAsNone({ description: "The operator signed in as the matcher at the press" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    columns: Columns.pipe(S.annotateKey({ description: "Which column fills each field, as the event says it" }))
  },
  Own: {
    row: RowKey.pipe(S.annotateKey({ description: "The row acted on" })),
    act: Change.pipe(S.annotateKey({ description: "The change of the act" })),
    step: Step.annotateKey({ description: "The step of the act" }),
    label: Label.annotateKey({ description: "The label of the act" }),
    notice: recordedNoticeField,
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
    notice: recordedNoticeField,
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
}).pipe(
  $I.annotate("DraftFact", { description: "One thing an import's events said that its rows are read from" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type DraftFact = typeof DraftFact.Type
export declare namespace DraftFact {
  /**
   * A column match recorded on the import.
   *
   * @category models
   */
  export type Matched = Extract<DraftFact, { readonly _tag: "Matched" }>
  /**
   * A column match recorded on the import.
   *
   * @category models
   */
  export namespace Matched {
    /**
     * The `Matched` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Matched"
      readonly matching: number
      readonly change: number
      readonly columns: string
      readonly by?: string
      readonly byName?: string
      readonly operator?: DisplayName.Encoded
    }
  }
  /**
   * A decision made on one row.
   *
   * @category models
   */
  export type Own = Extract<DraftFact, { readonly _tag: "Own" }>
  /**
   * A decision made on one row.
   *
   * @category models
   */
  export namespace Own {
    /**
     * The `Own` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Own"
      readonly row: string
      readonly act: number
      readonly step: string
      readonly label: string
      readonly notice?: ActionNotice.Encoded
      readonly actor: string
      readonly actorName?: string
      readonly redoes?: number
      readonly holds: number
      readonly by: string
      readonly madeOn: number
      readonly flags: string
    }
  }
  /**
   * A decision made on a group of rows.
   *
   * @category models
   */
  export type Group = Extract<DraftFact, { readonly _tag: "Group" }>
  /**
   * A decision made on a group of rows.
   *
   * @category models
   */
  export namespace Group {
    /**
     * The `Group` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Group"
      readonly step: string
      readonly change: number
      readonly by: string
      readonly byName?: string
      readonly madeOn: number
      readonly label: string
      readonly notice?: ActionNotice.Encoded
      readonly patch: string
      readonly rows: string
    }
  }
  /**
   * A decision that was taken back.
   *
   * @category models
   */
  export type Undone = Extract<DraftFact, { readonly _tag: "Undone" }>
  /**
   * A decision that was taken back.
   *
   * @category models
   */
  export namespace Undone {
    /**
     * The `Undone` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undone"
      readonly step: string
      readonly change: number
    }
  }
  /**
   * A row or group act recorded on the import.
   *
   * @category models
   */
  export type Counted = Extract<DraftFact, { readonly _tag: "Counted" }>
  /**
   * A row or group act recorded on the import.
   *
   * @category models
   */
  export namespace Counted {
    /**
     * The `Counted` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Counted"
      readonly change: number
      readonly group: boolean
      readonly redoes?: number
    }
  }
  /**
   * The standing of an act as recorded on the import.
   *
   * @category models
   */
  export type Stood = Extract<DraftFact, { readonly _tag: "Stood" }>
  /**
   * The standing of an act as recorded on the import.
   *
   * @category models
   */
  export namespace Stood {
    /**
     * The `Stood` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stood"
      readonly change: number
      readonly standing: DraftStanding.Encoded
    }
  }
  /**
   * The `DraftFact` shape as it is encoded.
   *
   * @see {@link DraftFact} for the schema that distinguishes the cases including `Matched.Encoded` and `Own.Encoded`
   * @category models
   */
  export type Encoded = Matched.Encoded | Own.Encoded | Group.Encoded | Undone.Encoded | Counted.Encoded | Stood.Encoded
}

/**
 * The import change that recorded this fact.
 *
 * @category getters
 */
export const changeOf = (fact: DraftFact): number => (DraftFact.guards.Own(fact) ? fact.act : fact.change)
