/**
 * Regression cases for package identity names.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { IdentityRule } from "../src/commands/Laws/internal/identityModels.ts"
import type { SourceFile } from "../src/commands/Laws/internal/identityPackage.ts"
import { readPackage } from "../src/commands/Laws/internal/identityPackage.ts"

const pkg = { name: "@inventory/probe", root: "packages/probe" }

const identityFile: SourceFile = {
  file: "packages/probe/src/internal/identity.ts",
  source: `import * as Identity from "@beep/identity/Identity"\nexport const $I = Identity.make("@inventory/probe")\n`
}

const head = A.join(
  [
    `import * as S from "effect/Schema"`,
    `import * as Context from "effect/Context"`,
    `import { LiteralKit } from "@beep/schema/LiteralKit"`,
    ``
  ],
  "\n"
)

/** A file of the probe's `src`, its imports first: `fileIn("A.ts")(body)`. */
const fileIn =
  (name: string) =>
  (body: string): SourceFile => ({ file: `packages/probe/src/${name}`, source: `${head}${body}\n` })

/** The rules the law reports over the package, sorted, each once. */
const rulesOf = (files: ReadonlyArray<SourceFile>): ReadonlyArray<IdentityRule> =>
  A.sort(
    A.dedupe(A.map(readPackage({ package: pkg, files: [identityFile, ...files] }).findings, (finding) => finding.rule)),
    Order.String
  )

/** One attempt: what it breaks, its files and what the expected rules. */
interface Attempt {
  readonly name: string
  readonly files: ReadonlyArray<SourceFile>
  readonly expected: ReadonlyArray<IdentityRule>
}

const composer = `import { $I } from "./internal/identity.ts"\n`
const record = `{ a: S.String }, { description: "x" }`

describe("the law on purpose: the ten attempts the audit was asked for", () => {
  const attempts: ReadonlyArray<Attempt> = [
    {
      name: "1. an alias of $I (const $J = $I)",
      files: [fileIn("A.ts")(`${composer}const $J = $I\nexport class X extends S.Class<X>($J.id("X"))(${record}) {}`)],
      expected: ["R1", "R5"]
    },
    {
      name: "2. a re-exported composer (export { $I } from ./internal/identity.ts in B, imported from B)",
      files: [
        { file: "packages/probe/src/B.ts", source: `export { $I } from "./internal/identity.ts"\n` },
        fileIn("A.ts")(`import { $I } from "./B.ts"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`)
      ],
      expected: ["R1", "R5"]
    },
    {
      name: "3. const id = $I.id",
      files: [fileIn("A.ts")(`${composer}const id = $I.id\nexport class X extends S.Class<X>(id("X"))(${record}) {}`)],
      expected: ["R1", "R5"]
    },
    {
      name: "4. a name built by a function",
      files: [
        fileIn("A.ts")(
          `${composer}const nameOf = (s: string) => s\nexport class X extends S.Class<X>($I.id(nameOf("X")))(${record}) {}`
        )
      ],
      expected: ["R2"]
    },
    {
      name: "5. a second Identity.make in a test helper under src, imported by src",
      files: [
        {
          file: "packages/probe/src/testing/helper.ts",
          source: `import * as Identity from "@beep/identity/Identity"\nexport const $T = Identity.make("@inventory/probe")\n`
        },
        fileIn("A.ts")(
          `import { $T } from "./testing/helper.ts"\nexport class X extends S.Class<X>($T.id("X"))(${record}) {}`
        )
      ],
      expected: ["R1", "R5"]
    },
    {
      name: "5b. the same helper under test/, imported by src as $I",
      files: [
        fileIn("A.ts")(
          `import { $I } from "../test/helper.ts"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`
        )
      ],
      expected: ["R1", "R5"]
    },
    {
      name: "6. a literal key equal to what the composer would give",
      files: [
        fileIn("A.ts")(
          `export class X extends S.Class<X>("@inventory/probe/X")(${record}) {}\nexport class Svc extends Context.Service<Svc, {}>()("@inventory/probe/Svc") {}`
        )
      ],
      expected: ["R5"]
    },
    {
      name: "7. a schema exported through an object",
      files: [fileIn("A.ts")(`const Hidden = S.String.check(S.isMinLength(1))\nexport const schemas = { Hidden }`)],
      expected: ["R5"]
    },
    {
      name: "8. a class expression assigned to a const, and S.Class with no class",
      files: [
        fileIn("A.ts")(
          `export const X = class extends S.Class<any>("whatever")({ a: S.String }) {}\nexport const Y = S.Class<any>("whatever2")({ a: S.String })`
        )
      ],
      expected: ["R5", "R6"]
    },
    {
      name: "9. export default of a class",
      files: [fileIn("A.ts")(`export default class extends S.Class<any>("whatever")({ a: S.String }) {}`)],
      expected: ["R5", "R6"]
    },
    {
      name: "9b. export default of a plain schema",
      files: [fileIn("A.ts")(`export default S.String.check(S.isMinLength(1))`)],
      expected: ["R5"]
    },
    {
      name: "10. a namespace holding a class and a schema const",
      files: [
        fileIn("A.ts")(
          `export namespace NS {\n  export class X extends S.Class<X>("whatever")({ a: S.String }) {}\n  export const Y = S.String.check(S.isMinLength(1))\n}`
        )
      ],
      expected: ["R5", "R6"]
    },
    {
      name: "10b. a namespace const alone",
      files: [fileIn("A.ts")(`export namespace NS {\n  export const Y = S.String.check(S.isMinLength(1))\n}`)],
      expected: ["R5"]
    }
  ]
  for (const attempt of attempts) {
    it(attempt.name, () => {
      expect(rulesOf(attempt.files)).toStrictEqual(attempt.expected)
    })
  }
})

