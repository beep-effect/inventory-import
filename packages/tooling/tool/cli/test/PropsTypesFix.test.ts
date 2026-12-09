/**
 * The safe fix of `props-types`: each refused component it gives its own `<Component>Props`, to its exact text, at its
 * fixed point and with the law silent after; each shape it leaves, unchanged and still refused; a name the file
 * already carries; a comment or doc block on the declaration; CRLF, text outside ASCII, `"use client"` and a leading
 * `|`; several components in one file; a `.tsx` with JSX around the place; a malformed manifest and a file that asks
 * for no UI roots; a file the law does not read; and the fix run through `SafeFixes` with the laws the registry lists.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { RepoError } from "../src/Cli.errors.ts"
import type { FixOutcome, RewriteDraft } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject } from "../src/commands/Fix/Fix.schema.ts"
import { safeFixSpecs } from "../src/commands/Fix/SafeFixes.data.ts"
import { fixedPoint, fixesFile } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { propsTypesSpec } from "../src/commands/Laws/PropsTypes.check.ts"
import { scopedToUi } from "../src/commands/Laws/internal/listed.ts"
import { propsTypesRewrites } from "../src/commands/Laws/internal/propsTypesFix.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPointAt, withFixes } from "./support/fixes.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json } from "./support/tree.ts"

/** The component file every case is read as: a `.tsx` in a slice's web package. */
const webFile = "packages/stock/web/src/Panel.component.tsx"

/** The law scoped as the runner scopes it, with the web package's source and the kit's as the UI. */
const scoped = scopedToUi(["packages/stock/web/src/", "packages/foundation/ui-system/ui/src/"])(propsTypesSpec)

/** `source` read as `file` and fixed to its fixed point by the props-types fix alone. */
const fixedAs = (at: { readonly file: string; readonly source: string }): FixOutcome =>
  fixedPoint(FixSubject.make({ file: at.file, source: at.source, hashedKit: [] }), [scoped])

/** `source` read as `webFile` and fixed to its fixed point by the props-types fix alone. */
const fixedText = (source: string): string => fixedAs({ file: webFile, source }).text

/** The offsets of `source`, read as `webFile`, that the law refuses; none for a text that does not parse. */
const refused = (source: string): ReadonlyArray<number> => {
  const parsed = parsedAs({ file: webFile, source })
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) => scoped.offsets(program, { file: webFile, source, comments: parsed.comments })
  })
}

/** The fix's drafts for `source`, read as `webFile`. */
const draftsOf = (source: string): ReadonlyArray<RewriteDraft> => {
  const parsed = parsedAs({ file: webFile, source })
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) => propsTypesRewrites({ program, read: { file: webFile, source, comments: parsed.comments } })
  })
}

