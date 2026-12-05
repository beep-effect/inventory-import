/**
 * What a safe fix gives and what the one applier makes of it: an edit of a span of text, the edits one place needs
 * (a rewrite, applied whole or not at all), why a rewrite was left for a later pass, and what one file came to. The one
 * thing not to break: every edit of a rewrite stands at offsets of the text the fix read, so the applier can write the
 * rewrites of every law in one go and refuse the ones that meet.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Unread } from "../Laws/internal/budget.ts"

/**
 * One edit of a text: the span from start to end replaced by text, an insertion where they are equal
 *
 * **Details**
 *
 * `start` and `end` are offsets into the text the fix read, `end` the offset after the last character replaced. The
 * schema refuses a span that ends before it starts.
 *
 * @category models
 */
export class SpanEdit extends S.Opaque<SpanEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    start: S.Natural.pipe(
      S.annotateKey({ description: "Where the text to replace starts, as an offset into the text the fix read" })
    ),
    end: S.Natural.pipe(
      S.annotateKey({ description: "Where it ends: the offset after its last character, the start for an insertion" })
    ),
    text: S.String.pipe(S.annotateKey({ description: "The text written in its place" }))
  })
    .check(
      S.makeFilter((edit: { readonly start: number; readonly end: number }) => edit.start <= edit.end, {
        expected: "a span that starts at or before it ends"
      })
    )
    .pipe(
      $I.annotate("SpanEdit", {
        description:
          "One edit of a text: the span from start to end replaced by text, an insertion where they are equal"
      })
    )
) {}
export declare namespace SpanEdit {
  /**
   * `SpanEdit` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly start: number
    readonly end: number
    readonly text: string
  }
}

/**
 * The edits one place needs, written together or not at all
 *
 * **Details**
 *
 * `law` is the check name of the law whose fix made it, as `ListedSpec.check` spells it (`dual:check`). `at` is the
 * offset the place stands at, which orders a law's rewrites and names the place in a report. `what` says, as a short
 * clause, what was written.
 *
 * @category models
 */
export class Rewrite extends S.Opaque<Rewrite, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The check name of the law whose fix made it" })),
    at: S.Natural.pipe(S.annotateKey({ description: "The offset the place stands at, in the text the fix read" })),
    what: S.NonEmptyString.pipe(S.annotateKey({ description: "What was written, as a short clause for the report" })),
    edits: S.NonEmptyArray(SpanEdit.pipe(S.annotateKey({ description: "One edit the place needs" }))).pipe(
      S.annotateKey({ description: "Every edit the place needs, each at offsets of the text the fix read" })
    )
  }).pipe($I.annotate("Rewrite", { description: "The edits one place needs, written together or not at all" }))
) {}
export declare namespace Rewrite {
  /**
   * `Rewrite` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly at: number
    readonly what: string
    readonly edits: A.NonEmptyReadonlyArray<SpanEdit.Encoded>
  }
}

/**
 * Why a rewrite was not written in this pass
 *
 * **Details**
 *
 * `Overlapped`: one of its edits meets an edit of a rewrite accepted before it in the same pass; the next pass reads
 * the new text, and the fix proposes it again if it still applies. `SelfOverlapping`: two of its own edits meet, which
 * is a bug of the fix that made it, so it is never written and is reported.
 *
 * @category models
 */
export const Deferral = S.TaggedUnion({
  Overlapped: {
    rewrite: Rewrite.pipe(S.annotateKey({ description: "The rewrite left for a later pass" }))
  },
  SelfOverlapping: {
    rewrite: Rewrite.pipe(S.annotateKey({ description: "The rewrite whose own edits meet, never written" }))
  }
}).pipe($I.annotate("Deferral", { description: "Why a rewrite was not written in this pass" }))

export type Deferral = typeof Deferral.Type

export declare namespace Deferral {
  /**
   * Narrows `Deferral` to records whose `_tag` is `"Overlapped"`.
   *
   * @category models
   */
  export type Overlapped = Extract<Deferral, { readonly _tag: "Overlapped" }>
  /**
   * The wire representation of the `Overlapped` case of `Deferral` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Overlapped {
    /**
     * The `Overlapped` case of `Deferral` in its serialized form, with `rewrite`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Overlapped"
      readonly rewrite: Rewrite.Encoded
    }
  }
  /**
   * Narrows `Deferral` to records whose `_tag` is `"SelfOverlapping"`.
   *
   * @category models
   */
  export type SelfOverlapping = Extract<Deferral, { readonly _tag: "SelfOverlapping" }>
  /**
   * The wire representation of the `SelfOverlapping` case of `Deferral` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SelfOverlapping {
    /**
     * The `SelfOverlapping` case of `Deferral` in its serialized form, with `rewrite`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SelfOverlapping"
      readonly rewrite: Rewrite.Encoded
    }
  }
  /**
   * The encoded form accepted by the `Deferral` schema.
   *
   * @category models
   */
  export type Encoded = Overlapped.Encoded | SelfOverlapping.Encoded
}

/** Why a law did not read a text, named apart from the cases inside `FixEnd`'s namespace. */
type UnreadEncoded = Unread.Encoded

/**
 * How the fixing of one file ended
 *
 * **Details**
 *
 * `Settled`: the last pass wrote nothing, so the text is what every fix leaves as it is (or no fix reads the file).
 * `Unsettled`: the last pass still wrote: the one pass asked for, or the last the cap allows, where a fix that keeps
 * writing is caught. `Unreadable`: the text given could not be read, so nothing was written. `Broken`: the rewrites of
 * a pass made text that could not be read, a bug of the fixes `laws` names; that pass is dropped and the text before it
 * kept.
 *
 * @category models
 */
export const FixEnd = S.TaggedUnion({
  Settled: {},
  Unsettled: {},
  Unreadable: {
    unread: Unread.pipe(S.annotateKey({ description: "Why the text given could not be read" }))
  },
  Broken: {
    laws: S.Array(S.String.pipe(S.annotateKey({ description: "The check name of one law" }))).pipe(
      S.annotateKey({ description: "The laws whose rewrites made the text that could not be read" })
    ),
    unread: Unread.pipe(S.annotateKey({ description: "Why the text they made could not be read" }))
  }
}).pipe($I.annotate("FixEnd", { description: "How the fixing of one file ended" }))

export type FixEnd = typeof FixEnd.Type

export declare namespace FixEnd {
  /**
   * Narrows `FixEnd` to records whose `_tag` is `"Settled"`.
   *
   * @category models
   */
  export type Settled = Extract<FixEnd, { readonly _tag: "Settled" }>
  /**
   * The wire representation of the `Settled` case of `FixEnd` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Settled {
    /**
     * The `Settled` case of `FixEnd` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Settled"
    }
  }
  /**
   * Narrows `FixEnd` to records whose `_tag` is `"Unsettled"`.
   *
   * @category models
   */
  export type Unsettled = Extract<FixEnd, { readonly _tag: "Unsettled" }>
  /**
   * The wire representation of the `Unsettled` case of `FixEnd` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unsettled {
    /**
     * The `Unsettled` case of `FixEnd` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unsettled"
    }
  }
  /**
   * Narrows `FixEnd` to records whose `_tag` is `"Unreadable"`. Read the decoded payload from `unread`.
   *
   * @category models
   */
  export type Unreadable = Extract<FixEnd, { readonly _tag: "Unreadable" }>
  /**
   * The wire representation of the `Unreadable` case of `FixEnd` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unreadable {
    /**
     * The `Unreadable` case of `FixEnd` in its serialized form, with `unread`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unreadable"
      readonly unread: UnreadEncoded
    }
  }
  /**
   * Narrows `FixEnd` to records whose `_tag` is `"Broken"`. Read the decoded payload from `laws` and `unread`.
   *
   * @category models
   */
  export type Broken = Extract<FixEnd, { readonly _tag: "Broken" }>
  /**
   * The wire representation of the `Broken` case of `FixEnd` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Broken {
    /**
     * The `Broken` case of `FixEnd` in its serialized form, with `laws`, `unread`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Broken"
      readonly laws: ReadonlyArray<string>
      readonly unread: UnreadEncoded
    }
  }
  /**
   * The encoded form accepted by the `FixEnd` schema.
   *
   * @category models
   */
  export type Encoded = Settled.Encoded | Unsettled.Encoded | Unreadable.Encoded | Broken.Encoded
}

/**
 * The rewrites one pass writes and the ones it leaves
 *
 * **Details**
 *
 * What `accepted` makes of one pass's rewrites: `applied`, in the order they were given, none of whose edits meet, and
 * `deferred`, each with why.
 *
 * @category models
 */
export class Acceptance extends S.Opaque<Acceptance, { readonly brand: unique symbol }>()(
  S.Struct({
    applied: S.Array(Rewrite.pipe(S.annotateKey({ description: "One rewrite written in this pass" }))).pipe(
      S.annotateKey({ description: "The rewrites written in this pass, in the order they were given" })
    ),
    deferred: S.Array(Deferral.pipe(S.annotateKey({ description: "One rewrite not written, with why" }))).pipe(
      S.annotateKey({ description: "The rewrites not written in this pass, each with why" })
    )
  }).pipe($I.annotate("Acceptance", { description: "The rewrites one pass writes and the ones it leaves" }))
) {}
export declare namespace Acceptance {
  /**
   * `Acceptance` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly applied: ReadonlyArray<Rewrite.Encoded>
    readonly deferred: ReadonlyArray<Deferral.Encoded>
  }
}

/**
 * One file to fix: its path from the root, its text, and the files of the kit held by their hashes
 *
 * **Details**
 *
 * `file` is the path from the repository's root, as a law's `leftOut` and `readsFile` read it. `hashedKit` lists the
 * files beep-effect's kit holds by their hashes, which a law that leaves the kit out does not fix.
 *
 * @category models
 */
export class FixSubject extends S.Opaque<FixSubject, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    source: S.String.pipe(S.annotateKey({ description: "Its text, as the fixes read it" })),
    hashedKit: S.Array(S.String.pipe(S.annotateKey({ description: "One file of the kit, from the root" }))).pipe(
      S.annotateKey({ description: "The files beep-effect's kit holds by their hashes, from the root" })
    )
  }).pipe(
    $I.annotate("FixSubject", {
      description: "One file to fix: its path from the root, its text, and the files of the kit held by their hashes"
    })
  )
) {}
export declare namespace FixSubject {
  /**
   * `FixSubject` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly source: string
    readonly hashedKit: ReadonlyArray<string>
  }
}

/**
 * What the safe fixes made of one file
 *
 * **Details**
 *
 * `text` is the file's text after the passes that were kept; nothing formats it. `applied` holds every rewrite written,
 * pass after pass, each at offsets of the text its own pass read. `deferred` holds what the last pass left, each with
 * why. `passes` counts the passes that read the text and gave it to the fixes: none when no fix reads the file or the
 * text given could not be read. `end` says how it ended.
 *
 * @category models
 */
export class FixOutcome extends S.Opaque<FixOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The file's text after the passes that were kept" })),
    applied: S.Array(Rewrite.pipe(S.annotateKey({ description: "One rewrite written" }))).pipe(
      S.annotateKey({ description: "Every rewrite written, pass after pass" })
    ),
    deferred: S.Array(Deferral.pipe(S.annotateKey({ description: "One rewrite not written, with why" }))).pipe(
      S.annotateKey({ description: "The rewrites the last pass did not write, each with why" })
    ),
    passes: S.Natural.pipe(S.annotateKey({ description: "How many passes read the text and gave it to the fixes" })),
    end: FixEnd.pipe(S.annotateKey({ description: "How the fixing ended" }))
  }).pipe($I.annotate("FixOutcome", { description: "What the safe fixes made of one file" }))
) {}
export declare namespace FixOutcome {
  /**
   * `FixOutcome` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly applied: ReadonlyArray<Rewrite.Encoded>
    readonly deferred: ReadonlyArray<Deferral.Encoded>
    readonly passes: number
    readonly end: FixEnd.Encoded
  }
}