describe("reachable schema forms", () => {
  const reachable: ReadonlyArray<Attempt> = [
    {
      name: "S.instanceOf(File): a schema maker whose name starts small and is not on the law's list",
      files: [fileIn("A.ts")(`export const BrowserFile = S.instanceOf(File)`)],
      expected: ["R5"]
    },
    {
      name: "Patch.pipe(S.Array, S.fromJsonString): steps passed as values, not calls",
      files: [
        fileIn("A.ts")(
          `import { Patch } from "./Patch.ts"\nexport const Patches = Patch.pipe(S.Array, S.fromJsonString)`
        )
      ],
      expected: ["R5"]
    },
    {
      name: "LiteralKit([...]).toTaggedUnion(tag)({...}) with no annotation: a call of a call",
      files: [fileIn("A.ts")(`export const Kind = LiteralKit(["a", "b"]).toTaggedUnion("kind")({ a: {}, b: {} })`)],
      expected: ["R5"]
    },
    {
      name: "Kit.pick([...]) on a LiteralKit from another file",
      files: [fileIn("A.ts")(`import { Ops } from "./Ops.ts"\nexport const Some = Ops.pick(["a"])`)],
      expected: ["R5"]
    },
    {
      name: "Data.pipe(withStatics(...)): a step from outside effect/Schema",
      files: [
        fileIn("A.ts")(
          `import { withStatics } from "@beep/schema/withStatics"\nimport { Data } from "./Data.ts"\nexport const Group = Data.pipe(withStatics(() => ({ of: 1 })))`
        )
      ],
      expected: ["R5"]
    },
    {
      name: "an object of schemas, exported",
      files: [
        fileIn("A.ts")(`export const NS = { Y: S.String.check(S.isMinLength(1)), Z: S.Struct({ a: S.String }) }`)
      ],
      expected: ["R5"]
    }
  ]
  for (const attempt of reachable) {
    it(attempt.name, () => {
      expect(rulesOf(attempt.files)).toStrictEqual(attempt.expected)
    })
  }
})

