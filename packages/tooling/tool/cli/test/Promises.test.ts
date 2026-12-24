/**
 * The Promise ban: each use is refused where it stands, a module's own `.then` or `.catch` passes, an entry point
 * may run an Effect as a Promise.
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

import { API } from "tsrs/async"
import { vi } from "vitest"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { PromiseFinding, promises, promisesProfile } from "../src/commands/Laws/Promises.check.ts"
import type { PromiseAt } from "../src/commands/Laws/internal/promiseCode.ts"
import { promiseReadIs, readPromises } from "../src/commands/Laws/internal/promiseCode.ts"
import { compilersAtOnce, projectBatches } from "../src/commands/Laws/internal/promiseTypes.ts"
import { promisesProfileSource } from "./support/rootSources.ts"
import { inTree, json, printed } from "./support/tree.ts"

/** This repository's root, from this file's folder: its typed profile and what it has installed are the law's. */
const real: {
  (path: string): (repo: Repo["Service"]) => string
  (repo: Repo["Service"], path: string): string
} = dual(2, (repo: Repo["Service"], path: string): string => repo.resolve(import.meta.dirname, "../../../../..", path))

/** A repository with the real profile and installed tools, and one project over every file. */
const readRepository = Effect.fn("readRepository")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(promisesProfile)))) {
    const profile = yield* repo.text(real(repo, promisesProfileSource))
    yield* repo.write(here(promisesProfile), profile)
  }
  if (!(yield* repo.exists(here("tsconfig.json")))) {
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
  }
  yield* repo.write(here(".gitignore"), "node_modules\n")
  yield* repo.run("ln", ["-s", real(repo, "node_modules"), here("node_modules")])
  yield* repo.run("git", ["init", "-q"])
  const found = yield* promises()
  return printed(render(PromiseFinding.promiseSentence)(found))
})

