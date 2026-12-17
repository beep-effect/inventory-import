import { describe, it } from "@effect/vitest"
import { assertNone, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { RepoShape, ToolAnswer } from "../src/Repo.service.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import type { DefaultsExemption } from "../src/commands/Laws/Defaults.check.ts"
import {
  DefaultsFinding,
  baselineFile,
  defaults,
  defaultsReads,
  exemptions
} from "../src/commands/Laws/Defaults.check.ts"
import { DefaultsRead, readDefaults, whatIsCounted } from "../src/commands/Laws/internal/defaultsCode.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

type PlacesOptions = { readonly file?: string }

const places: {
  (options: PlacesOptions): (source: string) => ReadonlyArray<string>
  (source: string, options: PlacesOptions): ReadonlyArray<string>
} = dual(2, (source: string, { file = "a.tsx" }: PlacesOptions): ReadonlyArray<string> =>
  A.map(DefaultsRead.placesIn(readDefaults({ file, source })), (place) => `${place.line} ${place.kind} ${place.code}`)
)

// git answers "every file git would commit", "what the file held when it was committed" and "what main's baseline
// says", so the folder is made a repository whose main holds what the test wrote, and `after` is written on a branch.
/** A stand-in's tool run with its three values, the command first, as `dual` takes them. */
type RunTool = {
  (
    args: Parameters<RepoShape["run"]>[1],
    options: Parameters<RepoShape["run"]>[2]
  ): (self: Parameters<RepoShape["run"]>[0]) => Effect.Effect<ToolAnswer, RepoError>
  (
    self: Parameters<RepoShape["run"]>[0],
    args: Parameters<RepoShape["run"]>[1],
    options: Parameters<RepoShape["run"]>[2]
  ): Effect.Effect<ToolAnswer, RepoError>
}

/** What a run reads beside `write`: the files named, what is written on the branch, the exemptions; none of each by default. */
interface RunWith {
  readonly only?: ReadonlyArray<string>
  readonly after?: Tree
  readonly exempt?: ReadonlyArray<DefaultsExemption>
}

const run: {
  (given: RunWith): (self: boolean) => Effect.Effect<ReadonlyArray<string>, RepoError | S.SchemaError, Repo>
  (self: boolean, given: RunWith): Effect.Effect<ReadonlyArray<string>, RepoError | S.SchemaError, Repo>
} = dual(
  2,
  Effect.fn("run")(function* (
    write: boolean,
    { only = [], after = {}, exempt = [] }: RunWith
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError | S.SchemaError, Repo> {
    const repo = yield* Repo
    yield* onMain()
    yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
      concurrency: 1,
      discard: true
    })
    const found = yield* defaults(only, { write, exempt })
    return printed(render(DefaultsFinding.defaultsSentence)(found))
  })
)

type BaselineOptions = { readonly reads?: ReadonlyArray<string> }

const baseline: {
  (options: BaselineOptions): (files: R.ReadonlyRecord<string, ReadonlyArray<number>>) => string
  (files: R.ReadonlyRecord<string, ReadonlyArray<number>>, options: BaselineOptions): string
} = dual(
  2,
  (files: R.ReadonlyRecord<string, ReadonlyArray<number>>, { reads = whatIsCounted }: BaselineOptions): string =>
    json({ counts: ["Fallback", "Absence", "Unwrap", "Normalise"], reads, files })
)

const held = "packages/a/src/held.ts"
const twoFallbacks = `export const a = (x?: number, y?: number) => (x ?? 0) + (y ?? 0)\n`