describe("hand-written identifiers with computed and literal values", () => {
  it("a check whose identifier is a variable is refused alongside a literal", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `const ID = "Even"\nconst isEven = S.makeFilter((n: number) => n % 2 === 0, { identifier: ID, description: "e" })`
        )
      ])
    ).toStrictEqual(["R5", "R6"])
    expect(
      rulesOf([
        fileIn("A.ts")(
          `const isEven = S.makeFilter((n: number) => n % 2 === 0, { identifier: "Even", description: "e" })`
        )
      ])
    ).toStrictEqual(["R5", "R6"])
  })
  it("a local schema whose identifier is a variable is refused alongside a literal", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `const ID = "@inventory/probe/K"\nconst K = S.String.annotate({ identifier: ID, description: "k" })`
        )
      ])
    ).toStrictEqual(["R5"])
    expect(
      rulesOf([fileIn("A.ts")(`const K = S.String.annotate({ identifier: "K", description: "k" })`)])
    ).toStrictEqual(["R5"])
  })
})

describe("files already using the composer", () => {
  it("a file of src/internal/ that imports ./identity.ts resolves the package composer", () => {
    const internal: SourceFile = {
      file: "packages/probe/src/internal/x.ts",
      source: `${head}import { $I } from "./identity.ts"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}\n`
    }
    expect(rulesOf([internal])).toStrictEqual([])

    expect(
      rulesOf([fileIn("X.ts")(`${composer}export class X extends S.Class<X>($I.id("X"))(${record}) {}`)])
    ).toStrictEqual([])
  })
})

describe("what the law does hold (control cases)", () => {
  it("accepts an eager static schema view and refuses the same name in a repeated initializer", () => {
    const view = 'S.fromJsonString(S.String).pipe($I.annotate("ValueFromJson", { description: "Text" }))'
    const withMember = (member: string) => fileIn("Value.ts")(`${composer}class Value { ${member} }`)
    expect(rulesOf([withMember(`static readonly FromJson = ${view}`)])).toStrictEqual([])
    expect(rulesOf([withMember(`readonly FromJson = ${view}`)])).toContain("R3")
    expect(rulesOf([withMember(`static readonly build = () => ${view}`)])).toContain("R3")
  })

  it("a Context.Service named through $I.id with another name is R3", () => {
    expect(
      rulesOf([fileIn("A.ts")(`${composer}export class Svc extends Context.Service<Svc, {}>()($I.id("Other")) {}`)])
    ).toStrictEqual(["R3"])
  })
  it("a tagged error whose tag differs from its class is R3", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `${composer}export class Gone extends S.TaggedError<Gone>($I.id("Gone"))("Missing", {}, { description: "g" }) {}`
        )
      ])
    ).toStrictEqual(["R3"])
  })
  it("Identity.make outside src/internal/identity.ts is R1", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `import * as Identity from "@beep/identity/Identity"\nconst $I = Identity.make("@inventory/probe")\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`
        )
      ])
    ).toStrictEqual(["R1", "R5"])
  })
  it("another package's internal/identity is R1", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `import { $I } from "@inventory/kernel/internal/identity"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`
        )
      ])
    ).toStrictEqual(["R1", "R5"])
  })
  it("recognises the schema utility export by origin after the name annotation", () => {
    const named = 'S.String.pipe($I.annotate("Name", { description: "A name" }), attach(() => ({})))'
    const from = (module: string) =>
      fileIn("Name.ts")(`${composer}import { withStatics as attach } from "${module}"\nexport const Name = ${named}`)
    expect(rulesOf([from("@beep/schema/SchemaUtils")])).toStrictEqual([])
    expect(rulesOf([from("./unrelated.ts")])).toStrictEqual(["R7"])
  })
  it("a check after the composer's annotation, and .annotate($I.named(...)) on a schema, are R7", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `${composer}export const N = S.String.pipe($I.annotate("N", { description: "n" }), S.check(S.isMinLength(1)))`
        )
      ])
    ).toStrictEqual(["R7"])
    expect(
      rulesOf([fileIn("A.ts")(`${composer}export const N = S.String.annotate($I.named("N", { description: "n" }))`)])
    ).toStrictEqual(["R7"])
  })
  it("one name through $I.id and $I.named in a package is R4", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `${composer}export class X extends S.Class<X>($I.id("X"))(${record}) {}\nexport const isX = S.makeFilter((s: string) => s.length > 0, $I.named("X", { description: "y" }))`
        )
      ])
    ).toStrictEqual(["R4", "R6", "R7"])
  })
  it("a class record with a computed description is R6", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `${composer}const d = "x"\nexport class X extends S.Class<X>($I.id("X"))({ a: S.String }, { description: d }) {}`
        )
      ])
    ).toStrictEqual(["R6"])
  })
})

