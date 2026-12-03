/**
 * The identity law's fixtures: for every rule, sources it accepts and sources it refuses, the refused ones with the
 * rule and the sentence. Each source is a file `packages/probe/src/A.ts` of the package `@inventory/probe`, read
 * through `readIdentity` (one file) or `readPackage` (several, for R0's file and R5).
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { IdentityFinding, IdentityRule } from "./identityCode.ts"
import { checkName, readIdentity, readIdentityFile } from "./identityCode.ts"
import { readPackage } from "./identityPackage.ts"

const pkg = { name: "@inventory/probe", root: "packages/probe" }

const preludeLines = [
  `import * as Domain from "@alchemy.run/domain"`,
  `import * as Context from "effect/Context"`,
  `import { pipe } from "effect/Function"`,
  `import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"`,
  `import * as S from "effect/Schema"`,
  `import { LiteralKit } from "@beep/schema/LiteralKit"`,
  `import { $I } from "./internal/identity.ts"`,
  ``
]
const prelude = A.join(preludeLines, "\n")

/** Where the fixture's own lines start: the prelude's lines come first. */
const at = (line: number): number => line + 7

const read = (body: string): ReadonlyArray<IdentityFinding> =>
  readIdentity({ file: "packages/probe/src/A.ts", source: `${prelude}${body}`, package: pkg, seen: HashMap.empty() })
    .findings

const ofRule: {
  (rule: IdentityRule): <F extends IdentityFinding>(findings: ReadonlyArray<F>) => Array<F>
  <F extends IdentityFinding>(findings: ReadonlyArray<F>, rule: IdentityRule): Array<F>
} = dual(
  2,
  <F extends IdentityFinding>(findings: ReadonlyArray<F>, rule: IdentityRule): Array<F> =>
    A.filter(findings, (finding) => finding.rule === rule)
)

/** What a refused fixture may say besides its sentence: its line to write, its line, whether the fix writes it. */
interface Extra {
  readonly instead?: string
  readonly line?: number
  readonly mechanical?: boolean
}

/** What a refused fixture is held to: one finding of the rule, its sentence and, where given, its line to write. */
const refused: {
  (rule: IdentityRule, message: string, extra?: Extra): (body: string) => void
  (body: string, rule: IdentityRule, message: string, extra?: Extra): void
} = dual(
  // Data first when the second value is a rule: the body comes before it.
  (args) => P.isString(args[1]) && Str.startsWith("R")(args[1]) && args[1].length <= 3,
  (body: string, rule: IdentityRule, message: string, extra: Extra = {}): void => {
    const found = ofRule(read(body), rule)
    expect(A.map(found, (finding) => finding.message)).toEqual([message])
    const [first] = found
    if (extra.instead !== undefined) expect(first?.instead).toBe(extra.instead)
    if (extra.line !== undefined) expect(first?.line).toBe(at(extra.line))
    if (extra.mechanical !== undefined) expect(first?.mechanical).toBe(extra.mechanical)
  }
)

const accepted = (body: string) => expect(read(body)).toEqual([])