describe("what the reader takes for a place", () => {
  it("leaves strict undefined comparisons on a component's own props out, retaining other absence", () => {
    deepStrictEqual(
      places(
        `function Card(props: { title?: string }) {
  return <b>{props.title === undefined ? "" : props.title}</b>
}
const Line = ({ title: caption, size = "sm" }: Props) =>
  <b>{undefined !== caption ? caption : size}</b>
const Other = (props: Props) => <b>{props.title ?? ""}{props.title === null}{other === undefined}</b>
const helper = (props: Props) => props.title === undefined
const Nested = (props: Props) => <b>{[1].map(() => props.title === undefined)}</b>
const Shadowed = (props: Props) => <b>{[1].map((props) => props.title === undefined)}</b>
const UppercaseHelper = (props: Props) => props.title === undefined`,
        {}
      ),
      [
        '6 Fallback props.title ?? ""',
        "6 Absence props.title === null",
        "6 Absence other === undefined",
        "7 Absence props.title === undefined",
        "9 Absence props.title === undefined",
        "10 Absence props.title === undefined"
      ]
    )
    // A static computed key reads a prop as a dotted one does; a key held in a name does not.
    deepStrictEqual(
      places(
        `const Card = (props: Props) =>
  <b>{props["aria-label"] === undefined ? "" : props[key] === undefined}</b>`,
        {}
      ),
      ["2 Absence props[key] === undefined"]
    )
    // A factory that returns a renderer draws nothing itself.
    deepStrictEqual(
      places(
        `function MakeRenderer(options: Options) {
  const missing = options.title === undefined
  return () => <b>{missing}</b>
}`,
        {}
      ),
      ["2 Absence options.title === undefined"]
    )
    // A catch clause or a loop that binds the name again reads its own value, not the prop.
    deepStrictEqual(
      places(
        `const Card = (props: Props) => {
  try { run() } catch (props) { inspect(props.title === undefined) }
  for (const props of list) inspect(props.title === undefined)
  for (let props = first; props.title === undefined; ) inspect(props)
  return <b>{props.title === undefined}</b>
}`,
        {}
      ),
      [
        "2 Absence props.title === undefined",
        "3 Absence props.title === undefined",
        "4 Absence props.title === undefined"
      ]
    )
    deepStrictEqual(places(`const Card = (props: Props) => props.title === undefined`, { file: "a.ts" }), [
      "1 Absence props.title === undefined"
    ])
  })

  it("counts an Option's valueOrUndefined as the unwrap it is", () => {
    deepStrictEqual(places(`export const f = (o: O.Option<string>) => Result.getSuccess(o).valueOrUndefined`, {}), [
      "1 Unwrap Result.getSuccess(o).valueOrUndefined"
    ])
  })

  it("finds each kind by how it is written", () => {
    deepStrictEqual(
      places(
        `export const f = (o: unknown, x?: string | null) => {
  let y = x ?? "d"
  y ??= "e"
  if (x === undefined || null != x || (x as string)! == null) return 1
  if (typeof x === "undefined") return 2
  const z = x.trim().toLowerCase() + Str.toUpperCase(x) + pipe(x, Str.trim)
  return [O.getOrUndefined(o), O.getOrNull(o), <b title={x ?? "t"}>{y}</b>]
}
export const g = (o: O.Option<string>, s: string, t: Array<string>) => {
  let u = s || "none"
  u ||= \`n\${s}\`
  return [O.getOrElse(o, () => ""), pipe(o, O.getOrElse(() => u)), t || [], (s || ({}))]
}`,
        {}
      ),
      [
        '2 Fallback x ?? "d"',
        '3 Fallback y ??= "e"',
        "4 Absence x === undefined",
        "4 Absence null != x",
        "4 Absence (x as string)! == null",
        '5 Absence typeof x === "undefined"',
        "6 Normalise x.trim().toLowerCase",
        "6 Normalise x.trim",
        "6 Normalise Str.toUpperCase",
        "6 Normalise Str.trim",
        "7 Unwrap O.getOrUndefined",
        "7 Unwrap O.getOrNull",
        '7 Fallback x ?? "t"',
        '10 Fallback s || "none"',
        "11 Fallback u ||= `n${s}`",
        "12 Fallback O.getOrElse",
        "12 Fallback O.getOrElse",
        "12 Fallback t || []",
        "12 Fallback s || ({})"
      ]
    )
  })

  it("takes nothing from a comment, a string, a pattern, a type or a schema's own clean-up", () => {
    deepStrictEqual(
      places(
        `// a ?? b, and c === undefined
const s = "x ?? y === null"
const re = /null ?? undefined/
export const Sku = S.String.pipe(S.decodeTo(S.Trimmed, SchemaTransformation.trim()))
export const upper = SchemaGetter.toUpperCase()
export const f = (x: string | undefined, n: number | null): x is string => n !== 0 && x !== ""
export const either = (a: boolean, b: boolean, n = 0, { m = 1 } = {}) => (a || b || n > m ? a : b)
`,
        {}
      ),
      []
    )
  })

  it("takes a default given to a parameter or a destructured name, but not in a .tsx file", () => {
    const source = `export const f = (n = 0, { m = 1 } = {}) => {
  const { k = "a" } = { k: undefined }
  return [n, m, k]
}`
    deepStrictEqual(places(source, { file: "a.ts" }), [
      "1 Fallback n = 0",
      "1 Fallback { m = 1 } = {}",
      "1 Fallback m = 1",
      '2 Fallback k = "a"'
    ])
    deepStrictEqual(places(source, { file: "a.tsx" }), [])
  })

  it("counts Option, Result and Exit guards only in a test's if or ternary condition", () => {
    const source = `if (O.isSome(x)) expect(x.value).toBe(1)
if (!O.isNone(x) && ready) expect(x.value).toBe(1)
const a = Result.isSuccess(x) ? x.success : 0
if (Result.isFailure(x)) expect(x.failure).toBe(1)
if (Exit.isSuccess(x)) expect(x.value).toBe(1)
const b = Exit.isFailure(x) ? 0 : 1
const c = O.isSome(x)
expect(O.isNone(x)).toBe(true)
if (other.isSuccess(x)) expect(x).toBe(1)
if (ready) O.isSome(x)
const callback = () => O.isSome(x)
while (O.isSome(x)) break`
    const expected = [
      "1 Absence O.isSome(x)",
      "2 Absence O.isNone(x)",
      "3 Absence Result.isSuccess(x)",
      "4 Absence Result.isFailure(x)",
      "5 Absence Exit.isSuccess(x)",
      "6 Absence Exit.isFailure(x)"
    ]
    deepStrictEqual(places(source, { file: "packages/a/domain/test/A.test.ts" }), expected)
    deepStrictEqual(places(source, { file: "apps/a/test/helper.tsx" }), expected)
    deepStrictEqual(places(source, { file: "packages/a/src/A.spec.ts" }), expected)
    deepStrictEqual(places(source, { file: "packages/a/domain/src/a.ts" }), [])
  })

  it("reads the files its git pathspecs take, and none they leave", () => {
    const read = [
      "apps/inventory/src/web/a.tsx",
      "apps/inventory/test/a.test.ts",
      "packages/catalog/domain/src/a.ts",
      "packages/foundation/modeling/csv/test/a.test.ts",
      "packages/client/a.ts",
      "packages/review/fixtures/a.ts",
      "packages/foundation/ui-system/ui/src/lib/a.ts"
    ]
    const left = [
      "apps/inventory/cli/a.ts",
      "apps/inventory/vite.config.ts",
      "packages/tooling/tool/cli/src/a.ts",
      "packages/foundation/ui-system/ui/src/components/a.tsx",
      "packages/foundation/ui-system/ui/src/hooks/a.ts",
      "packages/catalog/domain/src/a.md",
      ".agents/skills/a/src/a.ts"
    ]
    deepStrictEqual(
      A.map(read, defaultsReads),
      A.map(read, () => true)
    )
    deepStrictEqual(
      A.map(left, defaultsReads),
      A.map(left, () => false)
    )
  })

  it("counts an O.match whose onSome gives its value back as one fallback, at the call", () => {
    const source = `const a = O.match(x, { onNone: () => 0, onSome: identity })
const b = pipe(x, O.match({ onNone: () => "", onSome: (v) => v }))
const c = O.match(x, { onNone: () => 0, onSome: (v) => v + 1 })
`
    const identities = [
      "1 Fallback O.match(x, { onNone: () => 0, onSome: identity })",
      '2 Fallback O.match({ onNone: () => "", onSome: (v) => v })'
    ]
    deepStrictEqual(places(source, { file: "apps/inventory/src/a.ts" }), identities)
    deepStrictEqual(places(source, { file: "packages/catalog/domain/src/a.ts" }), [
      ...identities,
      "3 Fallback onNone: () => 0"
    ])
  })

  it("counts only literal expression arrows named onNone in contract, domain or host", () => {
    const source = `const a = { onNone: () => 0 }
const b = { onNone: () => "" }
const c = { "onNone": () => [] }
const d = { onNone: () => ({}) }
const e = { onNone: () => true }
const f = { onNone: () => false }
const g = { onNone: () => null }
const h = { onNone: () => undefined }
const i = { onNone: () => -1 }
const j = { onNone: () => value, onSome: () => 0 }
const k = { onNone: () => makeValue() }
const l = { onNone: () => { return 0 } }
const m = { onNone: function() { return 0 } }
const n = { onNone: () => /pattern/ }
const o = { onNone: () => \`text\` }
const p = { onNone: async () => 0 }
const q = { onNone: () => [compute()] }
const r = { onNone: () => ({ value: compute() }) }
const s = { onNone: (value) => 0 }
const t = { onNone: () => [1] }
const u = { onNone: () => "the file" }
const v = { onNone: () => +2 }
const w = { onNone: () => 1.5 }
const x = { onNone: () => 1n }
const y = { onNone: () => \`\` }
const z = { onNone: () => ({ value: 1 }) }`
    for (const layer of ["contract", "domain", "host"])
      deepStrictEqual(places(source, { file: `packages/a/${layer}/src/a.ts` }), [
        "1 Fallback onNone: () => 0",
        '2 Fallback onNone: () => ""',
        '3 Fallback "onNone": () => []',
        "4 Fallback onNone: () => ({})",
        "7 Fallback onNone: () => null",
        "8 Fallback onNone: () => undefined",
        "9 Fallback onNone: () => -1",
        "22 Fallback onNone: () => +2",
        "23 Fallback onNone: () => 1.5"
      ])
    for (const file of [
      "packages/a/web/src/a.ts",
      "packages/a/src/model/a.ts",
      "apps/a/model/a.ts",
      "packages/a/modelish/src/a.ts"
    ])
      deepStrictEqual(places(source, { file }), [])
  })

  it("counts exact Result.getOrThrow and Effect.runSync member calls only in src outside tests", () => {
    const source = `const a = Result.getOrThrow(result)
const b = Effect.runSync(effect)
const c = result.pipe(Result.getOrThrow)
const d = effect.pipe(Effect.runSync)
const e = pipe(result, Result.getOrThrow)
const f = pipe(effect, Effect.runSync)
const g = Result.getOrThrow
const h = Effect.runSync
Other.getOrThrow(result)
Other.runSync(effect)
R.getOrThrow(result)
E.runSync(effect)
Result["getOrThrow"](result)
Effect["runSync"](effect)
getOrThrow(result)
runSync(effect)
// Result.getOrThrow(result), Effect.runSync(effect)
const text = "Result.getOrThrow(result), Effect.runSync(effect)"
const i = O.getOrThrow(option)
const j = option.pipe(O.getOrThrow)`
    const counted = [
      "1 Fallback Result.getOrThrow(result)",
      "2 Fallback Effect.runSync(effect)",
      "3 Fallback Result.getOrThrow",
      "4 Fallback Effect.runSync",
      "5 Fallback Result.getOrThrow",
      "6 Fallback Effect.runSync",
      "19 Fallback O.getOrThrow(option)",
      "20 Fallback O.getOrThrow"
    ]
    for (const file of [
      "src/a.ts",
      "apps/a/src/a.tsx",
      "packages/a/src/a.ts",
      "packages/a/web/src/a.tsx",
      "packages/a/contract/src/a.ts",
      "packages/a/domain/src/a.ts",
      "packages/a/host/src/a.ts"
    ])
      deepStrictEqual(places(source, { file }), counted)
    for (const file of [
      "a.ts",
      "packages/a/test/a.ts",
      "packages/a/tests/a.ts",
      "packages/a/src/a.test.ts",
      "packages/a/src/a.spec.tsx",
      "packages/a/src/test/helper.ts",
      "packages/a/src/tests/helper.ts"
    ])
      deepStrictEqual(places(source, { file }), [])
  })

  it("follows only the optionalKey's own schema chain when looking for an absence wrapper", () => {
    const source = `const a = S.optionalKey(S.String)
const b = S.String.pipe(S.optionalKey).annotateKey({ description: "b" })
const c = S.optionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeed("")))
const d = S.Struct({ x: S.optionalKey(S.String), y: S.String.pipe(S.withDecodingDefaultKey(Effect.succeed(""))) })
const e = S.Struct({ x: S.optionalKey(S.String) }).pipe(S.withDecodingDefaultKey(Effect.succeed({})))
const f = S.optionalKey(S.String).pipe(S.withDecodingDefaultTypeKey(Effect.succeed("")))
const g = S.String.pipe(S.optionalKey, S.withDecodingDefaultKey(Effect.succeed("")))
const h = S.OptionFromOptionalKey(S.String)
const i = S.OptionFromNullOr(S.optionalKey(S.String))
const j = absentAsNone(S.optionalKey(S.String))
const k = S.optionalKey(S.String).pipe(absentAsNone({ description: "k" }))
const l = emptyWhenLeftOut(S.optionalKey(S.String), noValue)
const m = pipe(S.optionalKey(S.String), S.withDecodingDefaultKey(Effect.succeed("")))
const n = S.optionalKey(S.String).annotateKey({ description: "n" }).pipe(S.OptionFromOptionalKey)
const storedFlag = S.optionalKey(StoredFlag).pipe(
  S.decodeTo(StoredFlagRead, {
    decode: SchemaGetter.withDefault(Effect.succeed("undecided")),
    encode: SchemaGetter.transformOptional(O.filter(isStoredFlag))
  }),
  S.withConstructorDefault(Effect.succeed("undecided"))
)
const o = S.optionalKey(S.String).pipe(S.decodeTo(Read, { encode: SchemaGetter.withDefault(Effect.succeed("")) }))
const p = S.optionalKey(S.String).pipe(S.decodeTo(Read, { decode: SchemaGetter.transform(read) }))
const q = S.optionalKey(S.String).pipe(S.check(() => S.withDecodingDefaultKey(Effect.succeed(""))))`
    deepStrictEqual(places(source, { file: "packages/catalog/contract/src/a.ts" }), [
      "1 Absence S.optionalKey",
      "2 Absence S.optionalKey",
      "3 Absence S.optionalKey",
      "4 Absence S.optionalKey",
      "5 Absence S.optionalKey",
      "22 Absence S.optionalKey",
      "23 Absence S.optionalKey",
      "24 Absence S.optionalKey"
    ])
    deepStrictEqual(places(source, { file: "packages/catalog/web/src/a.ts" }), [])
  })

  it("says why a file was not read", () => {
    assertNone(DefaultsRead.complaintOf(readDefaults({ file: "a.ts", source: "export const a = 1" })))
    const broken = readDefaults({ file: "a.ts", source: "export const = (x ?? 1" })
    strictEqual(DefaultsRead.placesIn(broken).length, 0)
    strictEqual(O.isSome(DefaultsRead.complaintOf(broken)), true)
  })
})

