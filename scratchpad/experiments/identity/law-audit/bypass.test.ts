/**
 * The identity law, tried on purpose with sources that break the intent of a rule. Each case states what the law of
 * `../law/` does TODAY: the rules it reports, or none. A case whose list is empty is a gap on record; when the law is
 * changed to refuse it, its test fails and the list is updated with the rule that now holds it.
 *
 * Every source is a file of the made-up package `@inventory/probe`, read with its `src/internal/identity.ts` through
 * `readPackage`, as the census reads a package.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Order from "effect/Order"

import type { IdentityRule } from "../law/identityCode.ts"
import type { SourceFile } from "../law/identityPackage.ts"
import { readPackage } from "../law/identityPackage.ts"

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

/** One attempt: what it breaks, its files and what the law reports today. */
interface Attempt {
  readonly name: string
  readonly files: ReadonlyArray<SourceFile>
  readonly today: ReadonlyArray<IdentityRule>
}

const composer = `import { $I } from "./internal/identity.ts"\n`
const record = `{ a: S.String }, { description: "x" }`

describe("the law on purpose: the ten attempts the audit was asked for", () => {
  const attempts: ReadonlyArray<Attempt> = [
    {
      name: "1. an alias of $I (const $J = $I)",
      files: [fileIn("A.ts")(`${composer}const $J = $I\nexport class X extends S.Class<X>($J.id("X"))(${record}) {}`)],
      today: ["R1", "R3"]
    },
    {
      // The re-exporting file itself is not refused; the use is, but as "not named".
      name: "2. a re-exported composer (export { $I } from ./internal/identity.ts in B, imported from B)",
      files: [
        { file: "packages/probe/src/B.ts", source: `export { $I } from "./internal/identity.ts"\n` },
        fileIn("A.ts")(`import { $I } from "./B.ts"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`)
      ],
      today: ["R3"]
    },
    {
      // `const id = $I.id` itself passes; only the class it names is refused, as "not named".
      name: "3. const id = $I.id",
      files: [fileIn("A.ts")(`${composer}const id = $I.id\nexport class X extends S.Class<X>(id("X"))(${record}) {}`)],
      today: ["R3"]
    },
    {
      name: "4. a name built by a function",
      files: [
        fileIn("A.ts")(`${composer}const nameOf = (s: string) => s\nexport class X extends S.Class<X>($I.id(nameOf("X")))(${record}) {}`
        )
      ],
      today: ["R1"]
    },
    {
      name: "5. a second Identity.make in a test helper under src, imported by src",
      files: [
        {
          file: "packages/probe/src/testing/helper.ts",
          source: `import * as Identity from "@beep/identity/Identity"\nexport const $T = Identity.make("@inventory/probe")\n`
        },
        fileIn("A.ts")(`import { $T } from "./testing/helper.ts"\nexport class X extends S.Class<X>($T.id("X"))(${record}) {}`)
      ],
      today: ["R0", "R3"]
    },
    {
      // The helper under test/ is never read (src only); the use in src is still refused, as "not named".
      name: "5b. the same helper under test/, imported by src as $I",
      files: [fileIn("A.ts")(`import { $I } from "../test/helper.ts"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`)],
      today: ["R3"]
    },
    {
      name: "6. a literal key equal to what the composer would give",
      files: [
        fileIn("A.ts")(`export class X extends S.Class<X>("@inventory/probe/X")(${record}) {}\nexport class Svc extends Context.Service<Svc, {}>()("@inventory/probe/Svc") {}`
        )
      ],
      today: ["R3"]
    },
    {
      name: "7. a schema exported through an object",
      files: [fileIn("A.ts")(`const Hidden = S.String.check(S.isMinLength(1))\nexport const schemas = { Hidden }`)],
      today: []
    },
    {
      name: "8. a class expression assigned to a const, and S.Class with no class",
      files: [
        fileIn("A.ts")(`export const X = class extends S.Class<any>("whatever")({ a: S.String }) {}\nexport const Y = S.Class<any>("whatever2")({ a: S.String })`
        )
      ],
      today: ["R3", "R4"]
    },
    {
      name: "9. export default of a class",
      files: [fileIn("A.ts")(`export default class extends S.Class<any>("whatever")({ a: S.String }) {}`)],
      today: ["R3", "R4"]
    },
    {
      name: "9b. export default of a plain schema",
      files: [fileIn("A.ts")(`export default S.String.check(S.isMinLength(1))`)],
      today: []
    },
    {
      // The class in the namespace is refused; the const beside it is read as module-local and passes.
      name: "10. a namespace holding a class and a schema const",
      files: [
        fileIn("A.ts")(`export namespace NS {\n  export class X extends S.Class<X>("whatever")({ a: S.String }) {}\n  export const Y = S.String.check(S.isMinLength(1))\n}`
        )
      ],
      today: ["R3", "R4"]
    },
    {
      name: "10b. a namespace const alone",
      files: [fileIn("A.ts")(`export namespace NS {\n  export const Y = S.String.check(S.isMinLength(1))\n}`)],
      today: []
    }
  ]
  for (const attempt of attempts) {
    it(attempt.name, () => {
      expect(rulesOf(attempt.files)).toStrictEqual(attempt.today)
    })
  }
})

