/**
 * The repository's additions to the documentation model, read from a fixture package written to a temporary
 * repository: a module record with its own block and its file's kind, a record for each overload of a dual with its
 * form and its own lead and examples, a value and its type and namespace twins as one record, each declaration's form
 * and the role it generates beside a written one, and a schema's or a block's annotation read from the expression that
 * makes it. The fixture's `effect` and domain kit are stand-ins the project maps by its paths, so nothing is imported.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { DocApi, DocModule } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution, DocModel } from "@beep/doc-model/DocModel.schema"

import type { RepoError } from "../src/Cli.errors.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const fakeSchema = `
export interface Annotations {
  readonly identifier?: string
  readonly title?: string
  readonly description?: string
  readonly examples?: ReadonlyArray<unknown>
  readonly default?: unknown
}
export interface Schema<T> {
  readonly ast: unknown
  readonly Rebuild: unknown
  readonly DecodingServices: never
  readonly EncodingServices: never
  readonly Type: T
  readonly Encoded: unknown
  pipe<B extends (text: string) => unknown>(step: (self: this) => B): B
  pipe<B>(...steps: ReadonlyArray<(self: any) => any>): B & this
  annotate(annotations: Annotations): this
  annotate(key: string, value: unknown): this
}
export declare const String: Schema<string>
export declare const Struct: <F>(fields: F) => Schema<{ readonly [K in keyof F]: unknown }>
export declare const annotate: (annotations: Annotations) => <A>(self: A) => A
export declare const annotateKey: (annotations: Annotations) => <A>(self: A) => A
export declare const Opaque: <Self>() => <A extends Schema<unknown>>(schema: A) => A & (new () => object)
export declare const Class: <Self>(identifier: string) => (fields: object, annotations?: Annotations) => new () => object
export declare const TaggedError: <Self>(
  identifier?: string
) => (tag: string, fields: object, annotations?: Annotations) => new () => object
`

const fakeModel = `
export declare const Class: <Self>(identifier: string) => (fields: object, annotations?: object) => new () => object
`

const fakeFunction = `
export declare const dual: (arity: number, body: (...args: ReadonlyArray<any>) => unknown) => any
`

const fakeLayer = `
export interface Layer<A> {
  readonly provides: A
}
export declare const succeed: <A>(tag: A, value: unknown) => Layer<A>
export declare const mergeAll: (...layers: ReadonlyArray<Layer<unknown>>) => Layer<unknown>
export declare const effect: {
  <A>(tag: A): (made: unknown) => Layer<A>
  <A>(tag: A, made: unknown): Layer<A>
}
`

const fakeEffect = `
export declare const gen: <A>(body: () => Generator<unknown, A>) => { readonly succeeds: A }
`

const fakeContext = `
export declare const Service: <Self, Shape>() => (key: string) => new () => { readonly shape: Shape }
`

const fakeDomain = `
export type Rule = () => boolean
export declare const Event: (name: string, fields: object, annotations: { readonly description: string }) => new () => object
export declare const Rejection: (
  name: string,
  fields?: object,
  annotations?: { readonly description: string }
) => new () => object
`

const terms = `/**
 * The fixture's ontology pointers.
 *
 * @packageDocumentation
 */

/**
 * Points a schema at a class of the ontology.
 *
 * @category constructors
 */
export const aboutClass = (term: string): { readonly about: string } => ({ about: term })
`

const odd = `/**
 * A file whose ending the registry does not know.
 *
 * @packageDocumentation
 */

/**
 * One.
 *
 * @category constants
 */
export const one = 1
`

const items = `/**
 * Items the fixture documents.
 *
 * **Details**
 *
 * The module's own block, read into sections; see {@link Item}.
 *
 * @see {@link Box}
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"
import type { Rule as KitRule } from "@alchemy.run/domain"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Model from "effect/schema/Model"

import { aboutClass } from "./Terms.ts"

import { $I } from "../internal/identity.ts"
const tool =
  <A>() =>
  (name: string, options: object): A | string =>
    name

type Asked = typeof S.String

/**
 * An item.
 */