describe("the baseline", () => {
  it.effect(
    "a file may hold what its baseline names, and a file with fewer is said without failing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        {
          [held]: `export const a = (x?: number) => x ?? 0\n`,
          [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {})
        },
        run(false, {})
      )
      deepStrictEqual(said, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 1 fallback, 0 absence, 0 unwrap, 0 normalise)",
        "out: 1 files hold fewer places than their baseline: bun run beep laws defaults --write lowers it"
      ])
    })
  )

  it.effect(
    "a file the baseline does not name may hold none, and the place is said with what to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        {
          "packages/a/src/new.ts": `export const a = (x: string) =>\n  x.trim()\n`,
          [baselineFile]: baseline({}, {})
        },
        run(false, {})
      )
      strictEqual(said.length, 3)
      strictEqual(
        A.some(said, (line) => line === "err:   packages/a/src/new.ts:2  x.trim"),
        true
      )
      strictEqual(
        A.some(said, (line) => Str.startsWith("err: packages/a/src/new.ts  holds 1 normalise, and may hold 0")(line)),
        true
      )
    })
  )

  it.effect(
    "over its baseline, a file is told the place its committed version does not have",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {}) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          yield* repo.run("git", ["add", "."])
          yield* repo.run("git", [
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@t",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-qm",
            "first"
          ])
          // A line is put above, so both old places move, and a third place is written.
          yield* repo.write(
            repo.join(repo.root, held),
            `export const b = 1\n${twoFallbacks}export const c = (z?: string) => z ?? ""\n`
          )
          const found = yield* defaults([held], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(said.length, 3)
      strictEqual(
        A.some(said, (line) => line === `err:   ${held}:3  z ?? ""`),
        true
      )
      strictEqual(
        A.some(said, (line) =>
          Str.startsWith(
            `err: ${held}  holds 3 fallback, and may hold 2: Keep an existing Option through to the renderer`
          )(line)
        ),
        true
      )
    })
  )

  it.effect(
    "a test is told the asserts that narrow",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        {
          "packages/a/test/A.test.ts": `export const a = (x?: number) => x === undefined\n`,
          [baselineFile]: baseline({}, {})
        },
        run(false, {})
      )
      strictEqual(
        A.some(said, (line) => Str.includes("assertSome, assertNone or assertDefined from @effect/vitest/utils")(line)),
        true
      )
    })
  )

  it.effect(
    "a named run probes its file and possible rename credits but leaves unrelated files alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const file = "packages/a/src/new.ts"
      const other = "packages/a/src/other.ts"
      const old = "packages/a/src/old.ts"
      yield* inTree(
        { [old]: twoFallbacks, [other]: twoFallbacks, [baselineFile]: baseline(R.singleton(old, [2, 0, 0, 0]), {}) },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          yield* repo.run("git", ["mv", old, file])
          yield* repo.write(repo.join(repo.root, old), "export const fresh = true")
          const checked: Array<string> = []
          const measured = Repo.of({
            ...repo,
            exists: Effect.fn("Repo.exists")((path: string) => {
              checked.push(path)
              return repo.exists(path)
            })
          })
          const found = yield* defaults([file], { write: false, exempt: [] }).pipe(
            Effect.provideService(Repo, measured)
          )
          strictEqual(A.some(found, DefaultsFinding.guards.Over), true)
          strictEqual(A.contains(checked, repo.join(repo.root, other)), false)
        })
      )
    })
  )

  it.effect(
    "the vendored kit, the tooling and files that are not named are left alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        {
          "packages/kit/vendor.json": "{}",
          "packages/kit/src/k.ts": twoFallbacks,
          "packages/tooling/cli/src/t.ts": twoFallbacks,
          "packages/foundation/ui-system/ui/src/components/c.tsx": twoFallbacks,
          "packages/a/src/other.ts": twoFallbacks,
          "packages/a/src/clean.ts": `export const a = 1\n`,
          [baselineFile]: baseline({}, {})
        },
        run(false, { only: ["packages/a/src/clean.ts", "packages/kit/src/k.ts"] })
      )
      deepStrictEqual(said, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 0 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )
})

