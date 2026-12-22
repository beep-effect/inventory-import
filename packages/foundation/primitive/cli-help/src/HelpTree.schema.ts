/**
 * The help of a command tree as data: its commands, descriptions, flags, arguments and examples.
 *
 * **Details**
 *
 * The CLI writes its tree as JSON for `beep` to read without importing the CLI. A `HelpGap` records a missing
 * description or command example so help and the generated command documentation use the same source.
 * decision: 2026-12-03-a-clis-help-is-read-through-a-shared-package
 * decision: 2026-12-03-help-is-the-source-of-the-commands-documentation
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/** A description, which the help leaves out when the command, flag or argument has none. */
const description = (of: string) =>
  S.String.pipe(
    S.annotateKey({ description: `What --help says of the ${of}, when it says anything` }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )

/**
 * One flag of a command, as --help shows it
 *
 * **Details**
 *
 * One flag of a command, declared on that command.
 *
 * @see {@link FlagHelp.Encoded} for fields such as `name` and `aliases`
 * @category models
 */
export class FlagHelp extends S.Opaque<FlagHelp, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The flag's name, without its dashes" })),
    aliases: S.Array(S.String).pipe(S.annotateKey({ description: "Its other names, without their dashes" })),
    type: S.String.pipe(S.annotateKey({ description: "The value it takes, as --help names it" })),
    description: description("flag"),
    required: S.Boolean.pipe(S.annotateKey({ description: "Whether a call must give it" }))
  }).pipe($I.annotate("FlagHelp", { description: "One flag of a command, as --help shows it" }))
) {}
export declare namespace FlagHelp {
  /**
   * The flag spelling and optional description as printed by the command tree.
   *
   * @see {@link FlagHelp} for the schema that checks fields such as `name` and `aliases`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly aliases: ReadonlyArray<string>
    readonly type: string
    readonly description?: string
    readonly required: boolean
  }
}

/**
 * One positional argument of a command, as --help shows it
 *
 * **Details**
 *
 * One positional argument of a command.
 *
 * @see {@link ArgumentHelp.Encoded} for fields such as `name` and `type`
 * @category models
 */
export class ArgumentHelp extends S.Opaque<ArgumentHelp, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The argument's name, as --help shows it between < and >" })),
    type: S.String.pipe(S.annotateKey({ description: "The value it takes, as --help names it" })),
    description: description("argument"),
    required: S.Boolean.pipe(S.annotateKey({ description: "Whether a call must give it" })),
    variadic: S.Boolean.pipe(S.annotateKey({ description: "Whether it takes any number of values" }))
  }).pipe($I.annotate("ArgumentHelp", { description: "One positional argument of a command, as --help shows it" }))
) {}
export declare namespace ArgumentHelp {
  /**
   * A positional argument's name and optional description.
   *
   * @see {@link ArgumentHelp} for the schema that checks fields such as `name` and `type`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly type: string
    readonly description?: string
    readonly required: boolean
    readonly variadic: boolean
  }
}

/**
 * One example of a command, as --help shows it
 *
 * **Details**
 *
 * One example of a command: a whole line a person can type, and what it does.
 *
 * @see {@link ExampleHelp.Encoded} for the `command` and `description` fields
 * @category models
 */
export class ExampleHelp extends S.Opaque<ExampleHelp, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.String.pipe(S.annotateKey({ description: "The line, from its door: bun run beep laws keys" })),
    description: description("example")
  }).pipe($I.annotate("ExampleHelp", { description: "One example of a command, as --help shows it" }))
) {}
export declare namespace ExampleHelp {
  /**
   * An example invocation and the text explaining the task it performs.
   *
   * @see {@link ExampleHelp} for the schema that checks the `command` and `description` fields
   * @category models
   */
  export interface Encoded {
    readonly command: string
    readonly description?: string
  }
}

/**
 * One command of a tree, as --help shows it
 *
 * **Details**
 *
 * One command of a tree, the root and each group among them, in the order `--help` lists them.
 *
 * @see {@link CommandHelp.Encoded} for fields such as `path` and `description`
 * @category models
 */
