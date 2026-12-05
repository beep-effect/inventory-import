/**
 * The walk that reads a `HelpTree` from an `effect/cli` command, through effect's own `CommandSpec`: the same data
 * `--help` renders, read without running the CLI. And the rule that names what a tree lacks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Str from "effect/String"
import type * as Command from "effect/cli/Command"
import * as CommandSpec from "effect/cli/CommandSpec"

import { ArgumentHelp, CommandHelp, ExampleHelp, FlagHelp, HelpGap, HelpTree, commandLine } from "./HelpTree.schema.ts"

/** A text --help shows, or none when it is missing or empty. */
const said = (text: string | undefined): O.Option<string> => O.filter(O.fromUndefinedOr(text), Str.isNonEmpty)

/** The path of every listed command under `command`, `command`'s own first, in the order --help lists them. */
const pathsOf = (options: {
  readonly command: Command.Command.Any
  readonly path: A.NonEmptyReadonlyArray<string>
}): ReadonlyArray<A.NonEmptyReadonlyArray<string>> =>
  A.prepend(
    A.flatMap(options.command.subcommands, (group) =>
      A.flatMap(
        A.filter(group.commands, (child: Command.Command.Any) => !child.unlisted),
        (child: Command.Command.Any) => pathsOf({ command: child, path: A.append(options.path, child.name) })
      )
    ),
    options.path
  )

/** Whether a flag is declared on the command itself, not inherited or one of the CLI's global flags. */
const declaredHere = (scope: CommandSpec.Scope): boolean =>
  Match.valueTags(scope, { Local: () => true, Inherited: () => false, Global: () => false })

/** The group a command's parent lists it under, read from the parent's spec. */
const groupOf = (options: {
  readonly root: Command.Command.Any
  readonly path: A.NonEmptyReadonlyArray<string>
}): O.Option<string> =>
  pipe(
    A.init(options.path),
    O.flatMap((parent) => CommandSpec.resolve(options.root, parent)),
    O.flatMap((spec) => A.findFirst(spec.subcommands, (child) => child.name === A.lastNonEmpty(options.path))),
    O.flatMap((child) => said(child.group))
  )

/** One command's help, from its spec. */
const commandHelp = (options: { readonly root: Command.Command.Any; readonly spec: CommandSpec.Spec }): CommandHelp =>
  CommandHelp.make({
    path: A.isReadonlyArrayNonEmpty(options.spec.path) ? options.spec.path : [options.root.name],
    description: said(options.spec.description),
    group: A.isReadonlyArrayNonEmpty(options.spec.path)
      ? groupOf({ root: options.root, path: options.spec.path })
      : O.none(),
    flags: A.map(
      A.filter(options.spec.flags, (flag) => declaredHere(flag.scope) && !flag.hidden),
      (flag) =>
        FlagHelp.make({
          name: flag.name,
          aliases: flag.aliases,
          type: flag.typeName,
          description: said(flag.description),
          required: flag.required
        })
    ),
    arguments: A.map(options.spec.arguments, (argument) =>
      ArgumentHelp.make({
        name: argument.name,
        type: argument.typeName,
        description: said(argument.description),
        required: argument.required,
        variadic: O.isSome(O.fromUndefinedOr(argument.variadic))
      })
    ),
    examples: A.map(options.spec.examples, (example) =>
      ExampleHelp.make({ command: example.command, description: said(example.description) })
    )
  })

/**
 * The help of a CLI: every listed command under its root, the root first, as `--help` lists them.
 *
 * **Details**
 *
 * `options.root` — The CLI's root command.
 *
 * `options.door` — What a person types for the root from the repository's root: `bun run beep`.
 *
 * Returns the tree.
 *
 * @category constructors
 */
export const helpTreeOf = (options: { readonly root: Command.Command.Any; readonly door: string }): HelpTree =>
  HelpTree.make({
    door: options.door,
    commands: A.flatMap(pathsOf({ command: options.root, path: [options.root.name] }), (path) =>
      CommandSpec.resolve(options.root, path).pipe(
        O.toArray,
        A.map((spec) => commandHelp({ root: options.root, spec }))
      )
    )
  })

/**
 * What a tree lacks, in the tree's order: per command, its description, then each flag's and argument's, then its
 * example.
 *
 * **Details**
 *
 * `tree` — The tree.
 *
 * Returns every gap; none when the tree's help is whole.
 *
 * @category getters
 */
export const gapsOf = (tree: HelpTree): ReadonlyArray<HelpGap> =>
  A.flatMap(tree.commands, (command) => {
    const line = commandLine({ tree, command })
    return [
      ...(O.isNone(command.description) ? [HelpGap.cases.CommandDescription.make({ line })] : []),
      ...A.map(
        A.filter(command.flags, (flag) => O.isNone(flag.description)),
        (flag) => HelpGap.cases.FlagDescription.make({ line, flag: flag.name })
      ),
      ...A.map(
        A.filter(command.arguments, (argument) => O.isNone(argument.description)),
        (argument) => HelpGap.cases.ArgumentDescription.make({ line, argument: argument.name })
      ),
      ...(A.isReadonlyArrayEmpty(command.examples) ? [HelpGap.cases.CommandExample.make({ line })] : [])
    ]
  })