describe("new places still only fall", () => {
  it.effect("uses the first two moved duplicates as credit and prints only the third current place", () => {
    const file = "packages/a/src/Repeated.ts"
    const twice = "export const a = (x?: number) => x ?? 0\nexport const b = (x?: number) => x ?? 0\n"
    return inTree(
      { [file]: twice, [baselineFile]: baseline(R.singleton(file, [2, 0, 0, 0]), {}) },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* repo.write(repo.join(repo.root, file), "\n\n" + twice + "export const c = (x?: number) => x ?? 0\n")
        const findings = yield* defaults([], { write: false, exempt: [] })
        const lines = printed(render(DefaultsFinding.defaultsSentence)(findings))
        deepStrictEqual(A.filter(lines, Str.startsWith(`err:   ${file}:`)), [`err:   ${file}:5  x ?? 0`])
      })
    )
  })

  it.effect(
    "records the fuller reader once, refuses growth for every addition, and permits reductions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const optional = "packages/a/contract/src/Optional.ts"
      const fallback = "packages/a/domain/src/Fallback.ts"
      const guard = "packages/a/host/test/Guard.test.ts"
      const calls = "packages/a/src/Calls.ts"
      const sources = {
        [optional]: "const a = S.optionalKey(S.String)\n",
        [fallback]: "const a = { onNone: () => 0 }\n",
        [guard]: "if (Exit.isFailure(x)) expect(x).toBe(1)\n",
        [calls]: "const a = [Result.getOrThrow(result), effect.pipe(Effect.runSync)]\n"
      }
      const said = yield* inTree(
        R.set(sources, baselineFile, baseline({}, { reads: ["??"] })),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const wrote = yield* defaults([], { write: true, exempt: [] })
          const initial = yield* defaults([], { write: false, exempt: [] })
          const grew = yield* Effect.forEach(
            R.toEntries(sources),
            Effect.fnUntraced(function* ([file, source]): Effect.fn.Return<string[], RepoError | S.SchemaError, Repo> {
              yield* repo.write(repo.join(repo.root, file), source + Str.replace("const a", "const b")(source))
              const refused = yield* defaults([], { write: true, exempt: [] })
              yield* repo.write(repo.join(repo.root, file), source)
              return printed(render(DefaultsFinding.defaultsSentence)(refused))
            }),
            { concurrency: 1 }
          )
          yield* Effect.forEach(R.keys(sources), (file) => repo.write(repo.join(repo.root, file), "const a = 1\n"), {
            concurrency: 1
          })
          const lowered = yield* defaults([], { write: true, exempt: [] })
          const final = yield* defaults([], { write: false, exempt: [] })
          return { wrote, initial, grew, lowered, final }
        })
      )
      deepStrictEqual(printed(render(DefaultsFinding.defaultsSentence)(said.wrote)), [
        "out: defaults:check OK  defaults-baseline.json lowered: it names 4 files"
      ])
      deepStrictEqual(printed(render(DefaultsFinding.defaultsSentence)(said.initial)), [
        "out: defaults:check OK  4 files hold to the baseline (still held: 3 fallback, 2 absence, 0 unwrap, 0 normalise)"
      ])
      for (const refused of said.grew)
        strictEqual(
          A.some(refused, (line) => Str.startsWith("err: defaults:check FAIL")(line)),
          true
        )
      deepStrictEqual(printed(render(DefaultsFinding.defaultsSentence)(said.lowered)), [
        "out: defaults:check OK  defaults-baseline.json lowered: it names 0 files"
      ])
      deepStrictEqual(printed(render(DefaultsFinding.defaultsSentence)(said.final)), [
        "out: defaults:check OK  4 files hold to the baseline (still held: 0 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )
})