describe("identity law R0: one composer, made in src/internal/identity.ts", () => {
  it("accepts the one statement with the package.json name", () => {
    expect(
      readIdentityFile({
        source: `import * as Identity from "@beep/identity"\n\nexport const $I = Identity.make("@inventory/probe")\n`,
        packageName: "@inventory/probe"
      })
    ).toEqual([])
    expect(
      readIdentityFile({
        source: `/** The composer. */\nimport { make } from "@beep/identity/Identity"\nexport const $I = make("@inventory/probe")\n`,
        packageName: "@inventory/probe"
      })
    ).toEqual([])
  })

  it("accepts its own composer from any depth of src, and a package that declares nothing without the file", () => {
    accepted(`export const X = 1\n`)
    expect(
      readIdentity({
        file: "packages/probe/src/Deep/B.ts",
        source: `import * as S from "effect/Schema"\nimport { $I } from "../internal/identity.ts"\nexport const W = S.String.pipe($I.annotate("W", { description: "d" }))\n`,
        package: pkg,
        seen: HashMap.empty()
      }).findings
    ).toEqual([])
    expect(readPackage({ package: pkg, files: [{ file: "packages/probe/src/A.ts", source: "export const n = 1\n" }] }).findings).toEqual([])
  })

  it("refuses a composer of another name, a second statement and the old chain", () => {
    expect(
      A.map(
        readIdentityFile({
          source: `import * as Identity from "@beep/identity"\nexport const $I = Identity.make("@inventory/other")\n`,
          packageName: "@inventory/probe"
        }),
        (finding) => [finding.message, finding.instead, finding.mechanical]
      )
    ).toEqual([
      [
        `the composer names "@inventory/other", and package.json names "@inventory/probe"`,
        `export const $I = Identity.make("@inventory/probe")`,
        true
      ]
    ])
    expect(
      A.map(
        readIdentityFile({
          source: `import * as Identity from "@beep/identity"\nexport const $I = Identity.make("@inventory/probe")\nexport const $J = $I\n`,
          packageName: "@inventory/probe"
        }),
        (finding) => [finding.message, finding.line, finding.text]
      )
    ).toEqual([
      [
        `src/internal/identity.ts is one statement: export const $I = Identity.make("<package.json name>"); it has 2`,
        3,
        "export const $J = $I"
      ]
    ])
    expect(
      A.map(
        readIdentityFile({
          source: `import * as Id from "@beep/identity/Id"\nexport const $ProbeId = Id.make("inventory").$InventoryId.compose("probe").$ProbeId\n`,
          packageName: "@inventory/probe"
        }),
        (finding) => finding.message
      )
    ).toEqual([`src/internal/identity.ts is one statement: export const $I = Identity.make("<package.json name>")`])
  })

  it("refuses Identity.make outside the file, another package's composer, and a package with no file", () => {
    refused(
      `import * as Identity from "@beep/identity"\nexport const $J = Identity.make("@inventory/probe")\n`,
      "R0",
      "only src/internal/identity.ts calls Identity.make: import $I from it"
    )
    refused(
      `import { $I as $K } from "@inventory/kernel/internal/identity"\n`,
      "R0",
      "@inventory/kernel/internal/identity is not this package's internal/identity.ts: a package names only its own declarations"
    )
    refused(
      `import { $I as $K } from "../../kernel/src/internal/identity.ts"\n`,
      "R0",
      "../../kernel/src/internal/identity.ts is not this package's internal/identity.ts: a package names only its own declarations"
    )
    const missing = readPackage({
      package: pkg,
      files: [{ file: "packages/probe/src/A.ts", source: `${prelude}export class X extends S.Class<X>("X")({}, { description: "d" }) {}\n` }]
    })
    expect(A.map(ofRule(missing.findings, "R0"), (finding) => [finding.file, finding.message])).toEqual([
      [
        "packages/probe/src/internal/identity.ts",
        "packages/probe declares what takes a name and has no src/internal/identity.ts"
      ]
    ])
  })
})

describe("identity law R1: a name is a string literal in its place", () => {
  it("accepts the three verbs, the data-first annotate, a factory and the package name", () => {
    accepted(`export class X extends S.Class<X>($I.id("X"))({}, { description: "d" }) {}\n`)
    accepted(`export const Word = $I.annotate(S.String, "Word", { description: "d" })\n`)
    accepted(`declare const makeLimit: (i: unknown, n: string, m: number) => S.Int\nexport const Limit = makeLimit($I, "Limit", 3)\n`)
    accepted(`export const owner = $I.packageName\n`)
    accepted(`export const isEven = S.makeFilter((n: number) => n % 2 === 0, $I.named("Even", { description: "d" }))\n`)
  })

  const literal = "a name is a string literal in its place, never a value or a template with a hole"
  const used =
    "the composer is used as $I.id, $I.annotate, $I.named or a factory's first argument, never aliased, destructured, indexed or piped"

  it("refuses a value, a template with a hole and a concatenation", () => {
    refused(`declare const n: "X"\nexport class X extends S.Class<X>($I.id(n))({}, { description: "d" }) {}\n`, "R1", literal, {
      line: 2
    })
    refused(`declare const n: string\nexport const W = S.String.pipe($I.annotate(\`W\${n}\`, { description: "d" }))\n`, "R1", literal)
    refused(`export const W = S.String.pipe($I.annotate("W" + "", { description: "d" }))\n`, "R1", literal)
  })

  it("refuses an alias, a destructured verb, an index, a pipe of the composer and an import under another name", () => {
    refused(`const Names = $I\nexport const n = Names\n`, "R1", used)
    refused(`const { id } = $I\nexport const n = id\n`, "R1", used)
    refused(`export class X extends S.Class<X>($I["id"]("X"))({}, { description: "d" }) {}\n`, "R1", used)
    refused(
      `declare const makeLimit: (n: string) => (i: unknown) => S.Int\nexport const Limit = pipe($I, makeLimit("Limit"))\n`,
      "R1",
      used
    )
    expect(
      A.map(ofRule(read(`import { $I as $Names } from "./internal/identity.ts"\n`), "R1"), (finding) => [
        finding.message,
        finding.mechanical
      ])
    ).toEqual([["the composer is imported as { $I }, under its one name", true]])
  })

  it("refuses the name out of its place: $I.named(record)(name), and a factory whose second argument is not the name", () => {
    refused(
      `export const isEven = S.makeFilter((n: number) => n % 2 === 0, $I.named({ description: "d" })("Even"))\n`,
      "R1",
      `the name goes first in the call: $I.named("X", { description })`,
      { instead: `$I.named("Even", { description: "d" })`, mechanical: true }
    )
    refused(
      `declare const makeLimit: (i: unknown, m: number) => S.Int\nexport const Limit = makeLimit($I, 3)\n`,
      "R1",
      `a factory takes the composer first and the name second, as a string literal: factory($I, "X", ...)`
    )
  })
})

