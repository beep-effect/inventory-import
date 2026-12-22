/**
 * What the rule-checks part of `docs check` reads and finds: every numbered rule of a standard (a heading `## XX-N.`)
 * ends with one closing line, `Check: \`<command>\`` naming the command that holds it, or `Judged: <who>` naming who
 * judges it, and a `Check:` names a command there is.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

const fileKey = S.String.pipe(S.annotateKey({ description: "The standard, from the repository's root" }))
const lineKey = S.Int.pipe(S.annotateKey({ description: "The line, counted from 1" }))
const ruleKey = S.String.pipe(S.annotateKey({ description: "The rule's id, as its heading writes it: SF-1" }))

/**
 * One line of a standard, with its number
 *
 * **Details**
 *
 * One line of a standard: its number and its text.
 *
 * @see {@link StandardLine.Encoded} for the `line` and `text` fields
 * @category models
 */
export class StandardLine extends S.Opaque<StandardLine, { readonly brand: unique symbol }>()(
  S.Struct({
    line: lineKey,
    text: S.String.pipe(S.annotateKey({ description: "The line's text, as written" }))
  }).pipe($I.annotate("StandardLine", { description: "One line of a standard, with its number" }))
) {}

export declare namespace StandardLine {
  /**
   * The encoded value of `StandardLine`, written out.
   *
   * @see {@link StandardLine} for the schema that checks the `line` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly text: string
  }
}

/**
 * One numbered rule of a standard, with its closing lines
 *
 * **Details**
 *
 * One numbered rule of a standard, as `docs check` reads it: its id and heading line, every line of it that starts
 * `Check:` or `Judged:` outside a code block, and its last line that is not blank.
 *
 * @see {@link NumberedRule.Encoded} for fields such as `id` and `line`
 * @see {@link StandardLine} for each closing line and the last nonblank line of the rule
 * @category models
 */
export class NumberedRule extends S.Opaque<NumberedRule, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ruleKey,
    line: S.Int.pipe(S.annotateKey({ description: "The line of the rule's heading, counted from 1" })),
    closings: S.Array(StandardLine).pipe(
      S.annotateKey({ description: "Each line of the rule that starts Check: or Judged:, outside a code block" })
    ),
    last: StandardLine.pipe(
      S.annotateKey({ description: "The rule's last line that is not blank; none when the rule is only its heading" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("NumberedRule", { description: "One numbered rule of a standard, with its closing lines" }))
) {}

export declare namespace NumberedRule {
  /**
   * The encoded value of `NumberedRule`, written out.
   *
   * @see {@link NumberedRule} for the schema that checks fields such as `id` and `line`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly line: number
    readonly closings: ReadonlyArray<StandardLine.Encoded>
    readonly last?: StandardLine.Encoded
  }
}

/**
 * A Check: naming its commands, or a Judged: naming who
 *
 * **Details**
 *
 * A rule's closing line, read: the commands that hold the rule, or who judges it.
 *
 * @see {@link RuleClosing.Encoded} for the input alternatives `Check.Encoded` and `Judged.Encoded`
 * @category models
 */
export const RuleClosing = S.TaggedUnion({
  Check: {
    commands: S.NonEmptyArray(S.String).pipe(
      S.annotateKey({ description: "Each command the line names, as written between its backticks" })
    )
  },
  Judged: {
    by: S.NonEmptyString.pipe(S.annotateKey({ description: "Who judges the rule, or by which review page" }))
  }
}).pipe($I.annotate("RuleClosing", { description: "A Check: naming its commands, or a Judged: naming who" }))

export type RuleClosing = typeof RuleClosing.Type

export declare namespace RuleClosing {
  /**
   * Narrows `RuleClosing` to records whose `_tag` is `"Check"`. Read the decoded payload from `commands`.
   *
   * @category models
   */
  export type Check = Extract<RuleClosing, { readonly _tag: "Check" }>
  /**
   * The wire representation of the `Check` case of `RuleClosing` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Check {
    /**
     * The `Check` case of `RuleClosing` in its serialized form, with `commands`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Check"
      readonly commands: readonly [string, ...ReadonlyArray<string>]
    }
  }
  /**
   * Narrows `RuleClosing` to records whose `_tag` is `"Judged"`. Read the decoded payload from `by`.
   *
   * @category models
   */
  export type Judged = Extract<RuleClosing, { readonly _tag: "Judged" }>
  /**
   * The wire representation of the `Judged` case of `RuleClosing` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Judged {
    /**
     * The `Judged` case of `RuleClosing` in its serialized form, with `by`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Judged"
      readonly by: string
    }
  }
  /**
   * The encoded form accepted by the `RuleClosing` schema.
   *
   * @see {@link RuleClosing} for the schema that distinguishes the cases `Check.Encoded` and `Judged.Encoded`
   * @category models
   */
  export type Encoded = Check.Encoded | Judged.Encoded
}

/**
 * The commands a Check: line may name
 *
 * **Details**
 *
 * The commands a `Check:` may name: the scripts of the root's `package.json`, each run as `bun run <script>`, and the
 * path of every command of `beep`'s help after its root, `laws dual` for `bun run beep laws dual`.
 *
 * @see {@link KnownCommands.Encoded} for the `scripts` and `beep` fields
 * @category models
 */
export class KnownCommands extends S.Opaque<KnownCommands, { readonly brand: unique symbol }>()(
  S.Struct({
    scripts: S.HashSet(S.String).pipe(S.annotateKey({ description: "The scripts of the root's package.json" })),
    beep: S.HashSet(S.String).pipe(
      S.annotateKey({ description: "Each command of beep's help, its words after the root joined by a space" })
    )
  }).pipe($I.annotate("KnownCommands", { description: "The commands a Check: line may name" }))
) {}

export declare namespace KnownCommands {
  /**
   * The encoded value of `KnownCommands`, written out.
   *
   * @see {@link KnownCommands} for the schema that checks the `scripts` and `beep` fields
   * @category models
   */
  export interface Encoded {
    readonly scripts: HashSet.HashSet<string>
    readonly beep: HashSet.HashSet<string>
  }
}

/**
 * A numbered rule of a standard without its one closing line, or every rule with it
 *
 * **Details**
 *
 * What `docs check` finds of the numbered rules: a rule with no closing line, with more than one, with one that is not
 * its last line, with one of neither form, with a `Check:` that names no command there is, or every rule held.
 *
 * @see {@link RuleChecksFinding.Encoded} for the input alternatives including `Missing.Encoded` and `Several.Encoded`
 * @see {@link KnownCommands} for the commands a rule may cite
 * @see {@link RuleClosing} for the closing line the check expects
 * @category models
 */
export const RuleChecksFinding = S.TaggedUnion({
  Missing: { file: fileKey, line: lineKey, rule: ruleKey },
  Several: {
    file: fileKey,
    line: lineKey,
    rule: ruleKey,
    lines: S.Array(S.Int).pipe(S.annotateKey({ description: "The line of each closing line, counted from 1" }))
  },
  NotLast: { file: fileKey, line: lineKey, rule: ruleKey },
  Malformed: {
    file: fileKey,
    line: lineKey,
    rule: ruleKey,
    text: S.String.pipe(S.annotateKey({ description: "The closing line, as written" }))
  },
  UnknownCommand: {
    file: fileKey,
    line: lineKey,
    rule: ruleKey,
    command: S.String.pipe(S.annotateKey({ description: "The command the Check: names, which is none there is" }))
  },
  Held: {
    standards: S.Int.pipe(S.annotateKey({ description: "How many standards have numbered rules" })),
    checked: S.Int.pipe(S.annotateKey({ description: "How many rules end with a Check:" })),
    judged: S.Int.pipe(S.annotateKey({ description: "How many rules end with a Judged:" }))
  }
}).pipe(
  $I.annotate("RuleChecksFinding", {
    description: "A numbered rule of a standard without its one closing line, or every rule with it"
  })
)

export type RuleChecksFinding = typeof RuleChecksFinding.Type

export declare namespace RuleChecksFinding {
  /**
   * Narrows `RuleChecksFinding` to records whose `_tag` is `"Missing"`.
   *
   * @category models
   */
  export type Missing = Extract<RuleChecksFinding, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `RuleChecksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `RuleChecksFinding` in its serialized form, with `file`, `line`, `rule`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
      readonly line: number
      readonly rule: string
    }
  }
  /**
   * Narrows `RuleChecksFinding` to records whose `_tag` is `"Several"`.
   *
   * @category models
   */
  export type Several = Extract<RuleChecksFinding, { readonly _tag: "Several" }>
  /**
   * The wire representation of the `Several` case of `RuleChecksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Several {
    /**
     * The `Several` case of `RuleChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Several"
      readonly file: string
      readonly line: number
      readonly rule: string
      readonly lines: ReadonlyArray<number>
    }
  }
  /**
   * Narrows `RuleChecksFinding` to records whose `_tag` is `"NotLast"`.
   *
   * @category models
   */
  export type NotLast = Extract<RuleChecksFinding, { readonly _tag: "NotLast" }>
  /**
   * The wire representation of the `NotLast` case of `RuleChecksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotLast {
    /**
     * The `NotLast` case of `RuleChecksFinding` in its serialized form, with `file`, `line`, `rule`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotLast"
      readonly file: string
      readonly line: number
      readonly rule: string
    }
  }
  /**
   * Narrows `RuleChecksFinding` to records whose `_tag` is `"Malformed"`.
   *
   * @category models
   */
  export type Malformed = Extract<RuleChecksFinding, { readonly _tag: "Malformed" }>
  /**
   * The wire representation of the `Malformed` case of `RuleChecksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Malformed {
    /**
     * The `Malformed` case of `RuleChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Malformed"
      readonly file: string
      readonly line: number
      readonly rule: string
      readonly text: string
    }
  }
  /**
   * Narrows `RuleChecksFinding` to records whose `_tag` is `"UnknownCommand"`.
   *
   * @category models
   */
  export type UnknownCommand = Extract<RuleChecksFinding, { readonly _tag: "UnknownCommand" }>
  /**
   * The wire representation of the `UnknownCommand` case of `RuleChecksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownCommand {
    /**
     * The `UnknownCommand` case of `RuleChecksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownCommand"
      readonly file: string
      readonly line: number
      readonly rule: string
      readonly command: string
    }
  }
  /**
   * Narrows `RuleChecksFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<RuleChecksFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `RuleChecksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `RuleChecksFinding` in its serialized form, with `standards`, `checked`, `judged`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly standards: number
      readonly checked: number
      readonly judged: number
    }
  }
  /**
   * The encoded form accepted by the `RuleChecksFinding` schema.
   *
   * @see {@link RuleChecksFinding} for the schema that distinguishes the cases including `Missing.Encoded` and `Several.Encoded`
   * @category models
   */
  export type Encoded =
    | Missing.Encoded
    | Several.Encoded
    | NotLast.Encoded
    | Malformed.Encoded
    | UnknownCommand.Encoded
    | Held.Encoded
}
