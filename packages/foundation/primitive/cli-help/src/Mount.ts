/**
 * The two things a CLI mounts from this package: its examples, each a line written from the CLI's door and the
 * command's path wherever the command sits, and the unlisted `help-tree` command, which prints the CLI's `HelpTree` as
 * JSON for `beep` to read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CommandExample, HelpTree } from "./HelpTree.schema.ts"
import { helpTreeOf } from "./Walk.rules.ts"

/**
 * A command's examples, each line the CLI's door, the command's path after the root's name, then the example's words.
 *
 * **Details**
 *
 * `options.door` — What a person types for the CLI's root: `bun run beep`.
 *
 * `options.examples` — The examples, at least one.
 *
 * Returns the combinator that sets them.
 *
 *
 * @category combinators
 */
export const withExamplesAt = (options: {
  readonly door: string
  readonly examples: A.NonEmptyReadonlyArray<CommandExample>
}) =>
  Command.withExamples(({ commandPath }) =>
    A.map(options.examples, (example) => ({
      command: A.join(A.filter([options.door, ...A.drop(commandPath, 1), example.words], Str.isNonEmpty), " "),
      description: example.does
    }))
  )

/**
 * A CLI's two example helpers, bound to its door: `example` sets one example on a command, `examples` several. Each
 * CLI makes them once, beside its root.
 *
 * **Details**
 *
 * `door` — What a person types for the CLI's root: `bun run beep`.
 *
 * Returns the two helpers.
 *
 *
 * @category combinators
 */
export const examplesAt = (door: string) => ({
  example: (example: CommandExample.Input) => withExamplesAt({ door, examples: [CommandExample.make(example)] }),
  examples: (examples: A.NonEmptyReadonlyArray<CommandExample.Input>) =>
    withExamplesAt({ door, examples: A.map(examples, (example) => CommandExample.make(example)) })
})

/** The tree as JSON text. */
const json = S.fromJsonString(HelpTree).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

/**
 * `help-tree`: prints the CLI's help as a `HelpTree` in JSON on one line. Unlisted: it is for `beep`, which reads the
 * help of the CLIs it starts this way.
 *
 * **Details**
 *
 * `options.root` — The CLI's root command, read when the command runs (the root holds this command).
 *
 * `options.door` — What a person types for the root from the repository's root.
 *
 * Returns the command.
 *
 * @category programs
 */
export const helpTreeCommand = (options: { readonly root: () => Command.Command.Any; readonly door: string }) =>
  Command.make("help-tree", {}, () =>
    Effect.flatMap(json.encodeEffect(helpTreeOf({ root: options.root(), door: options.door })), Console.log)
  ).pipe(
    Command.withDescription("Print this CLI's help, every command with its flags, arguments and examples, as JSON"),
    withExamplesAt({
      door: options.door,
      examples: [CommandExample.make({ does: "The tree as one line of JSON, which bun run beep docs check reads" })]
    }),
    Command.unlisted
  )