export const Item = S.Struct({ name: S.String.pipe(S.annotateKey({ description: "A field's own" })) }).pipe(
  S.annotate({ identifier: "Old", description: "Said first" }),
  $I.annotate("Item", {
    title: "Item",
    description: "An item of the catalogue",
    examples: [{ name: "a" }],
    default: { name: "b" },
    ...aboutClass("inv:Item")
  })
)

/**
 * The decoded item.
 */
export type Item = typeof Item.Type

/**
 * The item as written.
 */
export declare namespace Item {
  export type Encoded = { readonly name: string }
}

/**
 * A box.
 */
export class Box extends S.Opaque<Box>()($I.annotate(S.Struct({}), "Box", { description: "A box of items" })) {}

export interface Box {
  readonly extra: number
}

/**
 * An item was added.
 */
export class Added extends Domain.Event("Added", { name: S.String }, $I.named("Added", { description: "An item was added" })) {}

/**
 * An item was refused.
 */
export class Refused extends Domain.Rejection("Refused", {}, { description: "The item was refused" }) {}

/**
 * An item was refused, its fields named as annotations are.
 */
export class Unsaid extends Domain.Rejection("Unsaid", { description: S.String }) {}

/**
 * An item was lost.
 */
export class Lost extends S.TaggedError<Lost>($I.id("Lost"))("Lost", { id: S.String }, { description: "An item was lost" }) {}

/**
 * A shelf, its fields named as annotations are.
 */
export class Shelf extends S.Class<Shelf>($I.id("Shelf"))({ default: S.String }, { title: "A shelf" }) {}

/**
 * A stored row, its annotation in the record a model class takes after its fields.
 */
export class Row extends Model.Class<Row>($I.id("Row"))({ id: S.String }, { description: "A stored row", ...aboutClass("inv:Row") }) {}

/**
 * A fault with fields and no annotation.
 */
export class Plain extends S.TaggedError<Plain>()("Plain", { default: S.String, description: S.String }) {}

/**
 * A string given one keyed annotation.
 */
export const Keyed = S.String.annotate("parse", { default: "all", description: "Options, not an annotation" })

/**
 * A function made by a curried maker that takes options.
 */
export const asked = tool<number>()("asked", { default: true, description: "Options, not an annotation" })

/**
 * The store, its tag written wrong.
 *
 * @category models
 */
export class Store extends Context.Service<Store, StoreShape>()("Store") {}

/**
 * What the store does.
 */
export interface StoreShape {
  readonly count: () => number
}

/**
 * The store's layer.
 */
export const StoreLive = Layer.succeed(Store, { count: () => 1 })

/**
 * The store's layer, made by an effect.
 */
export const StoreMade = Layer.effect(Store, makeStore)

/**
 * The store's layer, still to be given the effect that makes it.
 *
 * @category layers
 */
export const storeFrom = Layer.effect(Store)

/**
 * Every layer of the fixture.
 */
export const Layers = Layer.mergeAll(StoreLive, StoreMade)

/**
 * Makes the store.
 *
 * @category programs
 */
export const makeStore = Effect.gen(function* () {
  return { count: () => 1 }
})

const parserOf = (self: S.Schema<string>) => (text: string): unknown => [self, text]
const same = <A>(value: A): A => value

/**
 * Reads a text, made from a schema by a step that returns a function.
 *
 * @category converting
 */
export const parse = S.String.pipe(parserOf)

/**
 * A schema whose last step returns what it is given.
 */
export const described = S.String.pipe(S.annotate({ description: "A text" }))

/**
 * A function by what the file says of it, whatever its value is.
 *
 * @category converting
 */
export const asserted = S.String as unknown as (text: string) => number

/**
 * A schema passed through a function that returns what it is given.
 */
export const passed = same(S.String)

/**
 * A schema or a function, which is neither.
 *
 * @category constants
 */
export const either = same(true) ? S.String : same

/**
 * A function written as one.
 *
 * @category getters
 */
export const countOf = function (store: StoreShape): number {
  return store.count()
}

/**
 * A rule that always holds.
 */
export const Holds: KitRule = () => true

export const Answer: Asked = S.String

export type StoreLayer = Layer.Layer<Store>

export declare namespace Store {
  export type Id = string
}

export type nameOf = typeof nameOf

/**
 * Adds a quantity to a count.
 */
