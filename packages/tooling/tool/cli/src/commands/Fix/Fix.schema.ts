/**
 * What a safe fix gives and what the one applier makes of it: an edit of a span of text, the edits one place needs as
 * a fix drafts them and as the runner names them by their law, why a rewrite was not written, a fix that failed, a
 * rewrite written and where, and what one file came to. The one thing not to break: every edit of a rewrite stands at
 * offsets of the text the fix read, so the applier can write the rewrites of every law in one go and refuse the ones
 * that meet.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { Unread } from "../Laws/internal/budget.ts"

/** A count that starts at 1: a pass, or a line. */
const FromOne = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * One edit of a text: the span from start to end replaced by text, an insertion where they are equal
 *
 * **Details**
 *
 * `start` and `end` are offsets into the text the fix read, `end` the offset after the last character replaced. The
 * schema takes any two offsets; `accepted` refuses a span that ends before it starts or past the end of the text.
 *
 * @see {@link SpanEdit.Encoded} for fields such as `start` and `end`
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
  }).pipe(
    $I.annotate("SpanEdit", {
      description: "One edit of a text: the span from start to end replaced by text, an insertion where they are equal"
    })
  )
) {}
export declare namespace SpanEdit {
  /**
   * `SpanEdit` on the wire.
   *
   * @see {@link SpanEdit} for the schema that checks fields such as `start` and `end`
   * @category models
   */
  export interface Encoded {
    readonly start: number
    readonly end: number
    readonly text: string
  }
}

/** What a fix gives for one place, and a rewrite holds beside its law: where it stands, what it writes, its edits. */
const draftFields = {
  at: S.Natural.pipe(S.annotateKey({ description: "The offset the place stands at, in the text the fix read" })),
  what: S.NonEmptyString.pipe(S.annotateKey({ description: "What is written, as a short clause for the report" })),
  edits: S.NonEmptyArray(SpanEdit).pipe(
    S.annotateKey({ description: "Every edit the place needs, each at offsets of the text the fix read" })
  )
}

/**
 * What a fix gives for one place: the edits it needs, which the runner names by the fix's law
 *
 * **Details**
 *
 * `at` is the offset the place stands at, which orders a law's rewrites and gives the line a report names. `what` says,
 * as a short clause, what is written. A fix never names its own law: the runner adds the `check` of the law it ran.
 *
 * @see {@link RewriteDraft.Encoded} for fields such as `at` and `what`
 * @see {@link Rewrite} for the full rewrite after the law is attached
 * @category models
 */
export class RewriteDraft extends S.Opaque<RewriteDraft, { readonly brand: unique symbol }>()(
  S.Struct(draftFields).pipe(
    $I.annotate("RewriteDraft", {
      description: "What a fix gives for one place: the edits it needs, which the runner names by the fix's law"
    })
  )
) {}
export declare namespace RewriteDraft {
  /**
   * `RewriteDraft` on the wire.
   *
   * @see {@link RewriteDraft} for the schema that checks fields such as `at` and `what`
   * @category models
   */
  export interface Encoded {
    readonly at: number
    readonly what: string
    readonly edits: A.NonEmptyReadonlyArray<SpanEdit.Encoded>
  }
}

/**
 * The edits one place needs, named by the law whose fix made them, written together or not at all
 *
 * **Details**
 *
 * A `RewriteDraft` with `law`, the check name of the law whose fix made it, as `ListedSpec.check` spells it
 * (`dual:check`).
 *
 * @see {@link Rewrite.Encoded} for fields such as `law` and `at`
 * @see {@link RewriteDraft} for the proposed change before the law is attached
 * @category models
 */