describe("identity law R2: the name is the name of what it names", () => {
  it("accepts a class, a check const with is, a tagged error, a factory, and a late export", () => {
    accepted(`export class Count extends S.Class<Count>($I.id("Count"))({}, { description: "d" }) {}\n`)
    accepted(`export const isEven = S.makeFilter((n: number) => n % 2 === 0, $I.named("Even", { description: "d" }))\n`)
    accepted(`export const notNegative = S.makeFilter((n: number) => n >= 0, $I.named("NotNegative", { description: "d" }))\n`)
    accepted(
      `export class Gone extends S.TaggedError<Gone>($I.id("Gone"))("Gone", {}, { description: "d" }) {}\n`
    )
    accepted(`const Code = S.String.pipe($I.annotate("Code", { description: "d" }))\nexport { Code }\n`)
  })

  it("accepts a block whose class is named for its kind: the block's own literal is its name", () => {
    accepted(`export class Event extends Domain.Event("Opened", {}, $I.named("Opened", { description: "d" })) {}\n`)
    accepted(`export const Opened = Domain.Event("Opened", {}, $I.named("Opened", { description: "d" }))\n`)
  })

  it("refuses a class, a const whose name deliberately differs, and a check named with its is", () => {
    refused(
      `export class Count extends S.Class<Count>($I.id("Tally"))({}, { description: "d" }) {}\n`,
      "R2",
      `the name "Tally" is not the name of what it names, Count`,
      { instead: `export class Count extends S.Class<Count>($I.id("Count"))({}, { description: "d" }) {}`, mechanical: false }
    )
    refused(
      `export const ShelfCode = S.String.pipe(\n  S.brand("ShelfCode"),\n  $I.annotate("Code", { description: "d" })\n)\n`,
      "R2",
      `the name "Code" is not the name of what it names, ShelfCode`,
      { line: 3, instead: `$I.annotate("ShelfCode", { description: "d" })` }
    )
    refused(
      `export const isEven = S.makeFilter((n: number) => n % 2 === 0, $I.named("IsEven", { description: "d" }))\n`,
      "R2",
      `the name "IsEven" is not the name of what it names, Even`
    )
  })

  it("refuses a tag that differs, a block's record that differs from its literal, and a factory's name", () => {
    refused(
      `export class Gone extends S.TaggedError<Gone>($I.id("Gone"))("Missing", {}, { description: "d" }) {}\n`,
      "R2",
      `the tag "Missing" is not the name of the class, Gone`
    )
    refused(
      `export class Event extends Domain.Event("Opened", {}, $I.named("Event", { description: "d" })) {}\n`,
      "R2",
      `the name "Event" is not the name of what it names, Opened`
    )
    refused(
      `declare const makeLimit: (i: unknown, n: string, m: number) => S.Int\nexport const ShelfLimit = makeLimit($I, "Limit", 12)\n`,
      "R2",
      `the name "Limit" is not the name of what it names, ShelfLimit`
    )
  })

  it("reads a check const's name: is dropped, the first letter capitalised", () => {
    expect([checkName("isEven"), checkName("notNegative"), checkName("island"), checkName("is")]).toEqual([
      "Even",
      "NotNegative",
      "Island",
      "Is"
    ])
  })
})