describe("the exemptions", () => {
  it.effect(
    "exempts only the absence of a Cell, keeping its other kinds and other files counted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const spreadsheet = "packages/catalog/domain/src/Reading/values/Cell.value.ts"
      const sibling = "packages/catalog/domain/src/Reading/values/Other.value.ts"
      const absence = `export const Cell = S.Struct({ shown: S.optionalKey(S.String), formula: S.optionalKey(S.String) })\n`
      const exempt = A.filter(exemptions, (one) => one.file === spreadsheet)
      strictEqual(exempt.length, 1)
      deepStrictEqual(
        A.flatMap(exempt, (one) => one.kinds),
        ["Absence"]
      )
      const clean = yield* inTree({ [spreadsheet]: absence, [baselineFile]: baseline({}, {}) }, run(false, { exempt }))
      deepStrictEqual(clean, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 0 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
      const said = yield* inTree(
        { [spreadsheet]: absence, [baselineFile]: baseline({}, {}) },
        run(false, {
          after: {
            [spreadsheet]: absence + `export const read = (x) => [x ?? "", O.getOrNull(x), x.trim()]\n`,
            [sibling]: absence
          },
          exempt
        })
      )
      for (const kind of ["fallback", "unwrap", "normalise"])
        strictEqual(
          A.some(said, (line) => Str.startsWith(`err: ${spreadsheet}  holds 1 ${kind}, and may hold 0`)(line)),
          true
        )
      strictEqual(
        A.some(said, (line) => Str.startsWith(`err: ${sibling}  holds 2 absence, and may hold 0`)(line)),
        true
      )
    })
  )

  const reader = "packages/a/src/CellReading.rules.ts"
  const tree = {
    [reader]: `export const read = (cell: string) => cell.trim() ?? ""\n`,
    "packages/a/src/other.ts": `export const a = 1\n`,
    [baselineFile]: baseline(R.singleton(reader, [1, 0, 0, 0]), {})
  }
  const exempt = [{ file: reader, kinds: ["Normalise" as const], why: "a cell's reader" }]

  it.effect(
    "a file named keeps the kinds named and no other, and the same code elsewhere is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const named = yield* inTree(tree, run(false, { exempt }))
      deepStrictEqual(named, [
        "out: defaults:check OK  2 files hold to the baseline (still held: 1 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
      const elsewhere = yield* inTree(
        tree,
        run(false, { after: { "packages/a/src/other.ts": `export const a = (x: string) => x.trim()\n` }, exempt })
      )
      strictEqual(
        A.some(elsewhere, (line) =>
          Str.startsWith("err: packages/a/src/other.ts  holds 1 normalise, and may hold 0")(line)
        ),
        true
      )
      const unnamed = yield* inTree(tree, run(false, {}))
      strictEqual(
        A.some(unnamed, (line) => Str.startsWith(`err: ${reader}  holds 1 normalise, and may hold 0`)(line)),
        true
      )
    })
  )

  it.effect(
    "an exemption for a file that is not there fails the run over the tree, and not one over a named file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const gone = [{ file: "packages/a/src/gone.ts", kinds: ["Normalise" as const], why: "was a reader" }]
      const said = yield* inTree(tree, run(false, { exempt: [...exempt, ...gone] }))
      deepStrictEqual(said, [
        `err: defaults:check FAIL  ${baselineFile}, or what the law reads, does not hold:`,
        "err: packages/a/src/gone.ts  is named in the law's exemptions but is not a file the law reads: take it off the list (Defaults.check.ts)"
      ])
      // Deleted and not staged: git's index still lists the file, and the exemption is an orphan all the same.
      const deleted = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("rm", [reader], { cwd: repo.root })
          const found = yield* defaults([], { write: true, exempt })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.some(deleted, (line) => Str.startsWith(`err: ${reader}  is named in the law's exemptions`)(line)),
        true
      )
      const oneFile = yield* inTree(tree, run(false, { only: ["packages/a/src/other.ts"], exempt: gone }))
      deepStrictEqual(oneFile, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 0 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )
})

describe("against main", () => {
  it.effect(
    "refuses a count raised above main's, and a file main's baseline does not name; follows a rename",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const start = { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {}) }
      const three = `${twoFallbacks}export const c = (z?: string) => z ?? ""\n`
      // The same commit raises the file's places and its count: main still holds it at 2.
      const raised = yield* inTree(
        start,
        run(false, { after: { [held]: three, [baselineFile]: baseline(R.singleton(held, [3, 0, 0, 0]), {}) } })
      )
      deepStrictEqual(raised, [
        // A count raised beside the code is code that breaks the rule: the code's heading, not the baseline's alone.
        "err: defaults:check FAIL  code that settles absence, a starting value or a clean-up by itself. A schema settles it, where the value enters (docs/standards/schema-first.md):",
        `err: ${held}  is held at [3, 0, 0, 0] in ${baselineFile}, above the [2, 0, 0, 0] main holds it to: a number only falls`
      ])
      const added = "packages/a/src/added.ts"
      const grew = yield* inTree(
        start,
        run(false, {
          after: {
            [added]: twoFallbacks,
            [baselineFile]: baseline({ [held]: [2, 0, 0, 0], [added]: [2, 0, 0, 0] }, {})
          }
        })
      )
      strictEqual(
        A.some(
          grew,
          (line) =>
            line ===
            `err: ${added}  is in ${baselineFile} but not on main: a baseline only loses files. Fix the file instead`
        ),
        true
      )
      const moved = "packages/a/src/moved.ts"
      const renamed = yield* inTree(
        start,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, moved])
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(moved, [2, 0, 0, 0]), {}))
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      // A line for a file that is gone would hand its allowance to the next file at that path.
      const gone = "packages/a/src/gone.ts"
      const left = yield* inTree(
        start,
        run(false, { after: R.singleton(baselineFile, baseline({ [held]: [2, 0, 0, 0], [gone]: [1, 0, 0, 0] }, {})) })
      )
      strictEqual(
        A.some(
          left,
          (line) =>
            line ===
            `err: ${gone}  is in ${baselineFile} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off (bun run beep laws defaults --write), so a new file at its path inherits nothing`
        ),
        true
      )
      // A file moved with `git mv` and its line not yet moved: the check names the fix, and `--write` makes it.
      const before = yield* inTree(
        start,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, moved])
          const checkFound = yield* defaults([], { write: false, exempt: [] })
          const check = printed(render(DefaultsFinding.defaultsSentence)(checkFound))
          const wroteFound = yield* defaults([], { write: true, exempt: [] })
          const wrote = printed(render(DefaultsFinding.defaultsSentence)(wroteFound))
          const afterFound = yield* defaults([], { write: false, exempt: [] })
          const after = printed(render(DefaultsFinding.defaultsSentence)(afterFound))
          const stored = yield* repo.text(repo.join(repo.root, baselineFile))
          return { check, wrote, after, stored }
        })
      )
      deepStrictEqual(before.check, [
        `err: defaults:check FAIL  ${baselineFile}, or what the law reads, does not hold:`,
        `err: ${held}  is in ${baselineFile} but was renamed to ${moved}: bun run beep laws defaults --write moves its line`
      ])
      deepStrictEqual(before.wrote, ["out: defaults:check OK  defaults-baseline.json lowered: it names 1 files"])
      strictEqual(Str.includes(`"${moved}": [2, 0, 0, 0]`)(before.stored), true)
      deepStrictEqual(before.after, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
      // Moved out of what the law reads (a declaration file), its line is only taken off: `--write` moves nothing.
      const declared = yield* inTree(
        start,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, "packages/a/src/held.d.ts"])
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.contains(
          declared,
          `err: ${held}  is in ${baselineFile} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off (bun run beep laws defaults --write), so a new file at its path inherits nothing`
        ),
        true
      )
      // A new file at the old name keeps the line, so the moved file does not borrow it too.
      const both = yield* inTree(
        start,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, moved])
          yield* repo.write(repo.join(repo.root, held), twoFallbacks)
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.some(both, (line) => Str.startsWith(`err: ${moved}  holds 2 fallback, and may hold 0`)(line)),
        true
      )
      // Nor does the baseline lend it twice: a line for the moved file beside the old name's is new to main, whether the
      // move and the new file are still in the tree (git sees a rename, and the law names the move) or committed (git
      // sees a change of the old file and a new one).
      const twice = (committed: boolean) =>
        inTree(
          start,
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.run("git", ["mv", held, moved])
            yield* repo.write(repo.join(repo.root, held), twoFallbacks)
            yield* repo.write(
              repo.join(repo.root, baselineFile),
              baseline({ [held]: [2, 0, 0, 0], [moved]: [2, 0, 0, 0] }, {})
            )
            if (committed) {
              yield* repo.run("git", ["add", "--all"])
              yield* repo.run("git", [
                "-c",
                "user.name=Test",
                "-c",
                "user.email=test@example.test",
                "-c",
                "commit.gpgsign=false",
                "commit",
                "-q",
                "-m",
                "moves it, and writes a new file at its name"
              ])
            }
            const found = yield* defaults([], { write: false, exempt: [] })
            return printed(render(DefaultsFinding.defaultsSentence)(found))
          })
        )
      const notTwice = `err: ${moved}  is in ${baselineFile} but not on main:`
      const inTheTree = yield* twice(false)
      const committedBoth = yield* twice(true)
      strictEqual(
        A.contains(
          inTheTree,
          `${notTwice} it was moved from ${held}, and a file is at ${held} again, which keeps what main held there, so this one starts from nothing. Fix the file instead`
        ),
        true
      )
      strictEqual(A.contains(committedBoth, `${notTwice} a baseline only loses files. Fix the file instead`), true)
      deepStrictEqual(renamed, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )
})

