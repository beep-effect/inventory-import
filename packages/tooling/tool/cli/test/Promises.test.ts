/**
 * The Promise ban: each use is refused where it stands, a module's own `.then` or `.catch` passes, an entry point
 * may run an Effect as a Promise, and the lists only shrink.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { vi } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { promiseSentence, promises, promisesLedger, promisesProfile } from "../src/commands/Laws/Promises.check.ts"
import type { PromiseAt } from "../src/commands/Laws/internal/promiseCode.ts"
import { promiseReadIs, readPromises } from "../src/commands/Laws/internal/promiseCode.ts"
import { promisesProfileSource } from "./support/rootSources.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** This repository's root, from this file's folder: its typed profile and what it has installed are the law's. */
const real: {
  (path: string): (repo: Repo["Service"]) => string
  (repo: Repo["Service"], path: string): string
} = dual(2, (repo: Repo["Service"], path: string): string => repo.resolve(import.meta.dirname, "../../../../..", path))

// A repository the typed half can read: the real profile, the installed tools, and one project over every file;
// its main holds what `inTree` wrote (an empty ledger unless the tree has one), and `after` is the branch's change.
const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(promisesLedger)))) yield* repo.write(here(promisesLedger), json({}))
  const profile = yield* repo.text(real(repo, promisesProfileSource))
  yield* repo.write(here(promisesProfile), profile)
  yield* repo.write(
    here("tsconfig.json"),
    json({
      compilerOptions: {
        noEmit: true,
        strict: true,
        module: "esnext",
        moduleResolution: "bundler",
        target: "ES2025",
        lib: ["ESNext", "DOM"],
        jsx: "react-jsx",
        skipLibCheck: true
      },
      include: ["**/*.ts", "**/*.tsx"]
    })
  )
  yield* repo.write(here(".gitignore"), "node_modules\n")
  yield* repo.run("ln", ["-s", real(repo, "node_modules"), here("node_modules")])
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* promises()
  return printed(render(promiseSentence)(found))
})

const inRepository = inRepositoryAfter({})

const uses = `import * as Effect from "effect/Effect"
import { Story } from "./story.ts"
export const a = async () => 1
export const b = async function () { await a() }
export const c = new Promise((resolve) => resolve(1))
export const d = Promise.all([a()])
export const e: Promise<number> = a()
export const f = a().then((n) => n + 1)
export const g = fetch("/").catch(() => undefined)
export const h = Effect.runPromise(Effect.succeed(1))
export class K { async m() { for await (const x of []) x } }
`

const passes = `import * as Effect from "effect/Effect"
import { Story } from "./story.ts"
export const a = Effect.succeed(1).pipe(Effect.catch(() => Effect.succeed(0)))
export const b = Story.then("a step")
export const c = Effect.tryPromise({ try: () => fetch("/"), catch: () => "unreachable" as const })
export const d = Effect.promise(() => fetch("/"))
export const words = "async () => await Promise.all(x).then(y)"
`

const readUses = (input: { readonly file: string; readonly source: string }): ReadonlyArray<PromiseAt> => {
  const read = readPromises(input)
  assertTrue(promiseReadIs.Read(read))
  return read.found
}