describe("identity law R3: every class, export, key and block is named by the composer", () => {
  it("accepts each covered form named by the composer, an unnamed local const and a re-export", () => {
    accepted(
      A.join(
        [
        `export class Shelf extends S.Opaque<Shelf>()(`,
        `  S.Struct({ code: S.String }).pipe(`,
        `    S.annotate({ examples: [{ code: "A" }] }),`,
        `    $I.annotate("Shelf", { description: "d" })`,
        `  )`,
        `) {}`,
        `interface ClockShape { readonly now: number }`,
        `export class Clock extends Context.Service<Clock, ClockShape>()($I.id("Clock")) {}`,
        `export const Verbose = Context.Reference<boolean>($I.id("Verbose"), { defaultValue: () => false })`,
        `export class Gate extends HttpApiMiddleware.Service<Gate>()($I.id("Gate")) {}`,
        `const helper = S.String.check(S.isMinLength(1))`,
        `export const Zone = LiteralKit(["front", "back"]).pipe($I.annotate("Zone", { description: "d" }))`,
        `export { Other } from "./Other.ts"`,
        `export const Used = helper`,
        ``
        ],
        "\n"
      )
    )
    accepted(`export class Opened extends Domain.Event("Opened", {}, $I.named("Opened", { description: "d" })) {}\n`)
  })

  it("refuses a literal identifier and a literal key, each with the line to write", () => {
    refused(
      `export class Count extends S.Class<Count>("Count")({}, { description: "d" }) {}\n`,
      "R3",
      "class Count has a name written by hand: it takes its name from the composer",
      { instead: `export class Count extends S.Class<Count>($I.id("Count"))({}, { description: "d" }) {}`, mechanical: true }
    )
    refused(
      `interface ClockShape { readonly now: number }\nexport class Clock extends Context.Service<Clock, ClockShape>()("@inventory/probe/Time/Clock") {}\n`,
      "R3",
      "service Clock has a name written by hand: it takes its name from the composer",
      { instead: `export class Clock extends Context.Service<Clock, ClockShape>()($I.id("Clock")) {}`, mechanical: true }
    )
    refused(
      `export const Code = S.String.annotate({ identifier: "Code", description: "d" })\n`,
      "R3",
      "schema-export Code has a name written by hand: it takes its name from the composer",
      { instead: `export const Code = S.String.annotate($I.annotate("Code", { description: "d" }))`, mechanical: true }
    )
  })

  it("refuses the composer this package replaces: the template tag, annoteSchema and annoteError", () => {
    // An old file: its package's composer under its old name, and a composer of the file's own derived from it.
    const old = (body: string) =>
      readIdentity({
        file: "packages/probe/src/A.ts",
        source: `${Str.replace("import { $I } from", "import { $ProbeId } from")(prelude)}const $I = $ProbeId.create("A")\n${body}`,
        package: pkg,
        seen: HashMap.empty()
      }).findings
    const replaced = "takes its name from the composer this package replaces: it takes its name from the composer"
    expect(
      A.map(ofRule(old(`interface S0 { readonly n: number }\nexport class Clock extends Context.Service<Clock, S0>()($I\`Clock\`) {}\n`), "R3"), (f) => [f.message, f.instead])
    ).toEqual([[`service Clock ${replaced}`, `export class Clock extends Context.Service<Clock, S0>()($I.id("Clock")) {}`]])
    expect(
      A.map(ofRule(old(`export const Zone = LiteralKit(["a"]).pipe($I.annoteSchema("Zone", { description: "d" }))\n`), "R3"), (f) => [f.message, f.instead])
    ).toEqual([[`schema-export Zone ${replaced}`, `export const Zone = LiteralKit(["a"]).pipe($I.annotate("Zone", { description: "d" }))`]])
    expect(
      A.map(
        ofRule(old(`export class Gone extends S.TaggedError<Gone>()("Gone", {}, $I.annoteError("Gone", { description: "d" })) {}\n`), "R3"),
        (f) => f.message
      )
    ).toEqual([`error Gone ${replaced}`])
  })

  it("refuses an unnamed class, an unnamed export at the end of the file, a block with a plain record", () => {
    refused(
      `export class Count extends S.Class<Count>(undefined as never)({}, { description: "d" }) {}\n`,
      "R3",
      "class Count is not named: it takes its name from the composer",
      { mechanical: true }
    )
    refused(
      `const Code = S.String.annotate({ description: "d" })\nexport { Code }\n`,
      "R3",
      "schema-export Code is not named: it takes its name from the composer",
      { instead: `$I.annotate("Code", { description: "…" })`, mechanical: true }
    )
    refused(
      `export class Event extends Domain.Event("Opened", {}, { description: "d" }) {}\n`,
      "R3",
      "block Opened is not named: it takes its name from the composer",
      { instead: `$I.named("Opened", { description: "…" })`, mechanical: true }
    )
  })

  it("refuses for a person to settle: no description, a class with no name, a class in a function", () => {
    refused(
      `export const Code = S.String\n`,
      "R3",
      "schema-export Code is not named: it takes its name from the composer; it has no description to give with its name",
      { mechanical: false }
    )
    refused(
      `export const Rows = S.Array(class extends S.Class<unknown>("Row")({}, { description: "d" }) {}).pipe(\n  $I.annotate("Rows", { description: "d" })\n)\n`,
      "R3",
      "class (no name) has a name written by hand: it takes its name from the composer; it has no name of its own to take one from",
      { mechanical: false }
    )
    refused(
      `export const make = () => {\n  class Inner extends S.Class<Inner>("Inner")({}, { description: "d" }) {}\n  return Inner\n}\n`,
      "R3",
      "class Inner has a name written by hand: it takes its name from the composer; it is built inside a function, so every call makes one more of the same name",
      { line: 2, mechanical: false }
    )
  })

  it("refuses a hand-written identifier anywhere, a local const and a check included", () => {
    refused(
      `const Local = S.String.annotate({ identifier: "Local", description: "d" })\nexport const n = Local\n`,
      "R3",
      `a hand-written identifier, "Local": a name comes from the composer`
    )
    refused(
      `export const isEven = S.makeFilter((n: number) => n % 2 === 0, { identifier: "Even", description: "d" })\n`,
      "R3",
      `a hand-written identifier, "Even": a name comes from the composer`,
      { instead: `$I.named("Even", { description: "d" })` }
    )
  })
})

