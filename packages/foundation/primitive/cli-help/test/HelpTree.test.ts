/**
 * The walk reads a tree as `--help` lists it, examples are written from the door and the path, a tree survives its
 * JSON, and what a tree lacks is named, one sentence each.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { CommandExample, HelpTree, gapSentence } from "@beep/cli-help/HelpTree"
import { helpTreeCommand, withExamplesAt } from "@beep/cli-help/Mount"
import { gapsOf, helpTreeOf } from "@beep/cli-help/Walk"

const door = "bun run tool"
const examples = (does: string) => withExamplesAt({ door, examples: [CommandExample.make({ words: "--fast", does })] })

const whole = Command.make("run", {
  fast: Flag.Boolean("fast").pipe(Flag.withDescription("Skip the slow part")),
  file: Argument.String("file").pipe(Argument.withDescription("The file to run"))
}).pipe(Command.withDescription("Run one file"), examples("Runs it fast"))

const bare = Command.make("bare", {
  loud: Flag.Boolean("loud"),
  name: Argument.String("name")
})

const tool = Command.make("tool").pipe(
  Command.withDescription("The tool"),
  examples("Starts the tool"),
  Command.withSubcommands([
    { group: "Daily", commands: [whole] },
    bare,
    helpTreeCommand({ root: (): Command.Command.Any => tool, door })
  ])
)

describe("helpTreeOf", () => {
  it("lists every listed command, the root first and the commands of no group before a group's, with its flags, arguments, examples and group", () => {
    const tree = helpTreeOf({ root: tool, door })
    expect(A.map(tree.commands, (command) => A.join(command.path, " "))).toEqual(["tool", "tool bare", "tool run"])
    const run = tree.commands[2]
    assertDefined(run)
    expect(run.group).toEqual(O.some("Daily"))
    expect(A.map(run.flags, (flag) => [flag.name, flag.description])).toEqual([["fast", O.some("Skip the slow part")]])
    expect(A.map(run.arguments, (argument) => [argument.name, argument.description])).toEqual([
      ["file", O.some("The file to run")]
    ])
    expect(A.map(run.examples, (example) => [example.command, example.description])).toEqual([
      ["bun run tool run --fast", O.some("Runs it fast")]
    ])
  })

  it.effect(
    "a tree comes back whole from its JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const json = S.fromJsonString(HelpTree)
      const tree = helpTreeOf({ root: tool, door })
      const text = yield* S.encodeEffect(json)(tree)
      const back = yield* S.decodeEffect(json)(text)
      expect(back).toEqual(tree)
    })
  )
})

describe("gapsOf", () => {
  it("names each command, flag and argument with no description and each command with no example", () => {
    expect(A.map(gapsOf(helpTreeOf({ root: tool, door })), gapSentence)).toEqual([
      "`bun run tool bare` has no description: give it one with Command.withDescription",
      "`bun run tool bare`'s flag --loud has no description: give it one with Flag.withDescription",
      "`bun run tool bare`'s argument <name> has no description: give it one with Argument.withDescription",
      "`bun run tool bare` has no example: give it one with example from the CLI's Door.data.ts"
    ])
  })
})