describe("identity rules on migrated packages", () => {
  it("allows a prefix only when the package repeats the declaration name, in either file order", () => {
    const prefixed = fileIn("A.ts")(
      composer + 'class State extends S.Class<State>($I.id("ItemState"))({}, {description:"item"}) {}'
    )
    const plain = fileIn("Z.ts")(
      composer + 'class State extends S.Class<State>($I.id("State"))({}, {description:"state"}) {}'
    )
    expect(rulesOf([prefixed, plain])).toEqual([])
    expect(rulesOf([prefixed])).toEqual(["R3"])
  })
  it("exempts only the wire side attached to the schema of that same name", () => {
    const wire = fileIn("Wire.ts")(
      composer +
        'export const Word = S.String.pipe($I.annotate("Word",{description:"word"}), S.annotateEncoded($I.named("Word",{description:"wire"})))'
    )
    expect(rulesOf([wire])).toEqual([])
    const second = fileIn("Next.ts")(
      composer +
        'export const Next = S.String.pipe($I.annotate("Next",{description:"next"}), S.annotateEncoded($I.named("Word",{description:"wire"})))'
    )
    expect(rulesOf([second, wire])).toContain("R4")
  })
  it("reads a curried block name in its outer call and rejects a computed name", () => {
    const block =
      composer +
      'import * as Domain from "@alchemy.run/domain"\nclass Event extends Domain.Event("Counted", {}, $I.named({description:"counted"})("Counted")) {}'
    expect(rulesOf([fileIn("Event.ts")(block)])).toEqual([])
    expect(rulesOf([fileIn("Event.ts")(Str.replace(')("Counted")', ")(computed)")(block))])).toContain("R2")
  })
  it("rejects a shortened request-context key and an identifier on a check without parameters", () => {
    expect(
      rulesOf([
        fileIn("Actor.ts")(
          composer +
            'import * as Domain from "@alchemy.run/domain"\nclass Actor extends Domain.RequestContext<Actor>()($I.id("Actor"), S.String) {}'
        )
      ])
    ).toContain("R5")
    expect(rulesOf([fileIn("Check.ts")("const filter = S.isInt(annotations)")])).toContain("R6")
  })
})

