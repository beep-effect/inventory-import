/**
 * `process-exits:check`: it refuses `process.exit` and a write to
 * `process.exitCode` through any binding of the process, in a helper as in an entry point, and passes a status read,
 * a child's status, a shadowing object, a program held in a string and the crash fixture's own signal.
 *
 * decision: 2026-12-05-process-exits-scope
 *
 * decision: 2026-12-09-process-exits-guard-runner
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { processExits, processExitsSentence, processExitsSpec } from "../src/commands/Laws/ProcessExits.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { processExitPlaces } from "../src/commands/Laws/internal/processExitsCode.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

/** The lines of each place in `source`, its header taking lines 1 to 5. */
const places = (source: string) =>
  foundIn(readListed({ file: "packages/x/src/a.ts", source: `${header}${source}` }, processExitPlaces))

describe("laws process-exits", () => {
  it("refuses the crash fixture as it stood: a status written on the default import", () => {
    const source = `import process from "node:process"
if (import.meta.main) {
  const [, , cwd] = process.argv
  if (cwd === undefined) {
    process.exitCode = 2
  }
}
`
    expect(places(source)).toEqual([10])
  })

  it("refuses the global process: called, read by literal key, through an optional chain and off globalThis", () => {
    const source = `process.exit(1)
process["exit"](2)
process?.exit(3)
globalThis.process.exit(4)
global.process["exitCode"] = 5
export const handOn = (done: Promise<number>) => done.then(process.exit)
`
    expect(places(source)).toEqual([6, 7, 8, 9, 10, 11])
  })

  it("refuses every write to the status: each operator, ++ and --, and through a pattern", () => {
    const source = `process.exitCode = 1
process.exitCode ||= 1
process.exitCode += 1
process.exitCode++
--process.exitCode
declare const result: { readonly code: number }
;({ code: process.exitCode } = result)
;[process.exitCode] = [1]
`
    expect(places(source)).toEqual([6, 7, 8, 9, 10, 12, 13])
  })

  it("refuses the process imported under another name, its exit taken by name, required and imported late", () => {
    const source = `import * as Proc from "node:process"
import proc from "process"
import { exit as quit, argv } from "node:process"
import { default as other } from "node:process"
Proc.exit(argv.length)
proc.exitCode = 2
quit(3)
other.exitCode = 4
Proc.default.exit(5)
const required = require("node:process")
required.exit(6)
const late = await import("node:process")
late.exitCode = 7
`
    expect(places(source)).toEqual([8, 10, 11, 12, 13, 14, 16, 18])
  })

  it("refuses the exit function and the process given another name by a const", () => {
    const source = `const runner = process
runner.exitCode = 1
const stop = process.exit
stop(2)
const { exit } = process
exit(3)
const { exit: leave, pid } = globalThis.process
leave(pid)
`
    expect(places(source)).toEqual([7, 8, 9, 10, 11, 12, 13])
  })

  it("refuses a status written in a helper, an arrow, a method and a nested block", () => {
    const source = `import * as Process from "node:process"
export const fail = (code: number) => {
  Process.exitCode = code
}
export function stop(code: number) {
  if (code > 0) {
    for (const _ of [code]) Process.exit(code)
  }
}
export class Runner {
  end(code: number) {
    process.exitCode = code
  }
}
`
    expect(places(source)).toEqual([8, 12, 17])
  })

  // Each is a file of its own: one name written plainly would have the whole file read.
  it("refuses an end whose name is written with an escape, wherever the name can stand", () => {
    const escaped = [
      "process.ex\\u0069t(1)",
      "process.\\u{65}xitCode = 1",
      'process["ex\\x69t"](1)',
      'process["ex\\it"](1)',
      "process[`ex\\u0069t`](1)",
      'const { "ex\\x69t": leave } = process',
      'import { ex\\u0069t as leave } from "node:process"',
      'import { "ex\\x69t" as leave } from "node:process"'
    ]
    expect(A.map(escaped, places)).toEqual(A.map(escaped, () => [6]))
  })

  it("passes a read of the status, a child's status, the crash fixture's signal and Effect's own exits", () => {
    const source = `import * as Effect from "effect/Effect"
import process from "node:process"
declare const child: { exitCode: number | null }
export const status = process.exitCode
export const childStatus = child.exitCode
child.exitCode = 3
export const ended = process.exitCode === 0 ? "ok" : "failed"
export const crash = () => process.kill(process.pid, "SIGKILL")
export const settled = Effect.exit(Effect.void)
export class Failure extends Error {
  readonly exitCode: number
  constructor(exitCode: number) {
    super("failed")
    this.exitCode = exitCode
  }
}
`
    expect(places(source)).toEqual([])
  })

  it("passes a program held in a string or a template for a child process, and the words in a comment", () => {
    const source = `// process.exit(1) would end the run
export const child = "console.error('said'); process.exit(2)"
export const standIn = \`process.stdout.write("x"); process.exitCode = 1\`
export const args = ["-e", "process.exit(3)"]
/** \`process.exitCode = 2\` is how the old fixture ended. */
export const documented = 1
`
    expect(places(source)).toEqual([])
  })

  it("passes an object of the same name in scope, and still refuses the global outside that scope", () => {
    const source = `export const local = () => {
  const process = { exit: (code: number) => code, exitCode: 0 }
  process.exit(1)
  process.exitCode = 2
}
export const parameter = (process: { exit: (code: number) => void }) => process.exit(3)
export function hoisted() {
  process.exit(4)
  var process = { exit: (code: number) => code }
}
export const caught = () => {
  try {
    return 1
  } catch (process) {
    return process
  }
}
process.exit(5)
`
    expect(places(source)).toEqual([23])
  })

  it("reads a process shadowed in one block only within that block", () => {
    const source = `{
  const process = { exitCode: 0 }
  process.exitCode = 1
}
process.exitCode = 2
`
    expect(places(source)).toEqual([10])
  })

  it.effect(
    "reads first-party code under .agents/ and leaves out the upstream skill bundles by name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const exits = `${header}process.exit(1)\n`
      const said = yield* inTree(
        {
          ".gitignore": "**/test/doc-examples/\n",
          "packages/x/test/doc-examples/Example.1.ts": exits,
          ".agents/skills/shadcn/scripts/coverage.mjs": exits,
          ".agents/skills/design-taste-frontend/scripts/draw.mjs": exits,
          ".agents/skills/extract-taste/measure.mjs": exits,
          ".agents/skills/ontology-foundational-auditor/scripts/validate.ts": exits,
          ".agents/skills/our-own/scripts/run.ts": exits,
          "vendor/copy/run.js": exits
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* processExits([])
          return A.join(printed(render(processExitsSentence)(found)), "\n")
        })
      )
      expect(said).not.toContain("doc-examples")
      expect(said).toContain("err: .agents/skills/our-own/scripts/run.ts:6")
      expect(
        A.filter(
          Str.split(said, "\n"),
          (line) => Str.startsWith("err: .agents/")(line) || Str.startsWith("err: vendor/")(line)
        )
      ).toEqual([expect.stringContaining("err: .agents/skills/our-own/scripts/run.ts:6")])
    })
  )

  it.effect(
    "names the guard runner's one place as its only exception, and passes a tree with no place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      expect(A.map(processExitsSpec.exceptions, ({ file, places }) => ({ file, places }))).toEqual([
        { file: "packages/tooling/tool/cli/src/commands/Guard/bin.main.ts", places: 1 }
      ])
      const said = yield* inTree(
        { "packages/x/src/a.ts": `${header}export const status = process.exitCode\n` },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* processExits([])
          return A.join(printed(render(processExitsSentence)(found)), "\n")
        })
      )
      expect(said).toContain("process-exits:check OK")
    })
  )
})