describe("the props-types fix", () => {
  it.each([
    [
      "an inline type on a function's destructured parameter",
      "export function Inline({ at }: { readonly at: number }) { return <b>{at}</b> }\n",
      "type InlineProps = { readonly at: number }\n\nexport function Inline({ at }: InlineProps) { return <b>{at}</b> }\n"
    ],
    [
      "forwardRef's second type argument",
      `import { forwardRef } from "react"\nexport const Wrong = forwardRef<HTMLDivElement, { readonly open: boolean }>((props, ref) => <div ref={ref} />)\n`,
      `import { forwardRef } from "react"\ntype WrongProps = { readonly open: boolean }\n\nexport const Wrong = forwardRef<HTMLDivElement, WrongProps>((props, ref) => <div ref={ref} />)\n`
    ],
    [
      "an inline type on an arrow bound to a const",
      "export const Card = (props: { readonly title: string }) => <h2>{props.title}</h2>\n",
      "type CardProps = { readonly title: string }\n\nexport const Card = (props: CardProps) => <h2>{props.title}</h2>\n"
    ],
    [
      "an intersection written in place",
      `import type { MatchingProps, ReviewTable } from "./Matching.ts"\nexport const Columns = (props: MatchingProps & { readonly table: ReviewTable }) => <div />\n`,
      `import type { MatchingProps, ReviewTable } from "./Matching.ts"\ntype ColumnsProps = MatchingProps & { readonly table: ReviewTable }\n\nexport const Columns = (props: ColumnsProps) => <div />\n`
    ],
    [
      "a union written in place",
      "export function Choice(props: { readonly a: 1 } | { readonly b: 2 }) { return <i /> }\n",
      "type ChoiceProps = { readonly a: 1 } | { readonly b: 2 }\n\nexport function Choice(props: ChoiceProps) { return <i /> }\n"
    ],
    [
      "a type of another name, imported",
      `import type { CellFormProps } from "./CellForm.component.tsx"\nexport function VendorsForm(props: CellFormProps) { return <form /> }\n`,
      `import type { CellFormProps } from "./CellForm.component.tsx"\ntype VendorsFormProps = CellFormProps\n\nexport function VendorsForm(props: VendorsFormProps) { return <form /> }\n`
    ],
    [
      "a function memo wraps",
      `import { memo } from "react"\nimport type { Region } from "./Region.ts"\nexport const Facets = memo(function Facets(props: { readonly region: Region }) { return <ul /> })\n`,
      `import { memo } from "react"\nimport type { Region } from "./Region.ts"\ntype FacetsProps = { readonly region: Region }\n\nexport const Facets = memo(function Facets(props: FacetsProps) { return <ul /> })\n`
    ],
    [
      "a default export with a name",
      "export default function Panel(props: { readonly at: number }) { return <p /> }\n",
      "type PanelProps = { readonly at: number }\n\nexport default function Panel(props: PanelProps) { return <p /> }\n"
    ],
    [
      "a parameter with a default",
      "export function Card({ a }: { readonly a?: number } = {}) { return <b>{a}</b> }\n",
      "type CardProps = { readonly a?: number }\n\nexport function Card({ a }: CardProps = {}) { return <b>{a}</b> }\n"
    ],
    [
      "a type with a comment inside it, copied whole",
      "export function Card(props: {\n  /** What the card shows. */\n  readonly title: string\n}) { return <b /> }\n",
      "type CardProps = {\n  /** What the card shows. */\n  readonly title: string\n}\n\nexport function Card(props: CardProps) { return <b /> }\n"
    ]
  ])("writes %s, to its fixed point, and the law refuses nothing after", (_, before, after) => {
    expect(A.length(refused(before))).toBe(1)
    const fixed = fixedText(before)
    expect(fixed).toBe(after)
    expect(refused(fixed)).toEqual([])
    expectFixedPointAt(scoped, { file: webFile, source: before })
  })

  it.each([
    [
      "the alias above the component's doc block, which stays on the component",
      "/** The card the panel shows. */\nexport function Card(props: { readonly title: string }) { return <b /> }\n",
      "type CardProps = { readonly title: string }\n\n/** The card the panel shows. */\nexport function Card(props: CardProps) { return <b /> }\n"
    ],
    [
      "the alias above a run of line comments with no blank line between",
      "// The card.\n// It shows a title.\nexport function Card(props: { readonly title: string }) { return <b /> }\n",
      "type CardProps = { readonly title: string }\n\n// The card.\n// It shows a title.\nexport function Card(props: CardProps) { return <b /> }\n"
    ],
    [
      "the alias under a comment a blank line keeps apart, which is not a doc block",
      "// The panel's parts.\n\nexport function Card(props: { readonly title: string }) { return <b /> }\n",
      "// The panel's parts.\n\ntype CardProps = { readonly title: string }\n\nexport function Card(props: CardProps) { return <b /> }\n"
    ],
    [
      "the line break of a file written with CRLF",
      "export function Card(props: { readonly a: number }) {\r\n  return <b />\r\n}\r\n",
      "type CardProps = { readonly a: number }\r\n\r\nexport function Card(props: CardProps) {\r\n  return <b />\r\n}\r\n"
    ],
    [
      "the alias after text outside ASCII, at the component itself",
      `export const label = "Zo${String.fromCodePoint(0xeb)} ${String.fromCodePoint(0x1f6a7)}"\nexport function Card(props: { readonly a: number }) { return <b>{label}</b> }\n`,
      `export const label = "Zo${String.fromCodePoint(0xeb)} ${String.fromCodePoint(0x1f6a7)}"\ntype CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) { return <b>{label}</b> }\n`
    ],
    [
      "the alias under a use client directive",
      `"use client"\nexport function Card(props: { readonly a: number }) { return <b /> }\n`,
      `"use client"\ntype CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) { return <b /> }\n`
    ],
    [
      "a union written with a leading bar, the bar copied with it",
      "export function Choice(props: | { readonly a: 1 } | { readonly b: 2 }) { return <i /> }\n",
      "type ChoiceProps = | { readonly a: 1 } | { readonly b: 2 }\n\nexport function Choice(props: ChoiceProps) { return <i /> }\n"
    ],
    [
      "a component among JSX that draws another",
      "export function Header() {\n  return <h1>Stock</h1>\n}\n\nexport function Card(props: { readonly a: number }) {\n  return (\n    <section>\n      <Header />\n      <p>{props.a}</p>\n    </section>\n  )\n}\n",
      "export function Header() {\n  return <h1>Stock</h1>\n}\n\ntype CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) {\n  return (\n    <section>\n      <Header />\n      <p>{props.a}</p>\n    </section>\n  )\n}\n"
    ]
  ])("writes %s", (_, before, after) => {
    expect(A.length(refused(before))).toBe(1)
    expect(fixedText(before)).toBe(after)
    expect(refused(after)).toEqual([])
    expectFixedPointAt(scoped, { file: webFile, source: before })
  })

  it.each([
    [
      "<Component>Props imported from another file",
      `import type { PanelProps } from "./Panel.types.ts"\nexport function Panel(props: PanelProps) { return <div /> }\n`
    ],
    ["a default export with no name", "export default function (props: { readonly at: number }) { return <div /> }\n"],
    [
      "a type built on <Component>Props, which an alias of that name would refer to",
      "type PanelProps = { readonly a: number }\nexport function Panel(props: PanelProps & { readonly b: number }) { return <div /> }\n"
    ],
    [
      "a component with a type parameter its type names",
      "export function ListTable<Row>(props: { readonly rows: ReadonlyArray<Row> }) { return <table /> }\n"
    ],
    [
      "a component with a type parameter its type does not name",
      "export function ListTable<Row>(props: { readonly count: number }) { return <table /> }\n"
    ],
    [
      "the name imported by the file",
      `import { CardProps } from "./Card.ts"\nexport function Card(props: { readonly a: number }) { return <b /> }\nexport const shown = CardProps\n`
    ],
    [
      "the name a value of the file is declared under",
      "const CardProps = 1\nexport function Card(props: { readonly a: number }) { return <b>{CardProps}</b> }\n"
    ],
    [
      "the name a type parameter elsewhere in the file takes",
      "function first<CardProps>(rows: ReadonlyArray<CardProps>) { return rows[0] }\nexport function Card(props: { readonly a: number }) { return <b>{first([props.a])}</b> }\n"
    ],
    [
      "the name of a global type the file reads",
      "export function Card(props: { readonly a: number }) { const shown: CardProps = props; return <b>{shown}</b> }\n"
    ],
    [
      "a function expression whose type reads its own name with typeof",
      `import { memo } from "react"\nexport const Facets = memo(function Facets(props: { readonly self: typeof Facets }) { return <ul /> })\n`
    ],
    [
      "a component with an overload signature",
      "export function Card(props: { readonly a: number }): JSX.Element\nexport function Card(props: { readonly a: number }) { return <b /> }\n"
    ],
    [
      "a comment between the parameter's colon and its type",
      "export function Card(props: /* what it shows */ { readonly a: number }) { return <b /> }\n"
    ],
    [
      "a comment before forwardRef's second type argument",
      `import { forwardRef } from "react"\nexport const Wrong = forwardRef<HTMLDivElement, /* open or shut */ { readonly open: boolean }>((props, ref) => <div ref={ref} />)\n`
    ],
    [
      "a TypeScript directive over the component, which may name the type's line",
      "// @ts-expect-error: the type reads a name the file lacks\nexport function Card(props: { readonly a: Missing }) { return <b /> }\n"
    ],
    [
      "a lint directive over the component",
      `// ${"oxlint"}-disable-next-line some-rule\nexport function Card(props: { readonly a: number }) { return <b /> }\n`
    ],
    [
      "a module header the component touches",
      "/**\n * The card.\n *\n * @packageDocumentation\n */\nexport function Card(props: { readonly a: number }) { return <b /> }\n"
    ],
    [
      "a doc block a blank line keeps apart, which would pass to the alias",
      "/** The card. */\n\nexport function Card(props: { readonly a: number }) { return <b /> }\n"
    ]
  ])("leaves %s, still refused", (_, source) => {
    expect(fixedText(source)).toBe(source)
    expect(A.length(refused(source))).toBe(1)
  })

  it("writes every component of a file, two of one statement in their order, and leaves a generic one refused", () => {
    const source =
      "export const First = (props: { readonly a: number }) => <b />, Second = (props: { readonly b: number }) => <i />\n\nexport function ListTable<Row>(props: { readonly rows: ReadonlyArray<Row> }) { return <table /> }\n\n/** The last. */\nexport function Last(props: { readonly c: number }) { return <p /> }\n"
    const outcome = fixedAs({ file: webFile, source })
    expect(outcome.text).toBe(
      "type FirstProps = { readonly a: number }\n\ntype SecondProps = { readonly b: number }\n\nexport const First = (props: FirstProps) => <b />, Second = (props: SecondProps) => <i />\n\nexport function ListTable<Row>(props: { readonly rows: ReadonlyArray<Row> }) { return <table /> }\n\ntype LastProps = { readonly c: number }\n\n/** The last. */\nexport function Last(props: LastProps) { return <p /> }\n"
    )
    expect(A.map(outcome.applied, (written) => [written.rewrite.law, written.pass, written.line])).toEqual([
      ["props-types:check", 1, 1],
      ["props-types:check", 1, 1],
      ["props-types:check", 1, 6]
    ])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    expect(A.length(refused(outcome.text))).toBe(1)
  })

  it("gives each rewrite at an offset the law refuses, so the two agree place by place", () => {
    const source =
      "export function Card(props: { readonly a: number }) { return <b /> }\nexport function ListTable<Row>(props: { readonly rows: ReadonlyArray<Row> }) { return <table /> }\n"
    const places = refused(source)
    expect(A.length(places)).toBe(2)
    expect(A.map(draftsOf(source), (draft) => draft.at)).toEqual(A.take(places, 1))
  })

  it.each([
    ["a test", "packages/stock/web/test/Panel.test.tsx"],
    ["the kit's vendored components", "packages/foundation/ui-system/ui/src/components/card.tsx"],
    ["a package that is not UI", "packages/stock/host/src/Panel.tsx"],
    ["a .ts file of a UI package", "packages/stock/web/src/Panel.rules.ts"]
  ])("writes nothing in a file the law does not read: %s", (_, file) => {
    const source = "export function Card(props: { readonly a: number }) { return <b /> }\n"
    expect(fixesFile(scoped, FixSubject.make({ file, source, hashedKit: [] }))).toBe(false)
    const outcome = fixedAs({ file, source })
    expect(outcome.text).toBe(source)
    expect(outcome.applied).toEqual([])
  })

  it("writes the kit's own components outside its vendored folders", () => {
    const source = "export function Card(props: { readonly a: number }) { return <b /> }\n"
    expect(fixedAs({ file: "packages/foundation/ui-system/ui/src/Card.component.tsx", source }).text).toBe(
      "type CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) { return <b /> }\n"
    )
  })

  it("reads no UI package file before the UI packages are known", () => {
    const subject = FixSubject.make({
      file: webFile,
      source: "export function Card(props: { readonly a: number }) { return <b /> }\n",
      hashedKit: []
    })
    expect(fixesFile(propsTypesSpec, subject)).toBe(false)
    expect(fixedPoint(subject, [propsTypesSpec]).applied).toEqual([])
  })
})