describe("identity evidence at the declaration", () => {
  const probes: ReadonlyArray<readonly [string, ReadonlyArray<IdentityRule>]> = [
    ["export const bag = {...{Word:S.String}}", ["R5"]],
    ["const bag = {Word:S.String}; export const Word=bag.Word", ["R5"]],
    ["export default [S.String] as const", ["R5"]],
    ["const build = () => S.String; export const First = build()", ["R5"]],
    ["function build(){ return S.String }; export const First = build()", ["R5"]],
    ["const build = () => 42; export const First = build()", []],
    [
      'function build(){return S.String.pipe($I.annotate("Word",{description:"word"}))}; export const First=build()',
      ["R3", "R5"]
    ],
    [
      'const other={brand:()=>()=>S.Number}; export const Word=S.String.pipe($I.annotate("Word",{description:"word"}),other.brand())',
      ["R7"]
    ],
    ["const tracker={pick:()=>7}; export const Value=tracker.pick()", []],
    ['export const Word=S.Struct({identifier:S.String}).pipe($I.annotate("Word",{description:"word"}))', []],
    [
      'import * as M from "effect/rpc/RpcMiddleware"; const MW=M; class Gate extends MW.Service<Other>()("Gate") {}',
      ["R5", "R8"]
    ],
    [
      'import * as M from "effect/rpc/RpcMiddleware"; const {Service: Base}=M; class Gate extends Base<Other>()("Gate") {}',
      ["R5", "R8"]
    ],
    [
      'import * as M from "effect/rpc/RpcMiddleware"; const Base=M.Service; class Gate extends Base<Other>()("Gate") {}',
      ["R5", "R8"]
    ],
    ['import * as M from "effect/rpc/RpcMiddleware"; class Gate extends M.Service<(Gate)>()($I.id("Gate")) {}', []],
    ['class Word extends S.Class<Word>($I.id("Word"))({}, {description:"word",...extra}) {}', ["R6"]],
    ['class Word extends S.Class<Word>($I.id("Word"))({}, {...extra,description:"word"}) {}', []],
    ['class Word extends S.Class<Word>($I.id("Word"))({}, {description:"word",[key]:""}) {}', ["R6"]],
    ['class Word extends S.Class<Word>($I.id("Word"))({}, {description:"  "}) {}', ["R6"]]
  ]
  for (const [source, expected] of probes)
    it(source, () => {
      expect(rulesOf([fileIn("A.ts")(composer + source)])).toEqual(expected)
    })
})

/** A package of `count` small files, each with 14 classes whose names the law defers to the whole package. */
const manyFiles = (count: number): ReadonlyArray<SourceFile> =>
  A.makeBy(count, (index) =>
    fileIn(`File${index}.ts`)(
      composer +
        A.join(
          A.makeBy(
            14,
            (suffix) =>
              `class State${suffix} extends S.Class<State${suffix}>($I.id("Item${index}State${suffix}"))({}, {description:"state"}) {}`
          ),
          "\n"
        )
    )
  )

/** How long the law takes over `files`, which it must accept. */
const millisOver = (files: ReadonlyArray<SourceFile>): number => {
  const start = performance.now()
  expect(rulesOf(files)).toEqual([])
  return performance.now() - start
}

// Compared with a quarter of the package and not with a number of seconds: other tests share the runner, and slow both.
// Four times the files take about four times as long. A step that reads the package again for each file takes sixteen.
it("takes at most six times as long over a thousand small files as over a quarter of them", () => {
  const quarter = manyFiles(250)
  const before = millisOver(quarter)
  const whole = millisOver(manyFiles(1000))
  const after = millisOver(quarter)
  expect(whole / Math.max(before, after)).toBeLessThan(6)
  // Three reads of the law, on a runner that other tests crowd.
}, 60_000)

it("shows the exact literal to replace when the duplicated name uses single quotes", () => {
  const source = composer + "class Word extends S.Class<Word>($I.id('Word'))({}, {description:'word'}) {}"
  const hits = readPackage({
    package: pkg,
    files: [identityFile, fileIn("A.ts")(source), fileIn("B.ts")(source)]
  }).findings
  expect(A.map(hits, (hit) => [hit.file, hit.rule, hit.instead])).toEqual([
    [
      "packages/probe/src/B.ts",
      "R4",
      "class Word extends S.Class<Word>($I.id(⟪quoted name ending in Word⟫))({}, {description:'word'}) {}"
    ]
  ])
})

it("follows a namespace's local spreads and only the projected member", () => {
  const file = fileIn("A.ts")(
    "export namespace NS {const a={Unused:S.Number,Word:S.String}; const b={...a}; export const Word=b.Word}"
  )
  const read = readPackage({ package: pkg, files: [file, identityFile] })
  expect(A.map(read.findings, (finding) => finding.message)).toEqual([
    expect.stringContaining("schema-export Word is not named")
  ])
})

