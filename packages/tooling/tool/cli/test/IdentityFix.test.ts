/**
 * `identity:fix` on fixtures: for each rewrite the text before and the text after, a second run that changes nothing,
 * what it leaves alone with its reason, and the law's own reading of what it wrote.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Str from "effect/String"

import { relativePath } from "../src/commands/Laws/internal/identityChains.ts"
import { readIdentity } from "../src/commands/Laws/internal/identityCode.ts"
import { fixIdentity } from "../src/commands/Laws/internal/identityFix.ts"

const probe = { name: "@inventory/probe", root: "packages/probe" }

const fix: {
  (source: string): (file: string) => ReturnType<typeof fixIdentity>
  (file: string, source: string): ReturnType<typeof fixIdentity>
} = dual(2, (file: string, source: string) => fixIdentity({ file, source, package: probe }))

/** The law's findings on a file, read with the package's composer in place. */
const findings: {
  (source: string): (file: string) => ReturnType<typeof readIdentity>["findings"]
  (file: string, source: string): ReturnType<typeof readIdentity>["findings"]
} = dual(
  2,
  (file: string, source: string) => readIdentity({ file, source, package: probe, seen: HashMap.empty() }).findings
)

interface Fixture {
  readonly name: string
  readonly file: string
  readonly before: string
  readonly after: string
  /** The reasons of what it left alone, in order. */
  readonly left: ReadonlyArray<string>
}