export class Rewrite extends S.Opaque<Rewrite, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The check name of the law whose fix made it" })),
    ...draftFields
  }).pipe(
    $I.annotate("Rewrite", {
      description: "The edits one place needs, named by the law whose fix made them, written together or not at all"
    })
  )
) {}
export declare namespace Rewrite {
  /**
   * `Rewrite` on the wire.
   *
   * @see {@link Rewrite} for the schema that checks fields such as `law` and `at`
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
 * the new text, and the fix proposes it again if it still applies. The other two are faults of the fix that made it,
 * never written and reported: `SelfOverlapping`, two of its own edits meet; `OutOfText`, an edit ends before it
 * starts or past the end of the text the fix read.
 *
 * @see {@link Deferral.Encoded} for the input alternatives including `Overlapped.Encoded` and `SelfOverlapping.Encoded`
 * @category models
 */
export const Deferral = S.TaggedUnion({
  Overlapped: {
    rewrite: Rewrite.pipe(S.annotateKey({ description: "The rewrite left for a later pass" }))
  },
  SelfOverlapping: {
    rewrite: Rewrite.pipe(S.annotateKey({ description: "The rewrite whose own edits meet, never written" }))
  },
  OutOfText: {
    rewrite: Rewrite.pipe(
      S.annotateKey({ description: "The rewrite with an edit that ends before it starts or past the end of the text" })
    )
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
   * Narrows `Deferral` to records whose `_tag` is `"OutOfText"`.
   *
   * @category models
   */
  export type OutOfText = Extract<Deferral, { readonly _tag: "OutOfText" }>
  /**
   * The wire representation of the `OutOfText` case of `Deferral` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OutOfText {
    /**
     * The `OutOfText` case of `Deferral` in its serialized form, with `rewrite`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OutOfText"
      readonly rewrite: Rewrite.Encoded
    }
  }
  /**
   * The encoded form accepted by the `Deferral` schema.
   *
   * @see {@link Deferral} for the schema that distinguishes the cases including `Overlapped.Encoded` and `SelfOverlapping.Encoded`
   * @category models
   */
  export type Encoded = Overlapped.Encoded | SelfOverlapping.Encoded | OutOfText.Encoded
}

/**
 * How the fixing of one file ended
 *
 * **Details**
 *
 * `Settled`: the last pass wrote nothing, so the text is what every fix leaves as it is (or no fix reads the file).
 * `Unsettled`: the last pass the cap allows still wrote, and its text parses; a fix that keeps writing is caught here.
 * `Unreadable`: the text given could not be read, so nothing was written. `Broken`: the rewrites of a pass made text
 * that could not be read; `law` is the first law, in the order the laws are taken, whose rewrites broke it, and the
 * text keeps the rewrites of that pass's laws before it.
 *
 * @see {@link FixEnd.Encoded} for the input alternatives including `Settled.Encoded` and `Unsettled.Encoded`
 * @category models
 */
export const FixEnd = S.TaggedUnion({
  Settled: {},
  Unsettled: {},
  Unreadable: {
    unread: Unread.pipe(S.annotateKey({ description: "Why the text given could not be read" }))
  },
  Broken: {
    law: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The check name of the first law whose rewrites made text that could not be read" })
    ),
    unread: Unread.pipe(S.annotateKey({ description: "Why the text with its rewrites could not be read" }))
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
      readonly unread: Unread.Encoded
    }
  }
  /**
   * Narrows `FixEnd` to records whose `_tag` is `"Broken"`. Read the decoded payload from `law` and `unread`.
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
     * The `Broken` case of `FixEnd` in its serialized form, with `law`, `unread`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Broken"
      readonly law: string
      readonly unread: Unread.Encoded
    }
  }
  /**
   * The encoded form accepted by the `FixEnd` schema.
   *
   * @see {@link FixEnd} for the schema that distinguishes the cases including `Settled.Encoded` and `Unsettled.Encoded`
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
 * @see {@link Acceptance.Encoded} for the `applied` and `deferred` fields
 * @category models
 */
export class Acceptance extends S.Opaque<Acceptance, { readonly brand: unique symbol }>()(
  S.Struct({
    applied: S.Array(Rewrite).pipe(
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
   * @see {@link Acceptance} for the schema that checks the `applied` and `deferred` fields
   * @category models
   */
  export interface Encoded {
    readonly applied: ReadonlyArray<Rewrite.Encoded>
    readonly deferred: ReadonlyArray<Deferral.Encoded>
  }
}

/**
 * A law whose fix stopped on a file instead of giving its rewrites
 *
 * **Details**
 *
 * The fix threw, or made an edit or a rewrite its schema refuses. Its rewrites are not written in that pass; the other
 * laws' are.
 *
 * @see {@link FixFailure.Encoded} for the `law` and `message` fields
 * @category models
 */
export class FixFailure extends S.Opaque<FixFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.String.pipe(S.annotateKey({ description: "The check name of the law whose fix stopped" })),
    message: S.String.pipe(S.annotateKey({ description: "What the fix said when it stopped" }))
  }).pipe(
    $I.annotate("FixFailure", { description: "A law whose fix stopped on a file instead of giving its rewrites" })
  )
) {}
export declare namespace FixFailure {
  /**
   * `FixFailure` on the wire.
   *
   * @see {@link FixFailure} for the schema that checks the `law` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly message: string
  }
}

/**
 * A rewrite written, with the pass that wrote it and the line it stands on
 *
 * **Details**
 *
 * `pass` counts from 1. `line` is the line of the rewrite's `at`, from 1, in the text that pass read: the line a report
 * names for it.
 *
 * @see {@link AppliedRewrite.Encoded} for fields such as `rewrite` and `pass`
 * @category models
 */
export class AppliedRewrite extends S.Opaque<AppliedRewrite, { readonly brand: unique symbol }>()(
  S.Struct({
    rewrite: Rewrite.pipe(S.annotateKey({ description: "The rewrite written" })),
    pass: FromOne.pipe(S.annotateKey({ description: "The pass that wrote it, from 1" })),
    line: FromOne.pipe(S.annotateKey({ description: "The line it stands on, from 1, in the text that pass read" }))
  }).pipe(
    $I.annotate("AppliedRewrite", {
      description: "A rewrite written, with the pass that wrote it and the line it stands on"
    })
  )
) {}
export declare namespace AppliedRewrite {
  /**
   * `AppliedRewrite` on the wire.
   *
   * @see {@link AppliedRewrite} for the schema that checks fields such as `rewrite` and `pass`
   * @category models
   */
  export interface Encoded {
    readonly rewrite: Rewrite.Encoded
    readonly pass: number
    readonly line: number
  }
}

/**
 * One file to fix: its path from the root, its text, and the files of the kit held by their hashes
 *
 * **Details**
 *
 * `file` is the path from the repository's root, as a law's `leftOut` and `readsFile` read it. `hashedKit` lists the
 * files beep-effect's kit holds by their hashes, which a law that leaves the kit out does not fix. `ledgered` names,
 * by their check names, the laws whose ledger holds places for the file, which do not fix it: the whole tree's check
 * would refuse the number the fix lowered until the ledger is lowered too. It starts empty.
 *
 * @see {@link FixSubject.Encoded} for fields such as `file` and `source`
 * @category models
 */
export class FixSubject extends S.Opaque<FixSubject, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    source: S.String.pipe(S.annotateKey({ description: "Its text, as the fixes read it" })),
    hashedKit: S.Array(S.String.pipe(S.annotateKey({ description: "One file of the kit, from the root" }))).pipe(
      S.annotateKey({ description: "The files beep-effect's kit holds by their hashes, from the root" })
    ),
    ledgered: S.Array(S.String.pipe(S.annotateKey({ description: "One law's check name" }))).pipe(
      S.annotateKey({ description: "The laws whose ledger holds places for the file, by their check names" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultKey(Effect.succeed([]))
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
   * @see {@link FixSubject} for the schema that checks fields such as `file` and `source`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly source: string
    readonly hashedKit: ReadonlyArray<string>
    readonly ledgered?: ReadonlyArray<string>
  }
}

/**
 * Whether the runner fixes a file a law's ledger holds places for
 *
 * **Details**
 *
 * `Guarded`, which the edit hook and `lint:fix` run with: the law's fix leaves such a file alone, so the whole tree's
 * check never finds a number lower than its ledger's. `Bypassed`: the law's fix rewrites it too, for a sweep, which
 * lowers the ledger in the same change.
 *
 * @see {@link LedgerGuard.Encoded} for the input alternatives `"Guarded"` and `"Bypassed"`
 * @category models
 */
export const LedgerGuard = LiteralKit(["Guarded", "Bypassed"]).pipe(
  $I.annotate("LedgerGuard", { description: "Whether the runner fixes a file a law's ledger holds places for" })
)

export type LedgerGuard = typeof LedgerGuard.Type

export declare namespace LedgerGuard {
  /**
   * `LedgerGuard` as it is written.
   *
   * @see {@link LedgerGuard} for the schema that distinguishes the cases `"Guarded"` and `"Bypassed"`
   * @category models
   */
  export type Encoded = "Guarded" | "Bypassed"
}

/**
 * A repair of the imports law that wrote
 *
 * **Details**
 *
 * `Effect`: an Effect import made whole from its module's own path under its one name. The law's path repair is not
 * one of them: it can point an import at another module.
 *
 * @see {@link ImportRepair.Encoded} for the `"Effect"` input for ImportRepair
 * @category models
 */
export const ImportRepair = LiteralKit(["Effect"]).pipe(
  $I.annotate("ImportRepair", { description: "A repair of the imports law that wrote" })
)

export type ImportRepair = typeof ImportRepair.Type

export declare namespace ImportRepair {
  /**
   * `ImportRepair` as it is written.
   *
   * @see {@link ImportRepair} for the schema that checks the `"Effect"` input for ImportRepair
   * @category models
   */
  export type Encoded = "Effect"
}

/**
 * What the imports law's repairs made of one text
 *
 * **Details**
 *
 * The text, and the repairs that changed it, in the order they ran.
 *
 * @see {@link ImportsRepaired.Encoded} for the `text` and `repaired` fields
 * @category models
 */
export class ImportsRepaired extends S.Opaque<ImportsRepaired, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The text after the repairs" })),
    repaired: S.Array(ImportRepair.pipe(S.annotateKey({ description: "One repair that changed the text" }))).pipe(
      S.annotateKey({ description: "The repairs that changed the text, in the order they ran" })
    )
  }).pipe($I.annotate("ImportsRepaired", { description: "What the imports law's repairs made of one text" }))
) {}

export declare namespace ImportsRepaired {
  /**
   * `ImportsRepaired` as it is written.
   *
   * @see {@link ImportsRepaired} for the schema that checks the `text` and `repaired` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly repaired: ReadonlyArray<ImportRepair.Encoded>
  }
}

/**
 * What the safe fixes made of one file
 *
 * **Details**
 *
 * `text` is the file's text after the rewrites that were kept; once a rewrite is written, the runner has parsed it.
 * Nothing formats it. `applied` holds every rewrite written, pass after pass, each with its pass and line. `deferred`
 * and `failed` hold what the last pass left and the laws whose fix stopped in it. `passes` counts the passes that read
 * the text and gave it to the fixes: none when no fix reads the file or the text given could not be read. `end` says
 * how it ended.
 *
 * @see {@link FixOutcome.Encoded} for fields such as `text` and `applied`
 * @category models
 */
export class FixOutcome extends S.Opaque<FixOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The file's text after the rewrites that were kept" })),
    applied: S.Array(AppliedRewrite).pipe(S.annotateKey({ description: "Every rewrite written, pass after pass" })),
    deferred: S.Array(Deferral.pipe(S.annotateKey({ description: "One rewrite not written, with why" }))).pipe(
      S.annotateKey({ description: "The rewrites the last pass did not write, each with why" })
    ),
    failed: S.Array(FixFailure).pipe(S.annotateKey({ description: "The laws whose fix stopped in the last pass" })),
    passes: S.Natural.pipe(S.annotateKey({ description: "How many passes read the text and gave it to the fixes" })),
    end: FixEnd.pipe(S.annotateKey({ description: "How the fixing ended" }))
  }).pipe($I.annotate("FixOutcome", { description: "What the safe fixes made of one file" }))
) {}
export declare namespace FixOutcome {
  /**
   * `FixOutcome` on the wire.
   *
   * @see {@link FixOutcome} for the schema that checks fields such as `text` and `applied`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly applied: ReadonlyArray<AppliedRewrite.Encoded>
    readonly deferred: ReadonlyArray<Deferral.Encoded>
    readonly failed: ReadonlyArray<FixFailure.Encoded>
    readonly passes: number
    readonly end: FixEnd.Encoded
  }
}