export const addTo: {
  /**
   * Data-last: the quantity, then the count.
   *
   * **Example** (Adding later)
   *
   * \`\`\`ts
   * addTo(2)(1) // => 3
   * \`\`\`
   */
  (quantity: number): (self: number) => number
  /**
   * Data-first: the count and the quantity.
   */
  (self: number, quantity: number): number
} = dual(2, (self: number, quantity: number): number => self + quantity)

/**
 * Takes a quantity from a count.
 */
export const takeFrom: {
  (quantity: number): (self: number) => number
  (self: number, quantity: number): number
} = dual(2, (self: number, quantity: number): number => self - quantity)

/**
 * An item's name.
 *
 * @category getters
 */
export const nameOf = (item: { readonly name: string }): string => item.name

/**
 * How many at most.
 *
 * @category constants
 */
export const limit = 3

/**
 * Another name for {@link Item}.
 *
 * @see {@link Item.Encoded}
 * @category converting
 */
export type Alias = Item
`

const tree = {
  "packages/fixture/package.json": json({ name: "@fixture/facets", type: "module", exports: { "./*": "./src/*.ts" } }),
  "packages/fixture/tsconfig.json": json({
    compilerOptions: {
      strict: true,
      target: "es2022",
      lib: ["es2022"],
      module: "preserve",
      moduleResolution: "bundler",
      allowImportingTsExtensions: true,
      noEmit: true,
      types: [],
      paths: { "effect/*": ["./stand-in/effect/*.ts"] }
    },
    include: ["src"]
  }),
  "packages/fixture/stand-in/effect/Schema.ts": fakeSchema,
  "packages/fixture/stand-in/effect/Function.ts": fakeFunction,
  "packages/fixture/stand-in/effect/schema/Model.ts": fakeModel,
  "packages/fixture/stand-in/effect/Layer.ts": fakeLayer,
  "packages/fixture/stand-in/effect/Context.ts": fakeContext,
  "packages/fixture/stand-in/effect/Effect.ts": fakeEffect,
  "node_modules/@alchemy.run/domain/index.d.ts": fakeDomain,
  "packages/fixture/src/Item.schema.ts": items,
  "packages/fixture/src/Terms.ts": terms,
  "packages/fixture/src/Odd.weird.ts": odd
}

const extracted = inTree(
  tree,
  DocExtractorLive.pipe(
    Layer.build,
    Effect.flatMap((built) =>
      Effect.provideContext(
        Effect.gen(function* () {
          yield* onMain()
          const extractor = yield* DocExtractor
          const packages = yield* extractor.packages
          const model = yield* extractor.model({
            packages: A.filter(packages, (pkg) => pkg.dir === "packages/fixture"),
            generatedAt: O.none()
          })
          return yield* DocModel.encodeEffect(model).pipe(Effect.orDie)
        }),
        built
      )
    )
  )
)

const itemsModule = "@fixture/facets/Item.schema"

const recordsOf = (model: DocModel.Encoded): ReadonlyArray<DocApi.Encoded> =>
  A.filter(model.apis, (api) => api.moduleName === itemsModule)

const named = (model: DocModel.Encoded) => (apiName: string) =>
  O.getOrThrow(A.findFirst(recordsOf(model), (api) => api.apiName === apiName && api.scope !== "Member"))

const moduleNamed = (model: DocModel.Encoded) => (moduleName: string) =>
  O.getOrThrow(A.findFirst(model.modules, (module: DocModule.Encoded) => module.moduleName === moduleName))

const { Resolved } = DocLinkResolution.cases

describe("docs model, the repository's additions", () => {
  it.effect(
    "gives a module record its own block, its links resolved, and its file's kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const module = moduleNamed(model)
      const items = module(itemsModule)
      expect(items.kind).toBe("schema")
      expect(items.description).toEqual({
        lead: "Items the fixture documents.",
        whenToUse: null,
        details: "The module's own block, read into sections; see {@link Item}.",
        gotchas: null
      })
      expect(A.map(items.links, (link) => link.resolution)).toEqual([
        Resolved.make({ apiId: `RootDeclaration:Value:${itemsModule}.Item`, apiFqn: `${itemsModule}.Item` })
      ])
      expect(A.flatMap(items.see, (see) => A.map(see.links, (link) => link.resolution))).toEqual([
        Resolved.make({ apiId: `RootDeclaration:Value:${itemsModule}.Box`, apiFqn: `${itemsModule}.Box` })
      ])
      // A file named for its module is `module`; an ending the registry does not know gives no kind.
      expect(module("@fixture/facets/Terms").kind).toBe("module")
      expect(module("@fixture/facets/Odd.weird").kind).toBeNull()
      expect(named(model)("Item").kind).toBe("schema")
    })
  )

  it.effect(
    "gives each overload of a dual its record, its form and its own lead and examples",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const addTo = named(model)("addTo")
      expect(addTo.form).toBe("Dual")
      expect(
        A.map(addTo.overloads, (overload) => [
          overload.index,
          overload.form,
          overload.signature,
          overload.lead,
          A.map(overload.examples, (example) => example.title)
        ])
      ).toEqual([
        [
          0,
          "DataLast",
          "declare function addTo(quantity: number): (self: number) => number",
          "Data-last: the quantity, then the count.",
          ["Adding later"]
        ],
        [
          1,
          "DataFirst",
          "declare function addTo(self: number, quantity: number): number",
          "Data-first: the count and the quantity.",
          []
        ]
      ])
      // A dual whose overloads carry no block of their own still has a record for each, with no lead.
      const takeFrom = named(model)("takeFrom")
      expect(A.map(takeFrom.overloads, (overload) => [overload.form, overload.lead])).toEqual([
        ["DataLast", null],
        ["DataFirst", null]
      ])
      expect(named(model)("nameOf").overloads).toEqual([])
    })
  )

  it.effect(
    "folds a value's type and namespace twins into the value's record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const item = named(model)("Item")
      expect(item.bucket).toBe("Value")
      expect(A.map(item.twins, (twin) => [twin.form, twin.hasBlock, A.last(twin.source.path)])).toEqual([
        ["Type", true, O.some("Item")],
        ["Namespace", true, O.some("Item")]
      ])
      // The value is the record: no other record of the name is left, but the namespace's declarations keep theirs.
      expect(
        A.map(
          A.filter(recordsOf(model), (api) => api.localName === "Item"),
          (api) => api.id
        )
      ).toEqual([`RootDeclaration:Value:${itemsModule}.Item`])
      expect(A.some(recordsOf(model), (api) => api.apiName === "Item.Encoded")).toBe(true)
      // A class and the interface merged with it are one record, the interface without a block.
      expect(A.map(named(model)("Box").twins, (twin) => [twin.form, twin.hasBlock])).toEqual([["Interface", false]])
      expect(A.map(named(model)("Store").twins, (twin) => twin.form)).toEqual(["Namespace"])
      expect(A.map(named(model)("nameOf").twins, (twin) => twin.form)).toEqual(["Type"])
      // A link to the name reaches the value's record.
      expect(A.map(named(model)("Alias").links, (link) => link.resolution)).toEqual([
        Resolved.make({ apiId: `RootDeclaration:Value:${itemsModule}.Item`, apiFqn: `${itemsModule}.Item` })
      ])
    })
  )

  it.effect(
    "follows a dotted link to the type written beside a schema, not to the property every schema inherits",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const links = A.flatMap(named(model)("Alias").see, (see) => see.links)
      expect(A.map(links, (link) => [link.target, link.symbol?.file, link.resolution])).toEqual([
        [
          "Item.Encoded",
          "packages/fixture/src/Item.schema.ts",
          Resolved.make({
            apiId: `NamespaceDeclaration:Type:${itemsModule}.Item.Encoded`,
            apiFqn: `${itemsModule}.Item.Encoded`
          })
        ]
      ])
    })
  )

  it.effect(
    "gives each declaration its form, and a role generated where the form decides it and written elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const api = named(model)
      const facets = A.map(
        [
          "Item",
          "Box",
          "Added",
          "Refused",
          "Store",
          "StoreShape",
          "StoreLive",
          "StoreMade",
          "storeFrom",
          "Layers",
          "makeStore",
          "parse",
          "described",
          "asserted",
          "passed",
          "either",
          "asked",
          "countOf",
          "Holds",
          "Answer",
          "StoreLayer",
          "addTo",
          "nameOf",
          "limit",
          "Alias"
        ],
        (name) => [name, api(name).form, api(name).category]
      )
      expect(facets).toEqual([
        ["Item", "Schema", { role: "models", from: "Generated" }],
        ["Box", "Class", { role: "models", from: "Generated" }],
        ["Added", "Class", { role: "models", from: "Generated" }],
        ["Refused", "Class", { role: "errors", from: "Generated" }],
        // The generated role wins over the tag as written.
        ["Store", "Class", { role: "services", from: "Generated" }],
        ["StoreShape", "Interface", { role: "services", from: "Generated" }],
        ["StoreLive", "Constant", { role: "layers", from: "Generated" }],
        ["StoreMade", "Constant", { role: "layers", from: "Generated" }],
        // Given its service alone, `Layer.effect` returns a function that waits for the effect.
        ["storeFrom", "Function", { role: "layers", from: "Generated" }],
        ["Layers", "Constant", { role: "layers", from: "Generated" }],
        ["makeStore", "Constant", { role: "programs", from: "Written" }],
        ["parse", "Function", { role: "converting", from: "Written" }],
        ["described", "Schema", { role: "models", from: "Generated" }],
        ["asserted", "Function", { role: "converting", from: "Written" }],
        ["passed", "Schema", { role: "models", from: "Generated" }],
        ["either", "Constant", { role: "constants", from: "Written" }],
        ["asked", "Constant", null],
        ["countOf", "Function", { role: "getters", from: "Written" }],
        ["Holds", "Function", { role: "properties", from: "Generated" }],
        ["Answer", "Schema", { role: "models", from: "Generated" }],
        ["StoreLayer", "Type", { role: "layers", from: "Generated" }],
        ["addTo", "Dual", null],
        ["nameOf", "Function", { role: "getters", from: "Written" }],
        ["limit", "Constant", { role: "constants", from: "Written" }],
        ["Alias", "Type", { role: "converting", from: "Written" }]
      ])
      expect(api("Store").tags.category).toBe("models")
    })
  )

  it.effect(
    "reads a schema's and a block's annotation from the expression that makes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const api = named(model)
      // The later annotation wins field by field; a field's own annotation is not the schema's.
      expect(api("Item").annotations).toEqual({
        identifier: "Item",
        title: "Item",
        description: "An item of the catalogue",
        examples: ['{ name: "a" }'],
        default: '{ name: "b" }',
        about: expect.objectContaining({ via: "Class" })
      })
      expect(api("Item").annotations).toHaveProperty("about.term", "inv:Item")
      expect(api("Box").annotations).toMatchObject({ identifier: "Box", description: "A box of items" })
      expect(api("Added").annotations).toEqual({
        identifier: "Added",
        title: null,
        description: "An item was added",
        examples: [],
        default: null,
        about: null
      })
      expect(api("Refused").annotations).toMatchObject({ description: "The item was refused" })
    })
  )

  it.effect(
    "reads a schema class's annotation written as a composer's call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const api = named(model)
      expect(api("Lost").annotations).toEqual({
        identifier: "Lost",
        title: null,
        description: "An item was lost",
        examples: [],
        default: null,
        about: null
      })
      expect(api("Shelf").annotations).toMatchObject({ identifier: "Shelf", title: "A shelf", default: null })
      expect(api("Row").annotations).toEqual({
        identifier: "Row",
        title: null,
        description: "A stored row",
        examples: [],
        default: null,
        about: expect.objectContaining({ via: "Class" })
      })
      expect(api("Row").annotations).toHaveProperty("about.term", "inv:Row")
    })
  )

  it.effect(
    "reads no annotation from a record that is not one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const model = yield* extracted
      const api = named(model)
      // A class's fields, a block's fields, a keyed annotation and a curried maker's options are not annotations.
      expect(A.map(["Plain", "Unsaid", "Keyed", "asked"], (name) => [name, api(name).annotations])).toEqual([
        ["Plain", null],
        ["Unsaid", null],
        ["Keyed", null],
        ["asked", null]
      ])
      expect(api("nameOf").annotations).toBeNull()
      expect(api("addTo").annotations).toBeNull()
    })
  )
})