it("prints a working annotation line with the existing description", () => {
  const before = 'export const Word = S.String.annotate({description:"word"})'
  const files = [identityFile, fileIn("A.ts")(composer + before)]
  const read = readPackage({ package: pkg, files })
  const replacement = 'export const Word = S.String.pipe($I.annotate("Word", {description:"word"}))'
  expect(A.map(read.findings, (hit) => hit.instead)).toEqual([replacement])
  expect(rulesOf([fileIn("A.ts")(composer + replacement)])).toEqual([])
})

describe("a declaration found again under a wrapper, a spread or a like one", () => {
  const findingsOf = (body: string) =>
    readPackage({ package: pkg, files: [identityFile, fileIn("A.ts")(body)] }).findings

  it("reports a schema an exported object reaches by its name once, where it is wrapped", () => {
    const found = findingsOf(
      "const Hidden = (S.String.check(S.isMinLength(1)) as unknown)\nexport const schemas = { Hidden }"
    )
    expect(A.map(found, ({ rule, line }) => [rule, line])).toEqual([["R5", 4]])
  })

  it("reports a schema once when two exported objects spread the object that holds it", () => {
    const found = findingsOf(
      "const shared = { Word: S.String }\nexport const first = { ...shared }\nexport const second = { ...shared, Extra: S.Number }"
    )
    expect(A.map(found, ({ rule, line }) => [rule, line])).toEqual([
      ["R5", 4],
      ["R5", 6]
    ])
  })

  it("finds a schema past spreads that lead into each other", () => {
    const found = findingsOf("const a = { Word: S.String, ...b }\nconst b = { ...a }\nexport const Word = b.Word")
    expect(A.map(found, ({ rule, line }) => [rule, line])).toEqual([["R5", 4]])
  })

  it("refuses each of two anonymous service keys alike in text, and not the key of a class", () => {
    const found = findingsOf(
      `const one = { service: Context.Service<Gate>("Gate") }
const two = { service: Context.Service<Gate>("Gate") }
class Gate extends (Context.Service<Gate>()("Gate")) {}`
    )
    const anonymous = A.filter(found, ({ message }) => message === "a service key needs a named declaration")
    expect(A.map(anonymous, ({ line }) => line)).toEqual([4, 5])
  })

  it("gives each misplaced identifier the record it stands in, less the identifier", () => {
    const found = findingsOf(
      `${composer}const first = { identifier: $I.id("One"), description: "one" }
const second = { identifier: $I.id("Two"), description: "two" }`
    )
    const misplaced = A.filter(found, ({ message }) => message === "$I.id belongs in an identifier argument")
    expect(A.map(misplaced, ({ instead }) => instead)).toEqual([`{ description: "one" }`, `{ description: "two" }`])
  })

  it("moves the composer's annotation after the step that drops the name, and writes it once", () => {
    const found = findingsOf(
      `${composer}const other = { brand: () => () => S.Number }
export const Word = S.String.pipe($I.annotate("Word", { description: "word" }), other.brand())`
    )
    expect(A.map(found, ({ rule, instead }) => [rule, instead])).toEqual([
      ["R7", `S.String.pipe(other.brand()).pipe($I.annotate("Word", { description: "word" }))`]
    ])
  })
})