describe("laws promises", () => {
  it("reads each use of a Promise, and passes a module's own members", () => {
    expect(A.map(readUses({ file: "a.ts", source: uses }), (found) => `${found.line} ${found.use}`)).toEqual([
      "3 async",
      "4 async",
      "4 await",
      "5 new",
      "6 static",
      "7 type",
      "8 chain",
      "9 chain",
      "10 run",
      "11 async",
      "11 await"
    ])
    expect(readUses({ file: "b.ts", source: passes })).toEqual([])
  })

  it("refuses runPromise itself, called or not, and Promise taken out of the global object", () => {
    const uses = (source: string) => A.map(readUses({ file: "c.ts", source: source }), (found) => found.use)
    expect(
      uses(`import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
export const a = pipe(Effect.succeed(1), Effect.runPromise)
export const b = Effect.succeed(1).pipe(Effect.runPromise)
const run = Effect.runPromise
export const c = Effect.runPromise(Effect.succeed(1))
const { Promise: Q } = globalThis
`)
    ).toEqual(["run", "run", "run", "run", "value"])
    // The whole family, renamed at its import or taken out of an object: each is refused where it is taken.
    expect(
      uses(`import * as Effect from "effect/Effect"
import { runPromise as go } from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
const { runPromise: run } = Effect
export const a = Effect.runPromiseExitWith
export const b = FiberSet.runtimePromise
export const c = FiberSet.makeRuntimePromise
export const d = go
`)
    ).toEqual(["run", "run", "run", "run", "run"])
    expect(
      uses(`export { runPromise as runApp } from "effect/Effect"\nexport { succeed } from "effect/Effect"\n`)
    ).toEqual(["run"])
    expect(uses(`export { "runPromise" as go } from "effect/Effect"\n`)).toEqual(["run"])
  })

  it("catches Promise however it is reached: through the global object, in brackets, or under another name", () => {
    const uses = (source: string) => A.map(readUses({ file: "c.ts", source: source }), (found) => found.use)
    expect(uses("const Q = Promise\nQ.all([])\nnew Q(() => {})\n")).toEqual(["value"])
    expect(uses("globalThis.Promise.resolve(1)\n")).toEqual(["static"])
    expect(
      uses("new globalThis.Promise(() => {})\nnew self.Promise(() => {})\nnew window.Promise(() => {})\n")
    ).toEqual(["new", "new", "new"])
    expect(uses('Promise["all"]([])\nexport const all = Promise.all\n')).toEqual(["static", "static"])
    expect(uses('promise["then"](() => 1)\n')).toEqual(["chain"])
    // A name in a type, a key, or a member of another object is no use of Promise.
    expect(uses("export const box = { Promise: 1 }\nexport const n = box.Promise\n")).toEqual([])
  })

  it.effect(
    "refuses each use in a file no list names, and says what to write instead",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree({ "packages/x/src/a.ts": uses }, inRepository)
      expect(said[0]).toContain("err: promises:check FAIL  a Promise is written")
      expect(said).toContain(
        "err: packages/x/src/a.ts:5  a new Promise: write Effect.async, Effect.callback or a Deferred"
      )
      expect(said).toContain(
        "err: packages/x/src/a.ts:10  an Effect run as a Promise: run it at an entry point (promiseEntryPoints), or yield* it"
      )
      expect(said).toContain(
        "err: packages/x/src/a.ts:9  a .then, .catch or .finally on a promise: write Effect.map, Effect.catch or Effect.ensuring"
      )
    })
  )

  it.effect(
    "an entry point may run an Effect as a Promise and name its type, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const entry = "apps/inventory/src/web/web.main.tsx"
      const ran = `import * as Effect from "effect/Effect"\nexport const p: Promise<number> = Effect.runPromise(Effect.succeed(1))\n`
      const said1 = yield* inTree({ [entry]: ran }, inRepository)

      expect(said1).toEqual([expect.stringContaining("out: promises:check OK")])
      const chained = yield* inTree({ [entry]: `${ran}export const q = p.then((n) => n)\n` }, inRepository)
      expect(chained).toContain(
        `err: ${entry}:3  a .then, .catch or .finally on a promise: write Effect.map, Effect.catch or Effect.ensuring`
      )
      // The typed half reads an entry point too: a Promise left floating there is refused, the run line is not.
      const floating = yield* inTree(
        { [entry]: `${ran}const g = globalThis\ng.Promise.resolve(1)\nEffect.runPromise(Effect.succeed(2))\n` },
        inRepository
      )
      expect(floating).toContain(
        `err: ${entry}:4  a value typed as a Promise: Promises must be awaited, add await operator. (typescript(no-floating-promises)). Write the Effect that does the work`
      )
      expect(A.filter(floating, Str.startsWith(`err: ${entry}:5`))).toEqual([])
    })
  )

  it.effect(
    "a listed file is held at its number of uses: one more or one fewer is refused, and none takes it off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const listed = "packages/x/src/listed.ts"
      const asyncs = (count: number) =>
        A.join(
          A.makeBy(count, (i) => `export const a${i} = async () => ${i}\n`),
          ""
        )
      const held = { [promisesLedger]: json({ [listed]: 2 }), [listed]: asyncs(2) }
      const kept = yield* inTree(held, inRepository)
      expect(kept).toEqual([expect.stringContaining("out: promises:check OK")])
      const more = yield* inTree(held, inRepositoryAfter({ [listed]: asyncs(3) }))
      expect(more).toContain(
        `err: ${listed}  breaks the rule in 3 places, more than the 2 ${promisesLedger} holds it to: a listed file may only lose places. Fix the new ones`
      )
      const fewer = yield* inTree(held, inRepositoryAfter({ [listed]: asyncs(1) }))
      expect(fewer).toContain(
        `err: ${listed}  breaks the rule in 1 places, fewer than the 2 ${promisesLedger} holds it to: lower its number to 1`
      )
      // Content neither half reads as a Promise: no name of one, and nothing typed as one.
      const none = yield* inTree(held, inRepositoryAfter({ [listed]: "export const n = 1\n" }))
      expect(none).toContain(
        `err: ${listed}  is listed in ${promisesLedger} but breaks the rule no more: take its line off`
      )
      // A number raised with the uses, in the same commit, against main's.
      const raised = yield* inTree(
        held,
        inRepositoryAfter({ [promisesLedger]: json({ [listed]: 3 }), [listed]: asyncs(3) })
      )
      expect(raised).toContain(
        `err: ${listed}  is held at 3 in ${promisesLedger}, above the 2 main holds it to: a number only falls`
      )
    })
  )

  // In a JetBrains terminal oxlint names each file by a `file://` address; the typed half's places are still from
  // the root, so a listed file's typed uses are counted against its own line of the ledger.
  it.effect(
    "reads a typed report whose files are file:// addresses as paths from the root",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, RepoError> {
        vi.stubEnv("TERMINAL_EMULATOR", "JetBrains-JediTerm")
        const routed = `const g = globalThis\ng.Promise.all([])\nexport const made = () => g.Promise.resolve(1)\n`
        const said = yield* inTree({ "packages/x/src/routed.ts": routed }, inRepository)
        expect(said).toContain(
          "err: packages/x/src/routed.ts:2  a value typed as a Promise: Promises must be awaited, add await operator. (typescript(no-floating-promises)). Write the Effect that does the work"
        )
        expect(A.filter(said, Str.includes("file://"))).toEqual([])
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))
    )
  )

  it.effect(
    "the checker reads a Promise no name says: returned by a function of ours, bound to a name, or under void",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/x/src/checked.ts"
      const code = `export const ask = (path: string) => fetch(path)
export const kept = fetch("/")
export const hold = (): void => void fetch("/")
`
      const said = yield* inTree({ [file]: code }, inRepository)
      const instead = "write the Effect that does the work, with Effect.tryPromise where a platform hands the Promise"
      expect(said).toEqual([
        expect.stringContaining("err: promises:check FAIL  a Promise is written"),
        `err: ${file}:1  a value typed as a Promise that no slot asks for (fetch(path)): ${instead}`,
        `err: ${file}:2  a value typed as a Promise that no slot asks for (fetch("/")): ${instead}`,
        `err: ${file}:3  a value typed as a Promise that no slot asks for (fetch("/")): ${instead}`
      ])
      // A slot whose own type asks for a Promise takes one: the edge, a lazy import, a callback a library types.
      const asked = `import * as Effect from "effect/Effect"
export const got = Effect.tryPromise({ try: () => fetch("/"), catch: () => "unreachable" as const })
export const read = Effect.promise((signal) => fetch("/", { signal }))
export const fetcher: typeof globalThis.fetch = (input, init) => fetch(input, init)
`
      const fine = yield* inTree({ "packages/x/src/asked.ts": asked }, inRepository)
      expect(fine).toEqual([expect.stringContaining("out: promises:check OK")])
    })
  )

  it.effect(
    "a listed file is held to the number it was measured at: the checker reads it once it is off the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const listed = "packages/x/src/listed.ts"
      const held = { [promisesLedger]: json({ [listed]: 1 }), [listed]: "export const a = async () => 1\n" }
      const kept = yield* inTree(
        held,
        inRepositoryAfter({ [listed]: 'export const a = async () => 1\nexport const k = fetch("/")\n' })
      )
      expect(kept).toEqual([expect.stringContaining("out: promises:check OK")])
    })
  )

  it.effect(
    "reads types too: a Promise reached by no name the parser knows is refused, and keeps a listed file on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const routed = `const g = globalThis\ng.Promise.all([])\nexport const made = () => g.Promise.resolve(1)\n`
      const said = yield* inTree({ "packages/x/src/routed.ts": routed }, inRepository)
      expect(said).toContain(
        "err: packages/x/src/routed.ts:2  a value typed as a Promise: Promises must be awaited, add await operator. (typescript(no-floating-promises)). Write the Effect that does the work"
      )
      // The edge the law prescribes, and a component's ReactNode, are not refused by type.
      const edge = `import * as Effect from "effect/Effect"\nexport const got = Effect.promise(() => fetch("/"))\n`
      const fine = yield* inTree({ "packages/x/src/edge.ts": edge }, inRepository)
      expect(fine).toEqual([expect.stringContaining("out: promises:check OK")])
      const off = Str.trim(`oxlint-disable-next-line typescript/no-floating-promises`)
      const silenced = yield* inTree({ "packages/x/src/s.ts": `// ${off}\nexport const n = 1\n` }, inRepository)
      expect(silenced).toContain(
        "err: packages/x/src/s.ts:1  a comment that turns a typed Promise rule off (oxlint-disable-next-line): no comment does. Remove it"
      )
    })
  )
})