export class CommandHelp extends S.Opaque<CommandHelp, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.NonEmptyArray(S.String).pipe(
      S.annotateKey({ description: "The command's words from the root's name: [beep, check, run]" })
    ),
    description: description("command"),
    group: S.String.pipe(
      S.annotateKey({ description: "The heading its parent's --help lists it under, when there is one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    flags: S.Array(FlagHelp).pipe(S.annotateKey({ description: "The flags declared on the command" })),
    arguments: S.Array(ArgumentHelp).pipe(S.annotateKey({ description: "Its positional arguments, in order" })),
    examples: S.Array(ExampleHelp).pipe(S.annotateKey({ description: "Its examples, in order" }))
  }).pipe($I.annotate("CommandHelp", { description: "One command of a tree, as --help shows it" }))
) {}
export declare namespace CommandHelp {
  /**
   * One command's words, description, flags, arguments and examples.
   *
   * @see {@link CommandHelp} for the schema that checks fields such as `path` and `description`
   * @category models
   */
  export interface Encoded {
    readonly path: readonly [string, ...ReadonlyArray<string>]
    readonly description?: string
    readonly group?: string
    readonly flags: ReadonlyArray<FlagHelp.Encoded>
    readonly arguments: ReadonlyArray<ArgumentHelp.Encoded>
    readonly examples: ReadonlyArray<ExampleHelp.Encoded>
  }
}

/**
 * The help of one CLI, every command of it, as data
 *
 * **Details**
 *
 * The help of one CLI: the words a person types to reach its root from the repository's root, and every command.
 *
 * @see {@link HelpTree.Encoded} for the `door` and `commands` fields
 * @category models
 */
export class HelpTree extends S.Opaque<HelpTree, { readonly brand: unique symbol }>()(
  S.Struct({
    door: S.NonEmptyString.pipe(
      S.annotateKey({ description: "What a person types for the CLI's root: bun run beep, bun run beep app" })
    ),
    commands: S.Array(CommandHelp).pipe(
      S.annotateKey({ description: "Every command a person can reach, the root first, as --help lists them" })
    )
  }).pipe($I.annotate("HelpTree", { description: "The help of one CLI, every command of it, as data" }))
) {
  static readonly FromJson = S.fromJsonString(HelpTree).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}
export declare namespace HelpTree {
  /**
   * A CLI's invocation prefix and the command records sent to the help reader.
   *
   * @see {@link HelpTree} for the schema that checks the `door` and `commands` fields
   * @category models
   */
  export interface Encoded {
    readonly door: string
    readonly commands: ReadonlyArray<CommandHelp.Encoded>
  }
}

/**
 * One example of a command, before its line is known
 *
 * **Details**
 *
 * An example as a command's own file writes it: the words after the command's path, and what the line does. The door
 * and the path come from where the command is mounted (`withExamplesAt`).
 *
 * @see {@link CommandExample.Encoded} for the `words` and `does` fields
 * @category models
 */