describe("service key ownership", () => {
  const domain = composer + 'import * as D from "@alchemy.run/domain"\n'
  const actor =
    'class CurrentActor extends D.RequestContext<CurrentActor>()($I.requestContext("Actor", "CurrentActor"), S.String) {}'
  it("uses both segments for uniqueness and reserves the method for request keys", () => {
    expect(rulesOf([fileIn("A.ts")(domain + actor)])).toEqual([])
    const curried = Str.replace('("Actor", "CurrentActor")', '("CurrentActor")("Actor")')(actor)
    expect(rulesOf([fileIn("A.ts")(domain + curried)])).toEqual([])
    expect(rulesOf([fileIn("A.ts")(domain + actor), fileIn("B.ts")(domain + actor)])).toContain("R4")
    expect(
      rulesOf([fileIn("A.ts")(domain + actor), fileIn("B.ts")(domain + Str.replace('"Actor"', '"Other"')(actor))])
    ).toEqual([])
    expect(rulesOf([fileIn("A.ts")(composer + 'const X = $I.requestContext("Actor", "X")')])).toContain("R7")
  })

  it("rejects extra arguments at either step of a request key", () => {
    for (const args of [
      '("Actor", "CurrentActor", "Extra")',
      '("CurrentActor", "Extra")("Actor")',
      '("CurrentActor")("Actor", "Extra")'
    ]) {
      const malformed = Str.replace('("Actor", "CurrentActor")', args)(actor)
      expect(rulesOf([fileIn("A.ts")(domain + malformed)])).toContain("R5")
    }
  })

  it("checks both pinned segments even when the key is otherwise well formed", () => {
    for (const name of ["@inventory/catalog-domain", "@inventory/usage-domain"]) {
      const files = [identityFile, fileIn("A.ts")(domain + Str.replace('"Actor"', '"Other"')(actor))]
      const read = readPackage({ package: { ...pkg, name }, files })
      expect(A.map(read.findings, (hit) => hit.rule)).toContain("R5")
    }
  })

  it("only permits the known adapters to pass through the original parameter", () => {
    for (const { file, source, parameter } of [
      {
        file: "packages/foundation/capability/config-file/src/ConfigFile.schema.ts",
        source: "const Service = () => (id: string) => Context.Service()(",
        parameter: "id"
      },
      {
        file: "packages/foundation/capability/mcp-kit/src/SanitizedSpan.ts",
        source: "const toolHandlerKey = (toolId: string) => Context.Service(",
        parameter: "toolId"
      }
    ]) {
      const adapter = head + source + parameter + ")"
      expect(rulesOf([{ file, source: adapter }])).not.toContain("R5")
      expect(rulesOf([{ file, source: head + source + '"literal")' }])).toContain("R5")
      expect(rulesOf([fileIn("Other.ts")(adapter)])).toContain("R5")
    }
  })

  it("checks the bound API in direct, curried, imported and aliased calls", () => {
    for (const source of [
      'const Gate = Context.Service<Gate>("Gate")',
      'const bag = { service: Context.Service<Gate>("Gate") }',
      'class Holder { static Gate = Context.Service<Gate>()("Gate") }',
      'const build = Context.Service<Gate>(); const Gate = build("Gate")',
      'const Gate = Context["Service"]<Gate>()("Gate")',
      'const Gate = Context.Service<Gate>()("Gate")',
      'const { Service: make } = Context; const Gate = make<Gate>()("Gate")',
      'import { Service as make } from "effect/Context"; class Gate extends make<Gate>()("Gate") {}',
      'const make = Context.Reference; const Gate = make("Gate", {})',
      'import * as M from "effect/http-api/HttpApiMiddleware"; class Gate extends M.Service<Gate>()("Gate", {}) {}',
      'import * as M from "effect/rpc/RpcMiddleware"; const Gate = M.Service<Gate>()("Gate", {})',
      'import { ConfigFile as C } from "@beep/config-file/ConfigFile"; class Gate extends C.Service<Gate>()("Gate") {}',
      'import { Journal as J } from "@beep/jsonl/Journal"; class Gate extends J.Service<Gate>()("Gate", {}) {}',
      'const Gate = D.RequestContext<Gate>()("@inventory/probe/User/Gate", S.String)',
      'class Gate extends D.RequestContext<Gate>()($I.requestContext("Actor", "Other"), S.String) {}'
    ])
      expect(rulesOf([fileIn("A.ts")(domain + source)]), source).toContain("R5")
    expect(rulesOf([fileIn("A.ts")(composer + 'const Gate = Context.Service<Gate>()($I.id("Gate"))')])).toEqual([])
    expect(rulesOf([fileIn("A.ts")('import * as Other from "other"; const Gate = Other.Service("Gate")')])).toEqual([])
  })
})
