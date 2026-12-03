/**
 * The help law of `docs check`: a command with no example, a flag or an argument with no description is refused with
 * a sentence naming the line that reaches it; whole help says how much it read; `beep`'s own tree is read in its
 * process with its door.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { helpTreeOf } from "@beep/cli-help/Walk"
import { rootCommand } from "@beep/repo-cli/Root"

import { door, example } from "../src/Door.data.ts"
import { helpFindings, helpSentence } from "../src/commands/Docs/Help.check.ts"

const described = Command.make("laws", {
  write: Flag.Boolean("write").pipe(Flag.withDescription("Repair, then check")),
  file: Argument.String("file").pipe(Argument.withDescription("Only this file"))
}).pipe(Command.withDescription("The laws"), example({ words: "--write", does: "Repairs, then checks" }))

const whole = Command.make("beep").pipe(
  Command.withDescription("The rules"),
  example({ words: "--help", does: "Lists the groups" }),
  Command.withSubcommands([described])
)

/** The same tree with one command that lacks its example, a flag's description and an argument's. */
const lacking = Command.make("beep").pipe(
  Command.withDescription("The rules"),
  example({ words: "--help", does: "Lists the groups" }),
  Command.withSubcommands([
    described,
    Command.make("keys", { write: Flag.Boolean("write"), file: Argument.String("file") }).pipe(
      Command.withDescription("Sorted keys")
    )
  ])
)

describe("the help law", () => {
  it("refuses each gap with a sentence naming the line, the part and the call that fills it", () => {
    const lines = A.map(helpFindings([helpTreeOf({ root: lacking, door })]), helpSentence)
    expect(A.map(lines, (line) => [line.to, line.text])).toEqual([
      [
        "Err",
        "docs:check FAIL  `bun run beep keys`'s flag --write has no description: give it one with Flag.withDescription"
      ],
      [
        "Err",
        "docs:check FAIL  `bun run beep keys`'s argument <file> has no description: give it one with Argument.withDescription"
      ],
      [
        "Err",
        "docs:check FAIL  `bun run beep keys` has no example: give it one with example from the CLI's Door.data.ts"
      ]
    ])
  })

  it("says how many CLIs and commands it read when their help is whole", () => {
    const tree = helpTreeOf({ root: whole, door })
    const lines = A.map(helpFindings([tree, tree]), helpSentence)
    expect(A.map(lines, (line) => [line.to, line.text])).toEqual([
      ["Out", "docs:check OK  the help of 2 CLIs is whole: 4 commands, each described with an example"]
    ])
  })

  it("reads beep's own tree with its door, the forwarding groups app and ontology among its commands", () => {
    const tree = helpTreeOf({ root: rootCommand, door })
    expect(tree.door).toBe("bun run beep")
    const groups = A.map(
      A.filter(tree.commands, (command) => command.path.length === 2),
      (command) => command.path[1]
    )
    expect(A.filter(groups, (group) => group === "app" || group === "ontology")).toEqual(["app", "ontology"])
  })
})