describe("identity law R4: a class's record is plain and says what it is", () => {
  it("accepts a class, a tagged error and an extended class with a literal description", () => {
    accepted(`export class C extends S.Class<C>($I.id("C"))({}, { description: "A thing" }) {}\n`)
    accepted(`export class E extends S.TaggedError<E>($I.id("E"))("E", {}, { description: "A failure" }) {}\n`)
    accepted(
      `export class C extends S.Class<C>($I.id("C"))({}, { description: "A" }) {}\nexport class D extends C.extend<D>($I.id("D"))({}, { description: "B" }) {}\n`
    )
  })

  it("refuses no record, a record without a description and a description that is not a literal", () => {
    refused(`export class C extends S.Class<C>($I.id("C"))({}) {}\n`, "R4", "class C has no description", { mechanical: false })
    refused(`export class E extends S.TaggedError<E>($I.id("E"))("E", {}, { title: "E" }) {}\n`, "R4", "error E has no description")
    refused(
      `declare const text: string\nexport class C extends S.Class<C>($I.id("C"))({}, { description: text }) {}\n`,
      "R4",
      "class C's description is not a string literal"
    )
  })

  it("refuses the composer's record on a class: the name is in $I.id", () => {
    refused(
      `export class C extends S.Class<C>($I.id("C"))({}, $I.named("C", { description: "A thing" })) {}\n`,
      "R4",
      "a class's record is plain, { description }: its name is in $I.id",
      { instead: `export class C extends S.Class<C>($I.id("C"))({}, { description: "A thing" }) {}`, mechanical: true }
    )
  })
})