describe("--write", () => {
  it.effect(
    "records the tree when there is no baseline yet, then only lowers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        { [held]: twoFallbacks, "packages/a/src/clean.ts": `export const a = 1\n` },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const firstFound = yield* defaults([], { write: true, exempt: [] })
          const first = printed(render(DefaultsFinding.defaultsSentence)(firstFound))
          const stored = yield* repo.text(repo.join(repo.root, baselineFile))
          yield* repo.write(repo.join(repo.root, held), `export const a = (x?: number) => x ?? 0\n`)
          const loweredFound = yield* defaults([], { write: true, exempt: [] })
          const lowered = printed(render(DefaultsFinding.defaultsSentence)(loweredFound))
          const after = yield* repo.text(repo.join(repo.root, baselineFile))
          yield* repo.write(repo.join(repo.root, held), `${twoFallbacks}export const c = (z?: string) => z ?? ""\n`)
          const raisedFound = yield* defaults([], { write: true, exempt: [] })
          const raised = printed(render(DefaultsFinding.defaultsSentence)(raisedFound))
          const kept = yield* repo.text(repo.join(repo.root, baselineFile))
          return { first, stored, lowered, after, raised, kept }
        })
      )
      deepStrictEqual(said.first, ["out: defaults:check OK  defaults-baseline.json lowered: it names 1 files"])
      strictEqual(
        said.stored,
        `{\n  "counts": ["Fallback", "Absence", "Unwrap", "Normalise"],\n  "reads": [\n    ${A.join(
          A.map(whatIsCounted, (one) => `"${one}"`),
          ",\n    "
        )}\n  ],\n  "files": {\n    "${held}": [2, 0, 0, 0]\n  }\n}\n`
      )
      strictEqual(Str.includes(`"${held}": [1, 0, 0, 0]`)(said.after), true)
      strictEqual(
        A.some(said.raised, (line) => Str.startsWith("err: defaults:check FAIL")(line)),
        true
      )
      strictEqual(said.kept, said.after)
    })
  )

  it.effect(
    "a baseline written before the reader counted more is said, written anew, and not held to the old one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      // Main's baseline was written when only \`??\` was counted: one place. The reader counts two here.
      const older = ["??"]
      const source = `export const a = (x?: number, y?: string) => [x ?? 0, y || ""]\n`
      const said = yield* inTree(
        { [held]: source, [baselineFile]: baseline(R.singleton(held, [1, 0, 0, 0]), { reads: older }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const beforeFound = yield* defaults([], { write: false, exempt: [] })
          const before = printed(render(DefaultsFinding.defaultsSentence)(beforeFound))
          const wroteFound = yield* defaults([], { write: true, exempt: [] })
          const wrote = printed(render(DefaultsFinding.defaultsSentence)(wroteFound))
          const stored = yield* repo.text(repo.join(repo.root, baselineFile))
          const afterFound = yield* defaults([], { write: false, exempt: [] })
          const after = printed(render(DefaultsFinding.defaultsSentence)(afterFound))
          return { before, wrote, stored, after }
        })
      )
      strictEqual(
        A.some(said.before, (line) =>
          Str.startsWith(`err: ${baselineFile} was written before the law counted what it counts now`)(line)
        ),
        true
      )
      deepStrictEqual(said.wrote, ["out: defaults:check OK  defaults-baseline.json lowered: it names 1 files"])
      strictEqual(Str.includes(`"${held}": [2, 0, 0, 0]`)(said.stored), true)
      // Main still holds the file at 1, of fewer things: the count of 2 is not refused as raised.
      deepStrictEqual(said.after, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )

  it.effect(
    "takes no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(R.singleton(held, twoFallbacks), run(true, { only: [held] }))
      strictEqual(said.length, 1)
      strictEqual(
        A.some(said, (line) => Str.startsWith("err: --write lowers the baseline for the whole tree")(line)),
        true
      )
    })
  )
})

