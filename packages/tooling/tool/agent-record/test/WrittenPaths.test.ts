/**
 * The paths a text or a tool's input names, in each way that people, agents and tools write them. Every folder here is
 * invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Path from "effect/Path"

import { makeWrittenPaths } from "../src/WrittenPaths.rules.ts"

const home = "/home/x"
const work = `${home}/work/app`
const file = `${home}/clients/acme/a.md`

const reader = Effect.map(Path.Path, (path) =>
  makeWrittenPaths({ path, home, folders: [`${home}/clients/acme`, `${home}/My Client`] })
)

layer(NodeServices.layer)("the paths that a text names", (it) => {
  it.effect(
    "finds a file in a command, however its path is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const commands = [
        `cat ${file}`,
        "cat ~/clients/acme/a.md",
        `cat "$HOME/clients/acme/a.md"`,
        `cat "$HOME"/clients/acme/a.md`,
        "cat ${HOME}/'clients'/acme/a.md",
        "cat ../../clients/acme/a.md",
        "cat ~/clients/{zenith,acme}/a.md",
        "cat ~/{work,clients}/{zenith,acme}/a.md",
        "cd ~/clients && cat acme/a.md",
        "cd ../../clients; cd acme; cat ./a.md",
        "git -C ~/clients/acme show HEAD:./a.md",
        "tool --out=~/clients/acme/a.md",
        `node -e 'read("${file}")'`,
        `echo x >${file}`
      ]
      deepStrictEqual(
        A.filter(commands, (command) => !A.contains(inInput({ value: { command }, from: work }), file)),
        []
      )
    })
  )

  it.effect(
    "finds a folder with a space, and a value that starts in the folder beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const spaced = `${home}/My Client`
      const inputs = [
        { command: `cat "${spaced}/a b.md"` },
        { command: String.raw`cat ~/My\ Client/a.md` },
        { command: `cd ~ && ls "My Client"` },
        { pattern: "My Client/**/*.md", path: home }
      ]
      deepStrictEqual(
        A.filter(inputs, (value) => !A.contains(inInput({ value, from: work }), spaced)),
        []
      )
      const whole = inInput({ value: { file_path: `${spaced}/a b.md` }, from: work })
      deepStrictEqual(A.contains(whole, `${spaced}/a b.md`), true)
      const beside = inInput({ value: { path: `${home}/clients`, glob: "acme/a.md" }, from: work })
      deepStrictEqual(A.contains(beside, file), true)
    })
  )

  it.effect(
    "finds a file in typed words, without the mark that ends the sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inText } = yield* reader
      const said = ["Read ~/clients/acme/a.md.", "Is it in (~/clients/acme/a.md)?", "see @~/clients/acme/a.md, please"]
      deepStrictEqual(
        A.filter(said, (text) => !A.contains(inText({ text, from: work }), file)),
        []
      )
    })
  )

  it.effect(
    "leaves out what a tool was given to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const value = { file_path: `${work}/a.md`, content: file, edits: [{ old_string: file, new_string: file }] }
      deepStrictEqual(A.contains(inInput({ value, from: work }), file), false)
    })
  )
})