describe("identity law R4b: the composer's annotation is the last step", () => {
  it("accepts the annotation last, or followed only by what keeps the identifier", () => {
    accepted(`export const W = S.String.pipe(S.brand("W"), $I.annotate("W", { description: "d" }))\n`)
    accepted(`export const W = S.String.pipe($I.annotate("W", { description: "d" }), S.annotate({ examples: ["a"] }))\n`)
    accepted(
      `export const U = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(\n  $I.annotate("U", { description: "d" }),\n  S.toTaggedUnion("_tag")\n)\n`
    )
    accepted(`export const W = pipe(S.String, $I.annotate("W", { description: "d" }), S.brand("W"))\n`)
  })

  it("refuses a .check() after the annotation, a check in the pipe and a wrapper", () => {
    refused(
      `export const W = S.String.pipe($I.annotate("W", { description: "d" })).check(S.isMinLength(1))\n`,
      "R4b",
      "check after the composer's annotation drops the identifier: the annotation is the last step"
    )
    refused(
      `export const W = S.String.pipe($I.annotate("W", { description: "d" }), S.check(S.isMinLength(1)))\n`,
      "R4b",
      "check after the composer's annotation drops the identifier: the annotation is the last step"
    )
    refused(
      `export const W = pipe(S.String, $I.annotate("W", { description: "d" }), S.optional)\n`,
      "R4b",
      "MemberExpression after the composer's annotation drops the identifier: the annotation is the last step"
    )
  })

  it("refuses .annotate($I.named(...)), which drops a schema's statics", () => {
    refused(
      `export const Zone = LiteralKit(["a", "b"]).annotate($I.named("Zone", { description: "d" }))\n`,
      "R4b",
      ".annotate($I.named(...)) drops a schema's statics: write .pipe($I.annotate(...))",
      { instead: `.pipe($I.annotate("Zone", { description: "d" }))`, mechanical: true }
    )
  })
})

describe("identity law R5: a name is given once in a package", () => {
  const classOf = (name: string) =>
    `${prelude}export class ${name} extends S.Class<${name}>($I.id("${name}"))({}, { description: "d" }) {}\n`

  it("accepts different names, and the same name in another package", () => {
    const one = readPackage({
      package: pkg,
      files: [
        { file: "packages/probe/src/A.ts", source: classOf("Count") },
        { file: "packages/probe/src/B.ts", source: classOf("Shelf") }
      ]
    })
    expect(ofRule(one.findings, "R5")).toEqual([])
    const other = readPackage({
      package: { name: "@inventory/other", root: "packages/other" },
      files: [{ file: "packages/other/src/A.ts", source: classOf("Count") }]
    })
    expect(ofRule(other.findings, "R5")).toEqual([])
    expect(
      ofRule(readIdentity({ file: "packages/probe/src/A.ts", source: classOf("Count"), package: pkg, seen: HashMap.make(["Shelf", "B.ts:1"]) }).findings, "R5")
    ).toEqual([])
  })

  it("refuses a name given in two files, twice in one file, and one the package's earlier files gave", () => {
    const two = readPackage({
      package: pkg,
      files: [
        { file: "packages/probe/src/B.ts", source: classOf("Count") },
        { file: "packages/probe/src/A.ts", source: classOf("Count") }
      ]
    })
    expect(A.map(ofRule(two.findings, "R5"), (finding) => [finding.file, finding.message])).toEqual([
      [
        "packages/probe/src/B.ts",
        `the name "Count" is given already, at packages/probe/src/A.ts:${at(1)}: a name is given once in a package`
      ]
    ])
    refused(
      `export const isEven = S.makeFilter((n: number) => n % 2 === 0, $I.named("Even", { description: "d" }))\nexport const Even = S.Int.pipe($I.annotate("Even", { description: "d" }))\n`,
      "R5",
      `the name "Even" is given already, at packages/probe/src/A.ts:${at(1)}: a name is given once in a package`
    )
    expect(
      A.map(
        ofRule(
          readIdentity({ file: "packages/probe/src/A.ts", source: classOf("Count"), package: pkg, seen: HashMap.make(["Count", "packages/probe/src/Z.ts:4"]) }).findings,
          "R5"
        ),
        (finding) => finding.message
      )
    ).toEqual([`the name "Count" is given already, at packages/probe/src/Z.ts:4: a name is given once in a package`])
  })
})