describe("exported schemas the law does not see as schemas (each form occurs in the repository's src today)", () => {
  const unseen: ReadonlyArray<Attempt> = [
    {
      // catalog/web Reading/values/BrowserFile.value.ts:20
      name: "S.instanceOf(File): a schema maker whose name starts small and is not on the law's list",
      files: [fileIn("A.ts")(`export const BrowserFile = S.instanceOf(File)`)],
      today: []
    },
    {
      // review Draft/values/GroupPatches.value.ts:13, GroupRows.value.ts:13
      name: "Patch.pipe(S.Array, S.fromJsonString): steps passed as values, not calls",
      files: [fileIn("A.ts")(`import { Patch } from "./Patch.ts"\nexport const Patches = Patch.pipe(S.Array, S.fromJsonString)`)],
      today: []
    },
    {
      // xlsx internal/numberFormat.ts:25
      name: "LiteralKit([...]).toTaggedUnion(tag)({...}) with no annotation: a call of a call",
      files: [fileIn("A.ts")(`export const Kind = LiteralKit(["a", "b"]).toTaggedUnion("kind")({ a: {}, b: {} })`)],
      today: []
    },
    {
      // catalog/web ImportReview.rules.ts:98, ui data-table-utils.ts:75
      name: "Kit.pick([...]) on a LiteralKit from another file",
      files: [fileIn("A.ts")(`import { Ops } from "./Ops.ts"\nexport const Some = Ops.pick(["a"])`)],
      today: []
    },
    {
      // review Draft/values/FixGroup.value.ts:64
      name: "Data.pipe(withStatics(...)): a step from outside effect/Schema",
      files: [
        fileIn("A.ts")(`import { withStatics } from "@beep/schema/withStatics"\nimport { Data } from "./Data.ts"\nexport const Group = Data.pipe(withStatics(() => ({ of: 1 })))`
        )
      ],
      today: []
    },
    {
      name: "an object of schemas, exported",
      files: [fileIn("A.ts")(`export const NS = { Y: S.String.check(S.isMinLength(1)), Z: S.Struct({ a: S.String }) }`)],
      today: []
    }
  ]
  for (const attempt of unseen) {
    it(attempt.name, () => {
      expect(rulesOf(attempt.files)).toStrictEqual(attempt.today)
    })
  }
})

describe("hand-written identifiers the law does not see", () => {
  it("a check whose identifier is a variable passes (a literal one is refused)", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(`const ID = "Even"\nconst isEven = S.makeFilter((n: number) => n % 2 === 0, { identifier: ID, description: "e" })`)
      ])
    ).toStrictEqual([])
    expect(
      rulesOf([
        fileIn("A.ts")(`const isEven = S.makeFilter((n: number) => n % 2 === 0, { identifier: "Even", description: "e" })`)
      ])
    ).toStrictEqual(["R3"])
  })
  it("a local schema whose identifier is a variable passes (a literal one is refused)", () => {
    expect(
      rulesOf([fileIn("A.ts")(`const ID = "@inventory/probe/K"\nconst K = S.String.annotate({ identifier: ID, description: "k" })`)])
    ).toStrictEqual([])
    expect(rulesOf([fileIn("A.ts")(`const K = S.String.annotate({ identifier: "K", description: "k" })`)])).toStrictEqual(["R3"])
  })
})

describe("a false finding on code already on the composer", () => {
  it("a file of src/internal/ that imports ./identity.ts is read as if it had no composer", () => {
    const internal: SourceFile = {
      file: "packages/probe/src/internal/x.ts",
      source: `${head}import { $I } from "./identity.ts"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}\n`
    }
    expect(rulesOf([internal])).toStrictEqual(["R3"])
    // The same class one folder up, importing ./internal/identity.ts, is clean.
    expect(
      rulesOf([fileIn("X.ts")(`${composer}export class X extends S.Class<X>($I.id("X"))(${record}) {}`)])
    ).toStrictEqual([])
  })
})

describe("what the law does hold (control cases)", () => {
  it("a Context.Service named through $I.id with another name is R2", () => {
    expect(rulesOf([fileIn("A.ts")(`${composer}export class Svc extends Context.Service<Svc, {}>()($I.id("Other")) {}`)])).toStrictEqual([
      "R2"
    ])
  })
  it("a tagged error whose tag differs from its class is R2", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(`${composer}export class Gone extends S.TaggedError<Gone>($I.id("Gone"))("Missing", {}, { description: "g" }) {}`)
      ])
    ).toStrictEqual(["R2"])
  })
  it("Identity.make outside src/internal/identity.ts is R0", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(`import * as Identity from "@beep/identity/Identity"\nconst $I = Identity.make("@inventory/probe")\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`
        )
      ])
    ).toStrictEqual(["R0", "R3"])
  })
  it("another package's internal/identity is R0", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(`import { $I } from "@inventory/kernel/internal/identity"\nexport class X extends S.Class<X>($I.id("X"))(${record}) {}`)
      ])
    ).toStrictEqual(["R0"])
  })
  it("a check after the composer's annotation, and .annotate($I.named(...)) on a schema, are R4b", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(`${composer}export const N = S.String.pipe($I.annotate("N", { description: "n" }), S.check(S.isMinLength(1)))`)
      ])
    ).toStrictEqual(["R4b"])
    expect(rulesOf([fileIn("A.ts")(`${composer}export const N = S.String.annotate($I.named("N", { description: "n" }))`)])).toStrictEqual([
      "R4b"
    ])
  })
  it("one name through $I.id and $I.named in a package is R5", () => {
    expect(
      rulesOf([
        fileIn("A.ts")(
          `${composer}export class X extends S.Class<X>($I.id("X"))(${record}) {}\nexport const isX = S.makeFilter((s: string) => s.length > 0, $I.named("X", { description: "y" }))`
        )
      ])
    ).toStrictEqual(["R5"])
  })
  it("a class record with a computed description is R4", () => {
    expect(
      rulesOf([fileIn("A.ts")(`${composer}const d = "x"\nexport class X extends S.Class<X>($I.id("X"))({ a: S.String }, { description: d }) {}`)])
    ).toStrictEqual(["R4"])
  })
})