const fixtures: ReadonlyArray<Fixture> = [
  {
    name: "a comparison built with the schema's order keeps its description and loses its check identifier",
    file: "packages/probe/src/Bounds.ts",
    before: `import * as S from "effect/Schema"
import { $ProbeId } from "./internal/identity.ts"
const $I = $ProbeId.create("Bounds")
const within = S.makeIsBetween({ order })
export const Count = S.Int.check(within(bounds, { identifier: $I.make("Range"), description: "Within bounds" })).pipe($I.annoteSchema("Count", { description: "Count" }))
`,
    after: `import * as S from "effect/Schema"
import { $I } from "./internal/identity.ts"
const within = S.makeIsBetween({ order })
export const Count = S.Int.check(within(bounds, { description: "Within bounds" })).pipe($I.annotate("Count", { description: "Count" }))
`,
    left: []
  },
  {
    name: "the old composer's calls become the three verbs, and its import the package's $I",
    file: "packages/probe/src/Shelf.ts",
    before: `/**
 * Shelves.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"
import * as S from "effect/Schema"

import { $ProbeId } from "./internal/identity.ts"

const $I = $ProbeId.create("Shelf")

/** A shelf code. */
export const ShelfCode = S.String.pipe(S.brand("ShelfCode"), $I.annoteSchema("ShelfCode", { description: "A shelf code" }))

/** A count. */
export class Count extends S.Class<Count>($I\`Count\`)(
  { counted: S.Int },
  // what a count says
  $I.annote("Count", { description: "A count of one shelf" })
) {}

/** Missing. */
export class ShelfMissing extends S.TaggedError<ShelfMissing>($I\`ShelfMissing\`)(
  "ShelfMissing",
  {},
  $I.annoteError<ShelfMissing>("ShelfMissing", {
    description: "No such shelf",
    httpApiStatus: 404
  })
) {}

/** The shelves. */
export class Shelves extends Context.Service<Shelves, {}>()("@inventory/probe/Shelves") {}

const isEven = S.makeFilter((n: number) => n % 2 === 0, $I.annote("Even", { description: "An even number" }))

/** Between. */
export const Year = S.Int.check(
  S.isBetween(
    { minimum: 0, maximum: 9999 },
    {
      identifier: $I.make("YearRange"),
      description: "A four-digit year"
    }
  )
).pipe($I.annoteSchema("Year", { description: "A year" }))
`,
    after: `/**
 * Shelves.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/** A shelf code. */
export const ShelfCode = S.String.pipe(S.brand("ShelfCode"), $I.annotate("ShelfCode", { description: "A shelf code" }))

/** A count. */
export class Count extends S.Class<Count>($I.id("Count"))(
  { counted: S.Int },
  // what a count says
  { description: "A count of one shelf" }
) {}

/** Missing. */
export class ShelfMissing extends S.TaggedError<ShelfMissing>($I.id("ShelfMissing"))(
  "ShelfMissing",
  {},
  {
    description: "No such shelf",
    httpApiStatus: 404
  }
) {}

/** The shelves. */
export class Shelves extends Context.Service<Shelves, {}>()($I.id("Shelves")) {}

const isEven = S.makeFilter((n: number) => n % 2 === 0, { description: "An even number" })

/** Between. */
export const Year = S.Int.check(
  S.isBetween(
    { minimum: 0, maximum: 9999 },
    {
      description: "A four-digit year"
    }
  )
).pipe($I.annotate("Year", { description: "A year" }))
`,
    left: []
  },
  {
    name: "a name written by hand moves into the composer, and the import is added in the relative layer",
    file: "packages/probe/src/Shelf/Shelves.port.ts",
    before: `/**
 * The shelves port.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Count } from "../values/Count.value.ts"
import { Row } from "./Row.ts"

/** The shelves. */
export class Shelves extends Context.Service<Shelves, {}>()("@inventory/probe/Shelves") {}

/** Verbose. */
export const Verbose = Context.Reference<boolean>("@inventory/probe/Verbose", { defaultValue: () => false })

/** Zone. */
export const Zone = LiteralKit(["front", "back"]).annotate({
  identifier: "Zone",
  description: "Where a shelf stands" // the two sides
})

/** Code. */
export const Code = S.String.pipe(S.annotate({ identifier: "@inventory/probe/Code", description: "A code" }))

/** A tagged error with a description and no identifier. */
export class Gone extends S.TaggedError<Gone>()("Gone", {}, { description: "It is gone" }) {}
`,
    after: `/**
 * The shelves port.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import { Count } from "../values/Count.value.ts"
import { Row } from "./Row.ts"

/** The shelves. */
export class Shelves extends Context.Service<Shelves, {}>()($I.id("Shelves")) {}

/** Verbose. */
export const Verbose = Context.Reference<boolean>($I.id("Verbose"), { defaultValue: () => false })

/** Zone. */
export const Zone = LiteralKit(["front", "back"]).pipe($I.annotate("Zone", {
  description: "Where a shelf stands" // the two sides
}))

/** Code. */
export const Code = S.String.pipe($I.annotate("Code", { description: "A code" }))

/** A tagged error with a description and no identifier. */
export class Gone extends S.TaggedError<Gone>($I.id("Gone"))("Gone", {}, { description: "It is gone" }) {}
`,
    left: []
  },
  {
    name: "what is not named and says what it is takes the name of its const or class",
    file: "packages/probe/src/Plain.ts",
    before: `/**
 * Plain.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

/** Plain. */
export class Plain extends S.Opaque<Plain>()(
  S.Struct({ a: S.String }).annotate({ description: "Something plain" })
) {}

/** Kind. */
export const Kind = S.Literals(["a", "b"]).annotate({ description: "A kind" })

/** Undescribed. */
export const Bare = S.String.pipe(S.brand("Bare"))

/** Described, then checked: the check would drop the identifier. */
export const Checked = S.Int.annotate({ description: "A count" }).check(S.isGreaterThan(0))
`,
    after: `/**
 * Plain.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/** Plain. */
export class Plain extends S.Opaque<Plain>()(
  S.Struct({ a: S.String }).pipe($I.annotate("Plain", { description: "Something plain" }))
) {}

/** Kind. */
export const Kind = S.Literals(["a", "b"]).pipe($I.annotate("Kind", { description: "A kind" }))

/** Undescribed. */
export const Bare = S.String.pipe(S.brand("Bare"))

/** Described, then checked: the check would drop the identifier. */
export const Checked = S.Int.annotate({ description: "A count" }).check(S.isGreaterThan(0))
`,
    left: [
      "Bare has no name and no description: a person writes the description",
      "Checked's description is on a step followed by check, which drops an identifier: a person moves it"
    ]
  },
  {
    name: "a block's bare record takes $I.named with the block's literal, a decision's with its class",
    file: "packages/probe/src/Shelf/Shelf.event.ts",
    before: `/**
 * Blocks.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/** Counted. */
export class Event extends Domain.Event(
  "Counted",
  { shelf: S.String },
  { description: "One more was counted" }
) {}

/** Deciding. */
export class Deciding extends Domain.Decision(Event, { reads: {} }, { description: "One act" }) {}

/** No record. */
export class Bare extends Domain.Event("Bare", {}) {}
`,
    after: `/**
 * Blocks.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/** Counted. */
export class Event extends Domain.Event(
  "Counted",
  { shelf: S.String },
  $I.named("Counted", { description: "One more was counted" })
) {}

/** Deciding. */
export class Deciding extends Domain.Decision(Event, { reads: {} }, $I.named("Deciding", { description: "One act" })) {}

/** No record. */
export class Bare extends Domain.Event("Bare", {}) {}
`,
    left: ["block Bare has no record: a person writes { description }"]
  },
  {
    name: "a name that differs from its class is kept as written, for the law's R2 and a person",
    file: "packages/probe/src/Answer.ts",
    before: `import * as S from "effect/Schema"

export const AllowanceKind = S.Literals(["taken", "used"]).annotate({
  identifier: "CatalogAllowanceKind",
  description: "Whether a call was taken"
})
`,
    after: `import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

export const AllowanceKind = S.Literals(["taken", "used"]).pipe($I.annotate("CatalogAllowanceKind", {
  description: "Whether a call was taken"
}))
`,
    left: []
  },
  {
    name: "an annotation after a pipe joins that pipe, as the language service asks",
    file: "packages/probe/src/Key.ts",
    before: `import * as S from "effect/Schema"

export const ImportKey = S.String.pipe(
  S.check(S.isMinLength(1)),
  S.brand("ImportKey"),
).annotate({ identifier: "ImportKey", description: "An import's key" })

export const RowKey = S.String.pipe(S.brand("RowKey")).annotate({ description: "A row's key" })

export const Event = S.Union([S.String, S.Number])
  .annotate({ description: "An event" })
  .pipe(S.toTaggedUnion("_tag"))
`,
    after: `import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

export const ImportKey = S.String.pipe(
  S.check(S.isMinLength(1)),
  S.brand("ImportKey"), $I.annotate("ImportKey", { description: "An import's key" }),
)

export const RowKey = S.String.pipe(S.brand("RowKey"), $I.annotate("RowKey", { description: "A row's key" }))

export const Event = S.Union([S.String, S.Number])
  .pipe($I.annotate("Event", { description: "An event" }), S.toTaggedUnion("_tag"))
`,
    left: []
  },
  {
    name: "a use of the old composer with no rewrite leaves the whole file as it was",
    file: "packages/probe/src/Stray.ts",
    before: `import { $ProbeId } from "./internal/identity.ts"

const $I = $ProbeId.create("Stray")

export const X = S.String.pipe($I.annoteSchema("X", { description: "x" }))
export const handed = makeThing($I)
`,
    after: `import { $ProbeId } from "./internal/identity.ts"

const $I = $ProbeId.create("Stray")

export const X = S.String.pipe($I.annoteSchema("X", { description: "x" }))
export const handed = makeThing($I)
`,
    left: ["the file is left as it was: a use of the old composer has no rewrite, and its import cannot go"]
  },
  {
    name: "a file with nothing to name is not touched",
    file: "packages/probe/src/None.ts",
    before: `/**
 * Nothing to name.
 *
 * @packageDocumentation
 */
export const two = 2
`,
    after: `/**
 * Nothing to name.
 *
 * @packageDocumentation
 */
export const two = 2
`,
    left: []
  },
  {
    name: "only the package literal changes in a canonical composer",
    file: "packages/probe/src/internal/identity.ts",
    before:
      'import * as Identity from "@beep/identity/Identity"\nexport const $I = Identity.make("@inventory/other")\n',
    after: 'import * as Identity from "@beep/identity/Identity"\nexport const $I = Identity.make("@inventory/probe")\n',
    left: []
  }
]