describe("main's baseline written for a reader that counted less", () => {
  // Main's baseline was written when only `??` was counted. Its numbers are of fewer things, so each line is held to
  // what this reader finds in the file as it stood on main.
  const older = ["??"]

  it.effect(
    "passes code nobody changed, and refuses a place written since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const widened = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline({}, { reads: older }) },
        run(false, { after: R.singleton(baselineFile, baseline(R.singleton(held, [2, 0, 0, 0]), {})) })
      )
      deepStrictEqual(widened, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
      const three = `${twoFallbacks}export const c = (z?: string) => z ?? ""
`
      const written = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline({}, { reads: older }) },
        run(false, { after: { [held]: three, [baselineFile]: baseline(R.singleton(held, [3, 0, 0, 0]), {}) } })
      )
      strictEqual(
        A.contains(
          written,
          `err: ${held}  is held at [3, 0, 0, 0] in ${baselineFile}, above the [2, 0, 0, 0] this reader finds in it on main (main's baseline counts less, so the file is held to its code there): a number only falls`
        ),
        true
      )
    })
  )

  it.effect(
    "holds each kind to its own count there, not to the larger of main's line and the code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      // Main's line allows 2 fallbacks; the code there holds 1 fallback and 1 absence. The file now holds 2 and 1: each
      // kind is above one of the two, so a larger-of-both per kind would let a place written since through.
      const there = `export const a = (x?: number, y?: number) => [x ?? 0, y === undefined]
`
      const now = `export const a = (x?: number, y?: number) => [x ?? 0, y === undefined, x ?? 1]
`
      const said = yield* inTree(
        { [held]: there, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), { reads: older }) },
        run(false, { after: { [held]: now, [baselineFile]: baseline(R.singleton(held, [2, 1, 0, 0]), {}) } })
      )
      strictEqual(
        A.some(said, (line) =>
          Str.startsWith(`err: ${held}  is held at [2, 1, 0, 0] in ${baselineFile}, above the [1, 1, 0, 0]`)(line)
        ),
        true
      )
    })
  )

  it.effect(
    "credits a moved file from its old name's code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const moved = "packages/a/src/moved.ts"
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [1, 0, 0, 0]), { reads: older }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, moved])
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(moved, [2, 0, 0, 0]), {}))
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      deepStrictEqual(said, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )

  it.effect(
    "gives no credit to a file the law did not read there (a registry component moved into its reach)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const registry = "packages/foundation/ui-system/ui/src/components/tour.tsx"
      const moved = "packages/foundation/ui-system/ui/src/tour-moved.tsx"
      const said = yield* inTree(
        { [registry]: twoFallbacks, [baselineFile]: baseline({}, { reads: older }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", registry, moved])
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(moved, [2, 0, 0, 0]), {}))
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.contains(
          said,
          `err: ${moved}  is in ${baselineFile} but not on main: a baseline only loses files. Fix the file instead`
        ),
        true
      )
    })
  )

  it.effect(
    "refuses to compare when git cannot list the files there, rather than reading an empty list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline({}, { reads: older }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(held, [2, 0, 0, 0]), {}))
          // git answers a code other than 0 when it could not list them: a list it could not give, never an empty one.
          const failing = Repo.of({
            ...repo,
            run: dual(
              (args) => P.isString(args[0]),
              (
                self: Parameters<RepoShape["run"]>[0],
                args: Parameters<RepoShape["run"]>[1],
                options?: Parameters<RepoShape["run"]>[2]
              ) => {
                const perform: RunTool = dual(
                  3,
                  Effect.fn("failingGrep")(function* (
                    command: Parameters<RepoShape["run"]>[0],
                    args: Parameters<RepoShape["run"]>[1],
                    options: Parameters<RepoShape["run"]>[2]
                  ): Effect.fn.Return<ToolAnswer, RepoError> {
                    if (A.contains(args, "--no-renames"))
                      return toolAnswer({ bytes: new Uint8Array(), stdout: "", stderr: "diff broke\n", code: 2 })
                    return yield* repo.run(command, args, options)
                  })
                )
                return perform(self, args, options)
              }
            )
          })
          const found = yield* Effect.provideService(defaults([], { write: false, exempt: [] }), Repo, failing)
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.contains(
          said,
          `err: ${baselineFile} could not be compared with main: git could not list the files at the base (diff broke)`
        ),
        true
      )
    })
  )
})

describe("what git lists", () => {
  // A path git would quote (a letter outside ASCII) is read only when git is asked for its lists split by NUL.
  const quoted = "packages/a/src/café.ts"

  it.effect(
    "reads a file whose name git quotes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        R.singleton(baselineFile, baseline({}, {})),
        run(false, { after: R.singleton(quoted, twoFallbacks) })
      )
      strictEqual(
        A.some(said, (line) => Str.startsWith(`err: ${quoted}  holds 2 fallback, and may hold 0`)(line)),
        true
      )
    })
  )

  it.effect(
    "credits a file whose name git quotes from main's code, whatever colour git is told to print in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        { [quoted]: twoFallbacks, [baselineFile]: baseline({}, { reads: ["??"] }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["config", "color.ui", "always"])
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(quoted, [2, 0, 0, 0]), {}))
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      deepStrictEqual(said, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )

  it.effect(
    "takes an empty vendor.json at the base as a kit the law did not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const kept = "packages/k/src/kept.ts"
      const said = yield* inTree(
        { "packages/k/vendor.json": "", [kept]: twoFallbacks, [baselineFile]: baseline({}, { reads: ["??"] }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          // The folder stops being a kit: its code comes into the law's reach, and owes what it holds.
          yield* repo.run("git", ["rm", "-q", "packages/k/vendor.json"])
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(kept, [2, 0, 0, 0]), {}))
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.contains(
          said,
          `err: ${kept}  is in ${baselineFile} but not on main: a baseline only loses files. Fix the file instead`
        ),
        true
      )
    })
  )

  it.effect(
    "takes a line off for a file git ignores, as CI would, though one is on the disk",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const stray = "packages/a/src/stray.ts"
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline({ [held]: [2, 0, 0, 0], [stray]: [1, 0, 0, 0] }, {}) },
        run(false, { after: { ".gitignore": `${stray}\n`, [stray]: `export const a = (x?: number) => x ?? 0\n` } })
      )
      strictEqual(
        A.contains(
          said,
          `err: ${stray}  is in ${baselineFile} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off (bun run beep laws defaults --write), so a new file at its path inherits nothing`
        ),
        true
      )
    })
  )

  it.effect(
    "names the move when a moved file is over because a file is at its old name again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const moved = "packages/a/src/moved.ts"
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {}) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, moved])
          yield* repo.write(repo.join(repo.root, held), twoFallbacks)
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.contains(
          said,
          `err: ${moved}  was moved from ${held}, and a file is at ${held} again, which keeps that name's line, so this one may hold none`
        ),
        true
      )
      strictEqual(
        A.some(said, (line) => Str.startsWith(`err: ${moved}  holds 2 fallback, and may hold 0`)(line)),
        true
      )
    })
  )
})

