/**
 * The failure laws (goals/failures-said): each refuses a broken case, passes the form it asks for, and reads no test.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { render } from "../src/Report.schema.ts"
import {
  causeString,
  causeStringSentence,
  causeStringSpec,
  squash,
  squashSentence,
  squashSpec,
  swallow,
  swallowSentence,
  swallowSpec
} from "../src/commands/Laws/Failures.check.ts"
import { causeStrings, squashes, swallows } from "../src/commands/Laws/internal/failuresCode.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

const squashed: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> => readListed({ file, source }, squashes).found)

const stringed: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> => readListed({ file, source }, causeStrings).found)

describe("laws squash", () => {
  it("refuses Cause.squash called and passed to a pipe", () => {
    const source = `${header}import * as Cause from "effect/Cause"
declare const cause: Cause.Cause<string>
export const a = Cause.squash(cause)
export const b = cause.pipe(Cause.squash)
`
    expect(squashed("packages/x/src/a.ts", source)).toEqual([8, 9])
  })

  it("passes the other readers of a cause, a squash of another module, and a test", () => {
    const source = `${header}import * as Cause from "effect/Cause"
declare const cause: Cause.Cause<string>
declare const Other: { readonly squash: (u: unknown) => unknown }
export const a = Cause.findErrorOption(cause)
export const b = Cause.pretty(cause)
export const c = Other.squash(cause)
`
    expect(squashed("packages/x/src/a.ts", source)).toEqual([])
    const inTest = `import * as Cause from "effect/Cause"\nexport const a = Cause.squash(Cause.fail(1))\n`
    expect(squashed("packages/x/test/a.test.ts", inTest)).toEqual([])
  })
})

describe("laws cause-string", () => {
  it("refuses String(cause), String(x.cause) and a cause in a template", () => {
    const source = `${header}declare const cause: unknown
declare const failure: { readonly cause: unknown }
export const a = String(cause)
export const b = String(failure.cause)
export const c = \`could not be read: \${cause}\`
`
    expect(stringed("packages/x/src/a.ts", source)).toEqual([8, 9, 10])
  })

  it("passes Formatter.format, String of another name, and a test", () => {
    const source = `${header}import * as Formatter from "effect/Formatter"
declare const cause: unknown
declare const count: number
export const a = Formatter.format(cause)
export const b = String(count)
export const c = \`\${count} rows\`
`
    expect(stringed("packages/x/src/a.ts", source)).toEqual([])
    expect(stringed("packages/x/test/a.test.ts", "export const a = (cause: unknown) => String(cause)\n")).toEqual([])
  })
})

const swallowed: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> => readListed({ file, source }, swallows).found)

describe("laws swallow", () => {
  it("refuses a bare Effect.ignore and ignoreCause, called or piped, and a .catch that does nothing", () => {
    const source = `${header}import * as Effect from "effect/Effect"
declare const task: Effect.Effect<void, string>
declare const sent: Promise<void>
export const a = task.pipe(Effect.ignore)
export const b = Effect.ignore(task)
export const c = task.pipe(Effect.ignoreCause)
export const d = task.pipe(Effect.ignore({ message: "no level" }))
export const e = sent.catch(() => {})
export const f = sent.catch(() => undefined)
`
    expect(swallowed("packages/x/src/a.ts", source)).toEqual([9, 10, 11, 12, 13, 14])
  })

  it("passes a swallow that names its level, a .catch that does something, Effect.catch, and a test", () => {
    const source = `${header}import * as Effect from "effect/Effect"
declare const task: Effect.Effect<void, string>
declare const sent: Promise<void>
declare const note: (cause: unknown) => void
export const a = task.pipe(Effect.ignore({ log: "Warn", message: "dropped" }))
export const b = Effect.ignore(task, { log: "Debug" })
export const c = task.pipe(Effect.ignoreCause({ log: "Debug" }))
export const d = sent.catch((cause: unknown) => {
  note(cause)
})
export const e = task.pipe(Effect.catch(() => Effect.void))
`
    expect(swallowed("packages/x/src/a.ts", source)).toEqual([])
    const inTest = `import * as Effect from "effect/Effect"\nexport const a = Effect.fail(1).pipe(Effect.ignore)\n`
    expect(swallowed("packages/x/test/a.test.ts", inTest)).toEqual([])
  })
})

describe("the failure laws over a repository", () => {
  it.effect("with no ledger, refuses every place and names the line with what to write", () =>
    Effect.gen(function* () {
      const said = yield* inTree(
        {
          "packages/x/src/a.ts": `${header}import * as Cause from "effect/Cause"\nexport const a = Cause.squash(Cause.fail(1))\n`,
          "packages/x/src/d.ts": `${header}import * as Effect from "effect/Effect"\nexport const d = Effect.fail(1).pipe(Effect.ignore)\n`,
          "packages/x/src/b.ts": `${header}export const b = (cause: unknown) => String(cause)\n`,
          "packages/x/test/c.test.ts": `import * as Cause from "effect/Cause"\nexport const c = (cause: Cause.Cause<1>) => String(Cause.squash(cause))\n`
        },
        Effect.gen(function* () {
          yield* onMain()
          const squashedHere = yield* squash([])
          const stringedHere = yield* causeString([])
          const swallowedHere = yield* swallow([])
          return {
            swallow: printed(render(swallowSentence)(swallowedHere)),
            squash: printed(render(squashSentence)(squashedHere)),
            string: printed(render(causeStringSentence)(stringedHere))
          }
        })
      )
      expect(said.squash).toContain(`err: packages/x/src/a.ts:7  ${squashSpec.instead}`)
      expect(said.string).toContain(`err: packages/x/src/b.ts:6  ${causeStringSpec.instead}`)
      expect(said.swallow).toContain(`err: packages/x/src/d.ts:7  ${swallowSpec.instead}`)
      expect(A.join([...said.squash, ...said.string], "\n")).not.toContain("c.test.ts")
    })
  )
})