describe("identity:fix", () => {
  A.forEach(fixtures, (fixture) => {
    it(fixture.name, () => {
      const once = fix(fixture.file, fixture.before)
      expect(once.source).toBe(fixture.after)
      expect(A.map(once.left, (left) => left.reason)).toEqual(fixture.left)
      // Idempotent: a second run changes nothing and leaves the same places.
      const twice = fix(fixture.file, once.source)
      expect(twice.source).toBe(once.source)
    })
  })

  it("what it wrote passes the law where it left nothing", () => {
    const written = A.filter(
      fixtures,
      (fixture) => A.isReadonlyArrayEmpty(fixture.left) && fixture.file !== `${probe.root}/src/internal/identity.ts`
    )
    A.forEach(written, (fixture) => {
      const after = findings(fixture.file, fix(fixture.file, fixture.before).source)
      // The one name that differs is the law's R2, for a person; nothing else is left.
      expect(A.map(after, (finding) => finding.rule)).toEqual(Str.endsWith("Answer.ts")(fixture.file) ? ["R3"] : [])
    })
  })

  it("preserves a request context's persisted key", () => {
    const before =
      'import * as Domain from "@alchemy.run/domain"\nclass Actor extends Domain.RequestContext<Actor>()("@inventory/probe/User/Actor", User) {}'
    const file = "packages/probe/src/Actor.ts"
    const after = fix(file, before).source
    expect(after).toContain('$I.requestContext("User", "Actor")')
    expect(findings(file, after)).toEqual([])
    expect(fix(file, after).source).toBe(after)
  })

  it("leaves a legacy service tag whose group would be lost", () => {
    const before = [
      'import * as Context from "effect/Context"',
      'import { $ProbeId } from "./internal/identity.ts"',
      'const $I = $ProbeId.create("Shelf")',
      "class Shelves extends Context.Service<Shelves, {}>()($I`Shelves`) {}"
    ]
    const source = A.join(before, "\n")
    expect(fix("packages/probe/src/Shelf.ts", source).source).toBe(source)
  })

  it("never shortens a service key or changes its owner", () => {
    const before = `import * as Context from "effect/Context"
import * as Rpc from "effect/rpc/RpcMiddleware"
class Shelves extends Context.Service<Shelves, {}>()("@inventory/probe/Shelf/Shelves") {}
class Gate extends Rpc.Service<Gate>()("@inventory/other/Gate", {}) {}
const Verbose = Context.Reference("@inventory/probe/Settings/Verbose", {})`
    const result = fix("packages/probe/src/Services.ts", before)
    expect(result.source).toBe(before)
    expect(result.left).toHaveLength(3)
  })

  it("writes a relative path as IM-5 does", () => {
    expect(relativePath({ from: "packages/k/src/A.ts", to: "packages/k/src/internal/identity.ts" })).toBe(
      "./internal/identity.ts"
    )
    expect(relativePath({ from: "packages/k/src/a/b/C.ts", to: "packages/k/src/internal/identity.ts" })).toBe(
      "../../internal/identity.ts"
    )
    expect(relativePath({ from: "packages/k/src/internal/x.ts", to: "packages/k/src/internal/identity.ts" })).toBe(
      "./identity.ts"
    )
  })
})