describe("what git says of a move, and when it cannot say", () => {
  const moved = "packages/a/src/moved.ts"

  it.effect(
    "follows a rename from a name git quotes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const quoted = "packages/a/src/café.ts"
      const said = yield* inTree(
        { [quoted]: twoFallbacks, [baselineFile]: baseline(R.singleton(quoted, [2, 0, 0, 0]), {}) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", quoted, moved])
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(moved, [2, 0, 0, 0]), {}))
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      deepStrictEqual(said, [
        "out: defaults:check OK  1 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
    })
  )

  it.effect(
    "does not blame the move for a moved file over a line of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const three = `${twoFallbacks}export const c = (z?: string) => z ?? ""\n`
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {}) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["mv", held, moved])
          yield* repo.write(repo.join(repo.root, held), twoFallbacks)
          yield* repo.write(repo.join(repo.root, moved), three)
          yield* repo.write(
            repo.join(repo.root, baselineFile),
            baseline({ [held]: [2, 0, 0, 0], [moved]: [2, 0, 0, 0] }, {})
          )
          const found = yield* defaults([], { write: false, exempt: [] })
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.some(said, (line) => Str.startsWith(`err: ${moved}  holds 3 fallback, and may hold 2`)(line)),
        true
      )
      strictEqual(
        A.some(said, (line) => Str.startsWith(`err: ${moved}  was moved from`)(line)),
        false
      )
    })
  )

  it.effect(
    "refuses to compare when git cannot make the empty tree the base's files are listed from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline({}, { reads: ["??"] }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, baselineFile), baseline(R.singleton(held, [2, 0, 0, 0]), {}))
          const failing = Repo.of({
            ...repo,
            run: dual(
              (args) => P.isString(args[0]),
              (
                self: Parameters<RepoShape["run"]>[0],
                args: Parameters<RepoShape["run"]>[1],
                options?: Parameters<RepoShape["run"]>[2]
              ) => {
                const perform: RunTool = dual(
                  3,
                  Effect.fn("failingHash")(function* (
                    command: Parameters<RepoShape["run"]>[0],
                    args: Parameters<RepoShape["run"]>[1],
                    options: Parameters<RepoShape["run"]>[2]
                  ): Effect.fn.Return<ToolAnswer, RepoError> {
                    if (A.contains(args, "hash-object"))
                      return toolAnswer({ bytes: new Uint8Array(), stdout: "", stderr: "hash broke\n", code: 128 })
                    return yield* repo.run(command, args, options)
                  })
                )
                return perform(self, args, options)
              }
            )
          })
          const found = yield* Effect.provideService(defaults([], { write: false, exempt: [] }), Repo, failing)
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      strictEqual(
        A.contains(
          said,
          `err: ${baselineFile} could not be compared with main: git could not list the files at the base (hash broke)`
        ),
        true
      )
    })
  )
})

describe("when git cannot list today's files", () => {
  it.effect(
    "says what git said, trimmed, and checks nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const said = yield* inTree(
        { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {}) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const failing = Repo.of({
            ...repo,
            run: dual(
              (args) => P.isString(args[0]),
              (
                self: Parameters<RepoShape["run"]>[0],
                args: Parameters<RepoShape["run"]>[1],
                options?: Parameters<RepoShape["run"]>[2]
              ) => {
                const perform: RunTool = dual(
                  3,
                  Effect.fn("failingList")(function* (
                    command: Parameters<RepoShape["run"]>[0],
                    args: Parameters<RepoShape["run"]>[1],
                    options: Parameters<RepoShape["run"]>[2]
                  ): Effect.fn.Return<ToolAnswer, RepoError> {
                    if (A.contains(args, "ls-files"))
                      return toolAnswer({ bytes: new Uint8Array(), stdout: "", stderr: "ls broke\n", code: 128 })
                    return yield* repo.run(command, args, options)
                  })
                )
                return perform(self, args, options)
              }
            )
          })
          const found = yield* Effect.provideService(defaults([], { write: false, exempt: [] }), Repo, failing)
          return printed(render(DefaultsFinding.defaultsSentence)(found))
        })
      )
      deepStrictEqual(said, [
        `err: defaults:check FAIL  ${baselineFile}, or what the law reads, does not hold:`,
        "err: git could not list the files, so none was checked: ls broke"
      ])
    })
  )
})

describe("a carried line", () => {
  const left = "packages/a/src/left.ts"
  const right = "packages/a/src/right.ts"
  // Unlike the file split, so git sees no rename and each half is new to main.
  const half = (name: string): string =>
    `export const ${name}Total = (amount?: number): number => amount ?? Number.parseInt("1", 10)\n`
  const start = { [held]: twoFallbacks, [baselineFile]: baseline(R.singleton(held, [2, 0, 0, 0]), {}) }
  const carriedLine: {
    (from: ReadonlyArray<string>): (places: number) => unknown
    (places: number, from: ReadonlyArray<string>): unknown
  } = dual(2, (places: number, from: ReadonlyArray<string>): unknown => ({ held: [places, 0, 0, 0], from }))

  /** The run after `held` is split into `left` and `right`, with the baseline's lines for the two halves. */
  const split = Effect.fnUntraced(function* (
    lines: R.ReadonlyRecord<string, unknown>
  ): Effect.fn.Return<
    { readonly check: ReadonlyArray<string>; readonly stored: string },
    RepoError | S.SchemaError,
    Repo
  > {
    const repo = yield* Repo
    yield* onMain()
    yield* repo.run("git", ["rm", "-q", held])
    yield* repo.write(repo.join(repo.root, left), half("left"))
    yield* repo.write(repo.join(repo.root, right), half("right"))
    yield* repo.write(
      repo.join(repo.root, baselineFile),
      json({ counts: ["Fallback", "Absence", "Unwrap", "Normalise"], reads: whatIsCounted, files: lines })
    )
    const checked = yield* defaults([], { write: false, exempt: [] })
    const check = printed(render(DefaultsFinding.defaultsSentence)(checked))
    yield* defaults([], { write: true, exempt: [] })
    const stored = yield* repo.text(repo.join(repo.root, baselineFile))
    return { check, stored }
  })

  it.effect(
    "takes a split's places from the file main named, and --write keeps where they came from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const carried = yield* inTree(start, split({ [left]: carriedLine(1, [held]), [right]: carriedLine(1, [held]) }))
      deepStrictEqual(carried.check, [
        "out: defaults:check OK  2 files hold to the baseline (still held: 2 fallback, 0 absence, 0 unwrap, 0 normalise)"
      ])
      strictEqual(
        Str.includes(`"${left}": {\n      "held": [1, 0, 0, 0],\n      "from": ["${held}"]\n    }`)(carried.stored),
        true
      )
      // Without its from, a half is new to main, as before.
      const plain = yield* inTree(start, split({ [left]: [1, 0, 0, 0], [right]: carriedLine(1, [held]) }))
      deepStrictEqual(A.filter(plain.check, Str.includes("not on main")), [
        `err: ${left}  is in ${baselineFile} but not on main: a baseline only loses files. Fix the file instead`
      ])
    })
  )

  it.effect(
    "refuses halves that hold more than main's line lent, and a from main does not name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const greedy = yield* inTree(start, split({ [left]: carriedLine(2, [held]), [right]: carriedLine(1, [held]) }))
      deepStrictEqual(A.filter(greedy.check, Str.includes("are carried at")), [
        `err: ${left}, ${right}  are carried at [3, 0, 0, 0] in ${baselineFile}, above the [2, 0, 0, 0] main's lines for ${held} leave: a carried line takes no more than its files held`
      ])
      const never = "packages/a/src/never.ts"
      const unnamed = yield* inTree(start, split({ [left]: carriedLine(1, [never]), [right]: carriedLine(1, [held]) }))
      deepStrictEqual(A.filter(unnamed.check, Str.includes("is named in a carried line's from")), [
        `err: ${never}  is named in a carried line's from in ${baselineFile}, but main's baseline does not name it: carry places only from files main lists, or fix the file instead`
      ])
    })
  )
})