export class CommandExample extends S.Opaque<CommandExample, { readonly brand: unique symbol }>()(
  S.Struct({
    words: S.String.pipe(
      S.annotateKey({ description: "The flags and arguments after the command's path; none for the bare command" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    does: S.NonEmptyString.pipe(S.annotateKey({ description: "What the line does, as a sentence" }))
  }).pipe($I.annotate("CommandExample", { description: "One example of a command, before its line is known" }))
) {}
export declare namespace CommandExample {
  /**
   * The invocation words and explanation used to add an example to a command.
   *
   * @see {@link CommandExample} for the schema that checks the `words` and `does` fields
   * @category models
   */
  export interface Encoded {
    readonly words: string
    readonly does: string
  }
  /**
   * What `CommandExample.make` takes: the words may be left out, for the bare command.
   *
   * @category models
   */
  export interface Input {
    readonly words?: string
    readonly does: string
  }
}

/**
 * The line a person types for a command: the tree's door, then the command's words after the root's name.
 *
 * **Details**
 *
 * `tree` — The command's tree.
 *
 * `command` — The command.
 *
 * Returns the line, such as `bun run beep check run`.
 *
 * @category formatting
 */
export const commandLine = (options: { readonly tree: HelpTree; readonly command: CommandHelp }): string =>
  A.join([options.tree.door, ...A.drop(options.command.path, 1)], " ")

/**
 * What a command's --help lacks, named by the line that reaches it
 *
 * **Details**
 *
 * What a tree lacks: a command, a flag or an argument with no description, or a command with no example.
 *
 * @see {@link HelpGap.Encoded} for the input alternatives including `CommandDescription.Encoded` and `CommandExample.Encoded`
 * @category models
 */
export const HelpGap = S.TaggedUnion({
  CommandDescription: { line: S.String },
  CommandExample: { line: S.String },
  FlagDescription: { line: S.String, flag: S.String },
  ArgumentDescription: { line: S.String, argument: S.String }
}).pipe(
  $I.annotate("HelpGap", { description: "What a command's --help lacks, named by the line that reaches it" }),
  withStatics((schema) => ({
    /**
     * A gap as one sentence: the line, what it lacks, and the call that gives it.
     *
     * **Example** (Saying a command has no description)
     *
     * ```ts
     * import { HelpGap } from "@beep/cli-help/HelpTree"
     *
     * HelpGap.gapSentence(HelpGap.cases.CommandDescription.make({ line: "bun run beep check" }))
     * // => "`bun run beep check` has no description: give it one with Command.withDescription"
     * ```
     *
     * @category formatting
     */
    gapSentence: schema.match({
      CommandDescription: ({ line }) => `\`${line}\` has no description: give it one with Command.withDescription`,
      CommandExample: ({ line }) => `\`${line}\` has no example: give it one with example from the CLI's Door.data.ts`,
      FlagDescription: ({ line, flag }) =>
        `\`${line}\`'s flag --${flag} has no description: give it one with Flag.withDescription`,
      ArgumentDescription: ({ line, argument }) =>
        `\`${line}\`'s argument <${argument}> has no description: give it one with Argument.withDescription`
    })
  }))
)
export type HelpGap = typeof HelpGap.Type
export declare namespace HelpGap {
  /**
   * A reachable command with no description.
   *
   * @category models
   */
  export type CommandDescription = Extract<HelpGap, { readonly _tag: "CommandDescription" }>
  /**
   * The wire representation of a missing command description.
   *
   * @category models
   */
  export namespace CommandDescription {
    /**
     * The invocation for the command whose description is missing.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CommandDescription"
      readonly line: string
    }
  }
  /**
   * A reachable command with no usage example.
   *
   * @category models
   */
  export type CommandExample = Extract<HelpGap, { readonly _tag: "CommandExample" }>
  /**
   * The wire representation of a missing command example.
   *
   * @category models
   */
  export namespace CommandExample {
    /**
     * The invocation for the command whose example is missing.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CommandExample"
      readonly line: string
    }
  }
  /**
   * A named flag with no description on its command.
   *
   * @category models
   */
  export type FlagDescription = Extract<HelpGap, { readonly _tag: "FlagDescription" }>
  /**
   * The wire representation of a missing flag description.
   *
   * @category models
   */
  export namespace FlagDescription {
    /**
     * The command invocation and flag spelling that need a description.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "FlagDescription"
      readonly line: string
      readonly flag: string
    }
  }
  /**
   * A positional argument with no description on its command.
   *
   * @category models
   */
  export type ArgumentDescription = Extract<HelpGap, { readonly _tag: "ArgumentDescription" }>
  /**
   * The wire representation of a missing argument description.
   *
   * @category models
   */
  export namespace ArgumentDescription {
    /**
     * The command invocation and argument name that need a description.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ArgumentDescription"
      readonly line: string
      readonly argument: string
    }
  }
  /**
   * A tagged description or example gap in the published command tree.
   *
   * @see {@link HelpGap} for the schema that distinguishes the cases including `CommandDescription.Encoded` and `CommandExample.Encoded`
   * @category models
   */
  export type Encoded =
    | CommandDescription.Encoded
    | CommandExample.Encoded
    | FlagDescription.Encoded
    | ArgumentDescription.Encoded
}