describe("safe schema rewrites", () => {
  for (const source of [
    'const tracker={annotate:()=>42}; export const Word=tracker.annotate({description:"word"})',
    'import * as S from "effect/Schema"; export const Word=S.String.annotate({description:""})',
    'import * as S from "effect/Schema"; export const Word=S.String.annotate({description:"  "})'
  ])
    it(source, () => {
      expect(fix("packages/probe/src/Word.ts", source).source).toBe(source)
    })
})

it("leaves a schema-shaped method on an imported receiver for its author", () => {
  const source = 'import tracker from "./tracker.ts"\nexport const Word=tracker.annotate({description:"word"})'
  const file = "packages/probe/src/Word.ts"
  const result = fix(file, source)
  expect(result.source).toBe(source)
  expect(result.left).toHaveLength(1)
  expect(A.map(findings(file, source), (hit) => hit.rule)).toEqual(["R5"])
})

it("keeps both moved comments and the directive prologue", () => {
  const source =
    '"use client"\nconst Word=LiteralKit(["w"]) /* receiver */ .annotate({identifier: /* key */ "Word", description:"word"}).pipe(S.brand("Word"))\nexport {Word}'
  const result = fix("packages/probe/src/Word.ts", source)
  expect(result.source).toMatch(/^"use client"\s+import \{ \$I \}/)
  expect(result.source).toContain("/* receiver */")
  expect(result.source).toContain("/* key */")
})