const checkedRepository = readRepository()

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
      "3 Async",
      "4 Async",
      "4 Await",
      "5 New",
      "6 Static",
      "7 Type",
      "8 Chain",
      "9 Chain",
      "10 Run",
      "11 Async",
      "11 Await"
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
    ).toEqual(["Run", "Run", "Run", "Run", "Value"])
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
    ).toEqual(["Run", "Run", "Run", "Run", "Run"])
    expect(
      uses(`export { runPromise as runApp } from "effect/Effect"\nexport { succeed } from "effect/Effect"\n`)
    ).toEqual(["Run"])
    expect(uses(`export { "runPromise" as go } from "effect/Effect"\n`)).toEqual(["Run"])
  })

  it("catches Promise however it is reached: through the global object, in brackets, or under another name", () => {
    const uses = (source: string) => A.map(readUses({ file: "c.ts", source: source }), (found) => found.use)
    expect(uses("const Q = Promise\nQ.all([])\nnew Q(() => {})\n")).toEqual(["Value"])
    expect(uses("globalThis.Promise.resolve(1)\n")).toEqual(["Static"])
    expect(
      uses("new globalThis.Promise(() => {})\nnew self.Promise(() => {})\nnew window.Promise(() => {})\n")
    ).toEqual(["New", "New", "New"])
    expect(uses('Promise["all"]([])\nexport const all = Promise.all\n')).toEqual(["Static", "Static"])
    expect(uses('promise["then"](() => 1)\n')).toEqual(["Chain"])
    // A name in a type, a key, or a member of another object is no use of Promise.
    expect(uses("export const box = { Promise: 1 }\nexport const n = box.Promise\n")).toEqual([])
  })

  it.effect(
    "refuses each use in a file no list names, and says what to write instead",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree({ "packages/x/src/a.ts": uses }, checkedRepository)
      expect(said[0]).toContain("err: promises:check FAIL  a Promise is written")
      expect(said).toContain("err: packages/x/src/a.ts:5  a new Promise: write Effect.callback or a Deferred")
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
      const said1 = yield* inTree(R.singleton(entry, ran), checkedRepository)

      expect(said1).toEqual([expect.stringContaining("out: promises:check OK")])
      const chained = yield* inTree(
        R.singleton(entry, `${ran}export const q = p.then((n) => n)\nexport const ask = () => fetch("/")\n`),
        checkedRepository
      )
      expect(chained).toContain(
        `err: ${entry}:3  a .then, .catch or .finally on a promise: write Effect.map, Effect.catch or Effect.ensuring`
      )
      expect(chained).toContain(
        `err: ${entry}:4  a value typed as a Promise that no slot asks for (fetch("/")): write the Effect that does the work, with Effect.tryPromise where a platform hands the Promise`
      )
      // The typed half reads an entry point too: a Promise left floating there is refused, the run line is not.
      const floating = yield* inTree(
        R.singleton(entry, `${ran}const g = globalThis\ng.Promise.resolve(1)\nEffect.runPromise(Effect.succeed(2))\n`),
        checkedRepository
      )
      expect(floating).toContain(
        `err: ${entry}:4  a value typed as a Promise: Promises must be awaited, add await operator. (typescript(no-floating-promises)). Write the Effect that does the work`
      )
      expect(A.filter(floating, Str.startsWith(`err: ${entry}:5`))).toEqual([])
    })
  )

  // In a JetBrains terminal oxlint names each file by a `file://` address. Findings still use paths from the root.
  it.effect(
    "reads a typed report whose files are file:// addresses as paths from the root",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, RepoError> {
        vi.stubEnv("TERMINAL_EMULATOR", "JetBrains-JediTerm")
        const routed = `const g = globalThis\ng.Promise.all([])\nexport const made = () => g.Promise.resolve(1)\n`
        const said = yield* inTree({ "packages/x/src/routed.ts": routed }, checkedRepository)
        expect(said).toContain(
          "err: packages/x/src/routed.ts:2  a value typed as a Promise: Promises must be awaited, add await operator. (typescript(no-floating-promises)). Write the Effect that does the work"
        )
        expect(A.filter(said, Str.includes("file://"))).toEqual([])
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))
    )
  )

  it.effect(
    "runs at most three compilers at once, closes each batch, and keeps findings in batch order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lastIndex = 128 * compilersAtOnce
      const files = R.fromEntries(
        A.makeBy(lastIndex + 1, (i) => [
          `src/file${Str.padStart(3, "0")(String(i))}.ts`,
          i === 0
            ? "export const first = fetch('/')"
            : i === lastIndex
              ? "export const kept = fetch('/')"
              : "export const n = 1"
        ])
      )
      const opened = vi.spyOn(API.prototype, "createSnapshot")
      const closed = vi.spyOn(API.prototype, "close")
      const said = yield* inTree(files, checkedRepository).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            const starts = opened.mock.invocationCallOrder
            const stops = closed.mock.invocationCallOrder
            expect(starts).toHaveLength(compilersAtOnce + 1)
            expect(stops).toHaveLength(starts.length)
            for (const [stopped, next] of A.zip(stops, A.drop(starts, compilersAtOnce))) {
              expect(stopped).toBeLessThan(next)
            }
            expect(
              A.every(opened.mock.instances, (instance) =>
                A.some(closed.mock.instances, (stopped) => stopped === instance)
              )
            ).toBe(true)
          })
        ),
        Effect.ensuring(
          Effect.sync(() => {
            opened.mockRestore()
            closed.mockRestore()
          })
        )
      )
      const ordered = A.filter(
        said,
        (line) => Str.includes("src/file000.ts:1")(line) || Str.includes(`src/file${lastIndex}.ts:1`)(line)
      )
      expect(ordered).toEqual([
        expect.stringContaining("src/file000.ts:1  a value typed as a Promise that no slot asks for"),
        expect.stringContaining(`src/file${lastIndex}.ts:1  a value typed as a Promise that no slot asks for`)
      ])
    })
  )

  it.effect(
    "fails naming the batch and closes every compiler when a batch fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = R.fromEntries(
        A.makeBy(128 * 2 + 1, (i) => [`src/file${Str.padStart(3, "0")(String(i))}.ts`, "export const n = 1"])
      )
      const opened = vi.spyOn(API.prototype, "createSnapshot")
      const closed = vi.spyOn(API.prototype, "close")
      opened.mockRejectedValueOnce(RepoError.make({ path: "typescript", message: "compiler crashed" }))
      const said = yield* inTree(files, checkedRepository).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            expect(
              A.every(opened.mock.instances, (instance) =>
                A.some(closed.mock.instances, (stopped) => stopped === instance)
              )
            ).toBe(true)
          })
        ),
        Effect.ensuring(
          Effect.sync(() => {
            opened.mockRestore()
            closed.mockRestore()
          })
        )
      )
      expect(said[0]).toContain("err: promises:check FAIL  the law could not finish its checks")
      expect(A.some(said, (line) => /batch [1-3] of 3 \(src\/file\d{3}\.ts\): .*compiler crashed/.test(line))).toBe(
        true
      )
    })
  )

  it.effect(
    "refuses planted violations across the names, typed lint, and tsrs checker halves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/consumer/src/use.ts"
      const remoteDir = "packages/consumer/node_modules/@fixture/remote"
      const remoteDecl = A.join(
        [
          "export declare const remoteValue: Promise<string>",
          "export declare function remoteCall(): Promise<number>",
          "export declare const remoteLike: PromiseLike<number>",
          "export declare const remoteThenable: { readonly then: (onfulfilled: (value: number) => void, onrejected: (reason: unknown) => void) => void }",
          "export declare const remoteNullablePromise: Promise<number> | undefined",
          "export declare const remoteMixedPromise: Promise<number> | string",
          "export type RemotePromiseAlias = Promise<number>",
          "export declare const remoteAliased: RemotePromiseAlias",
          "export declare const promiseBox: { readonly value: Promise<number> }",
          "export declare function unwrapBox<T>(box: { readonly value: T }): T"
        ],
        "\n"
      )
      const planted = A.join(
        [
          'import { promiseBox, remoteAliased, remoteCall, remoteLike, remoteMixedPromise, remoteNullablePromise, remoteThenable, remoteValue, unwrapBox } from "@fixture/remote"',
          "async function compute() { return 1 }",
          "export const fromAsync = compute()",
          "export const fromRemoteValue = [remoteValue]",
          "export const fromRemoteCall = remoteCall()",
          "export const fromPromiseLike = [remoteLike]",
          "if (remoteThenable) { void 0 }",
          "export const fromNullableUnion = [remoteNullablePromise]",
          "remoteMixedPromise",
          "export const fromMixedUnion = [remoteMixedPromise]",
          "export const fromAlias = [remoteAliased]",
          "export const fromGeneric = unwrapBox(promiseBox)",
          "export const fromAwait = await 1",
          "export const fromValue = Promise",
          "export type FromLikeType = PromiseLike<number>",
          "export const fromFinally = fromRemoteCall.finally(() => undefined)",
          "const run = (cb: () => void) => cb(); run(() => remoteCall())"
        ],
        "\n"
      )
      const said = yield* inTree(
        {
          [`${remoteDir}/package.json`]: json({
            name: "@fixture/remote",
            types: "./index.d.ts",
            exports: { ".": { types: "./index.d.ts" } }
          }),
          [`${remoteDir}/index.d.ts`]: remoteDecl,
          [file]: planted
        },
        checkedRepository
      )
      const instead = "write the Effect that does the work, with Effect.tryPromise where a platform hands the Promise"
      expect(said[0]).toContain("err: promises:check FAIL  a Promise is written")
      expect(said).toContain(
        `err: ${file}:2  an async function: write an Effect.fn, with Effect.tryPromise at the edge where a platform hands a Promise`
      )
      expect(said).toContain(`err: ${file}:3  a value typed as a Promise that no slot asks for (compute()): ${instead}`)
      expect(said).toContain(
        `err: ${file}:4  a value typed as a Promise that no slot asks for (remoteValue): ${instead}`
      )
      expect(said).toContain(
        `err: ${file}:5  a value typed as a Promise that no slot asks for (remoteCall()): ${instead}`
      )
      expect(said).toContain(
        `err: ${file}:6  a value typed as a Promise that no slot asks for (remoteLike): ${instead}`
      )
      expect(A.filter(said, Str.startsWith(`err: ${file}:7  `))).toEqual([
        expect.stringContaining("typescript(no-misused-promises)")
      ])
      expect(said).toContain(
        `err: ${file}:8  a value typed as a Promise that no slot asks for (remoteNullablePromise): ${instead}`
      )
      expect(A.filter(said, Str.startsWith(`err: ${file}:9  `))).toEqual([
        expect.stringContaining("typescript(no-floating-promises)")
      ])
      expect(A.filter(said, Str.startsWith(`err: ${file}:10  `))).toEqual([])
      expect(said).toContain(
        `err: ${file}:11  a value typed as a Promise that no slot asks for (remoteAliased): ${instead}`
      )
      expect(said).toContain(
        `err: ${file}:12  a value typed as a Promise that no slot asks for (unwrapBox(promiseBox)): ${instead}`
      )
      expect(A.filter(said, Str.startsWith(`err: ${file}:13  `))).toEqual([
        `err: ${file}:13  an await: yield* an Effect in an Effect.fn`,
        expect.stringContaining("typescript(await-thenable)")
      ])
      expect(said).toContain(
        `err: ${file}:14  Promise taken as a value, to be called or made under another name: write the Effect that does the work`
      )
      expect(said).toContain(
        `err: ${file}:15  a Promise type: type the Effect, and let only an entry point hand a Promise to the platform`
      )
      expect(said).toContain(
        `err: ${file}:16  a .then, .catch or .finally on a promise: write Effect.map, Effect.catch or Effect.ensuring`
      )
      expect(A.filter(said, Str.startsWith(`err: ${file}:17  `))).toEqual([
        expect.stringContaining("typescript(no-misused-promises)")
      ])
    })
  )

  it.effect(
    "refuses a Promise in a file only a test project holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const testFile = "packages/consumer/test/only.test.ts"
      const depDir = "packages/consumer/node_modules/@fixture/test-only"
      const compilerOptions = {
        noEmit: true,
        strict: true,
        module: "esnext",
        moduleResolution: "bundler",
        target: "ES2025",
        lib: ["ESNext", "DOM"],
        skipLibCheck: true
      }
      const said = yield* inTree(
        {
          "tsconfig.json": json({ files: [], references: [{ path: "./packages/consumer/tsconfig.test.json" }] }),
          "packages/consumer/tsconfig.json": json({
            compilerOptions,
            include: ["src"],
            references: [{ path: "./tsconfig.test.json" }]
          }),
          "packages/consumer/tsconfig.test.json": json({
            extends: "./tsconfig.json",
            compilerOptions: { paths: { "#test-only": ["./node_modules/@fixture/test-only/index.d.ts"] } },
            include: ["src", "test"]
          }),
          [`${depDir}/package.json`]: json({ name: "@fixture/test-only", types: "./index.d.ts" }),
          [`${depDir}/index.d.ts`]: "export declare function testOnlyRemote(): Promise<number>\n",
          "packages/consumer/src/clean.ts": "export const clean = 1\n",
          [testFile]: 'import { testOnlyRemote } from "#test-only"\nexport const leaked = testOnlyRemote()\n'
        },
        checkedRepository
      )
      expect(said[0]).toContain("err: promises:check FAIL  a Promise is written")
      expect(said).toContain(
        `err: ${testFile}:2  a value typed as a Promise that no slot asks for (testOnlyRemote()): write the Effect that does the work, with Effect.tryPromise where a platform hands the Promise`
      )
    })
  )

  it.effect(
    "refuses a Promise of a package in a test file its package's own project leaves out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const testFile = "packages/consumer/test/left-out.test.ts"
      const depDir = "packages/consumer/node_modules/@fixture/remote"
      const compilerOptions = { noEmit: true, strict: true, module: "esnext", moduleResolution: "bundler" }
      const said = yield* inTree(
        {
          "tsconfig.json": json({ files: [], references: [{ path: "./packages/consumer/tsconfig.test.json" }] }),
          "packages/consumer/tsconfig.json": json({ compilerOptions, include: ["src"] }),
          "packages/consumer/tsconfig.test.json": json({ compilerOptions, include: ["src", "test"] }),
          [`${depDir}/package.json`]: json({ name: "@fixture/remote", types: "./index.d.ts" }),
          [`${depDir}/index.d.ts`]: "export declare function remoteCall(): Promise<number>\n",
          "packages/consumer/src/clean.ts": "export const clean = 1\n",
          [testFile]: 'import { remoteCall } from "@fixture/remote"\nexport const leaked = remoteCall()\n'
        },
        checkedRepository
      )
      expect(said[0]).toContain("err: promises:check FAIL  a Promise is written")
      expect(said).toContainEqual(
        expect.stringContaining(`${testFile}:2  a value typed as a Promise that no slot asks for (remoteCall())`)
      )
    })
  )

  it.effect(
    "reads a file no project holds, and fails on one it cannot read and on a loosened typed profile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const orphanSaid = yield* inTree(
        {
          "tsconfig.json": json({
            compilerOptions: {
              noEmit: true,
              strict: true,
              module: "esnext",
              moduleResolution: "bundler",
              target: "ES2025",
              lib: ["ESNext", "DOM"],
              skipLibCheck: true
            },
            include: ["src"]
          }),
          "src/clean.ts": "export const clean = 1\n",
          "unowned/orphan.ts": "export const orphan = fetch('/')\n"
        },
        checkedRepository
      )
      expect(orphanSaid[0]).toContain("err: promises:check FAIL  a Promise is written")
      expect(orphanSaid).toContainEqual(
        expect.stringContaining("unowned/orphan.ts:1  a value typed as a Promise that no slot asks for (fetch('/'))")
      )
      const unreadSaid = yield* inTree({ "packages/x/src/broken.ts": "export const x = (\n" }, checkedRepository)
      expect(unreadSaid[0]).toContain("err: promises:check FAIL")
      expect(unreadSaid).toContainEqual(
        expect.stringContaining("err: packages/x/src/broken.ts:2  the file could not be parsed")
      )
      const loosenedSaid = yield* inTree(
        {
          [promisesProfile]: json({
            plugins: ["typescript"],
            options: { typeAware: true },
            categories: { correctness: "off" },
            rules: {
              "typescript/no-floating-promises": ["error", { ignoreVoid: true }],
              "typescript/await-thenable": "error",
              "typescript/no-misused-promises": "error"
            }
          }),
          "packages/x/src/ok.ts": "export const ok = 1\n"
        },
        checkedRepository
      )
      expect(loosenedSaid[0]).toContain("err: promises:check FAIL  the law could not finish its checks")
      expect(loosenedSaid).toContainEqual(expect.stringContaining("is not the profile this law holds"))
    })
  )

  it.effect(
    "the checker reads a Promise no name says: returned by a function of ours, bound to a name, or under void",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/x/src/checked.ts"
      const code = `export const ask = (path: string) => fetch(path)
export const kept = fetch("/")
export const hold = (): void => void fetch("/")
`
      const said = yield* inTree(R.singleton(file, code), checkedRepository)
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
      const fine = yield* inTree({ "packages/x/src/asked.ts": asked }, checkedRepository)
      expect(fine).toEqual([expect.stringContaining("out: promises:check OK")])
    })
  )

  it.effect(
    "reads types too: a Promise reached by no name the parser knows is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const routed = `const g = globalThis\ng.Promise.all([])\nexport const made = () => g.Promise.resolve(1)\n`
      const said = yield* inTree({ "packages/x/src/routed.ts": routed }, checkedRepository)
      expect(said).toContain(
        "err: packages/x/src/routed.ts:2  a value typed as a Promise: Promises must be awaited, add await operator. (typescript(no-floating-promises)). Write the Effect that does the work"
      )
      // The edge the law prescribes, and a component's ReactNode, are not refused by type.
      const edge = `import * as Effect from "effect/Effect"\nexport const got = Effect.promise(() => fetch("/"))\n`
      const fine = yield* inTree({ "packages/x/src/edge.ts": edge }, checkedRepository)
      expect(fine).toEqual([expect.stringContaining("out: promises:check OK")])
      const off = Str.trim(`oxlint-disable-next-line typescript/no-floating-promises`)
      const silenced = yield* inTree({ "packages/x/src/s.ts": `// ${off}\nexport const n = 1\n` }, checkedRepository)
      expect(silenced).toContain(
        "err: packages/x/src/s.ts:1  a comment that turns a typed Promise rule off (oxlint-disable-next-line): no comment does. Remove it"
      )
    })
  )
})

it("keeps nested projects together without dropping files or raising the compiler limit", () => {
  const large = A.makeBy(129, (index) => `pkg/src/${index}.ts`)
  const files = ["pkg/tools/a.ts", ...large, "pkg/tools/b.ts", "other.ts"]
  const batches = projectBatches({ files, projects: ["pkg/", "pkg/tools/"] })
  expect(A.sort(A.flatten(batches), Str.Order)).toEqual(A.sort(files, Str.Order))
  expect(A.every(batches, (group) => group.length <= 128)).toBe(true)
  expect(batches).toContainEqual(["pkg/tools/a.ts", "pkg/tools/b.ts"])
})