describe("SafeFixes with the registry's laws, props-types among them", () => {
  /** A slice's web package, which is UI, and its host package, which is not. */
  const packages: Tree = {
    "packages/stock/web/package.json": json({ name: "@x/stock-web", beep: { family: "context", layer: "web" } }),
    "packages/stock/host/package.json": json({ name: "@x/stock-host", beep: { family: "context", layer: "host" } })
  }

  /** `input.source` fixed as `input.file` by the laws its layer is given. */
  const fixedAt = Effect.fnUntraced(function* (input: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<FixOutcome, never, SafeFixes> {
    const fixes = yield* SafeFixes
    return yield* fixes.fixFile(input)
  })

  it("lists the props-types law after the five before it", () => {
    expect(
      A.take(
        A.map(safeFixSpecs, (spec) => spec.check),
        6
      )
    ).toEqual([
      "option-identity:check",
      "test-bodies:check",
      "hazards:check",
      "module-headers:check",
      "reporting:check",
      "props-types:check"
    ])
  })

  it.effect(
    "declares the props type in a UI package's component, and leaves a file of a package that is not UI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = "export function Card(props: { readonly a: number }) { return <b /> }\n"
      const web = yield* inTree(packages, fixedAt({ file: webFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(web.text).toBe(
        "type CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) { return <b /> }\n"
      )
      expect(web.end).toEqual(FixEnd.cases.Settled.make({}))
      const host = yield* inTree(
        packages,
        fixedAt({ file: "packages/stock/host/src/Panel.tsx", source }).pipe(withFixes(SafeFixes.layer))
      )
      expect(host.text).toBe(source)
      expect(host.applied).toEqual([])
    })
  )

  it.effect(
    "goes on with every other law when a manifest cannot be read: the hazard is written, the props type left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source =
        "export function Card(props: { readonly a: number }) {\n  // HAZARD - the cache is shared\n  return <b />\n}\n"
      const broken: Tree = { ...packages, "packages/broken/package.json": "{ not json" }
      const outcome = yield* inTree(broken, fixedAt({ file: webFile, source }).pipe(withFixes(SafeFixes.layer)))
      expect(outcome.text).toBe(
        "export function Card(props: { readonly a: number }) {\n  // hazard: the cache is shared\n  return <b />\n}\n"
      )
      expect(A.map(outcome.applied, (written) => written.rewrite.law)).toEqual(["hazards:check"])
      expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    })
  )

  it.effect(
    "reads the UI packages' roots once, at the first file props-types could read, and never for a .ts file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const reads = yield* Ref.make(0)
      const uiRoots = Ref.update(reads, Num.increment).pipe(Effect.as(A.of("packages/stock/web/src/")))
      const layer = SafeFixes.layerWith({ specs: safeFixSpecs, uiRoots, guard: "Guarded" })
      const component = "export function Card(props: { readonly a: number }) { return <b /> }\n"
      const counted = Effect.fnUntraced(function* (input: {
        readonly file: string
        readonly source: string
      }): Effect.fn.Return<readonly [FixOutcome, number], never, SafeFixes> {
        const outcome = yield* fixedAt(input)
        const count = yield* Ref.get(reads)
        return [outcome, count] as const
      })
      const [code, afterCode] = yield* inTree(
        {},
        counted({ file: "packages/stock/web/src/Panel.rules.ts", source: "export const a = 1\n" }).pipe(
          withFixes(layer)
        )
      )
      expect(code.applied).toEqual([])
      expect(afterCode).toBe(0)
      const results = yield* inTree(
        {},
        Effect.all([counted({ file: webFile, source: component }), counted({ file: webFile, source: component })], {
          concurrency: 1
        }).pipe(withFixes(layer))
      )
      expect(A.map(results, ([outcome, count]) => [outcome.text, count])).toEqual([
        ["type CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) { return <b /> }\n", 1],
        ["type CardProps = { readonly a: number }\n\nexport function Card(props: CardProps) { return <b /> }\n", 1]
      ])
    })
  )
})
