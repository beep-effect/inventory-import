/**
 * The documentation extractor on a fixture package written to a temporary repository: each form of export gets its
 * record (a const, an overloaded function, a class and its documented members, an interface, a type, a namespace and
 * its declarations, a re-export and `export * as`), a block is split into its sections, titled examples and tags, and
 * each link resolves through an import alias, a re-export and a member, or is listed as unresolved. The model decodes
 * against its schema, and a second run writes the same bytes.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import type { DocApi, DocDiagnostic, DocModule } from "../src/commands/Docs/DocModel.schema.ts"
import { DocLinkResolution, DocModel } from "../src/commands/Docs/DocModel.schema.ts"
import { ModelFinding, docsModel, modelSentence } from "../src/commands/Docs/DocModel.task.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const shapes = `/**
 * Shapes the fixture documents.
 *
 * @packageDocumentation
 */

import { Hidden as Renamed } from "./internal.ts"

/**
 * A point on a plane.
 *
 * **When to use**
 *
 * Whenever two numbers travel together; see {@link Renamed} and {@link Box.area}.
 *
 * **Details**
 *
 * Kept as a plain object.
 *
 * **Gotchas**
 *
 * The axes are not checked; {@link https://example.test} is a web address.
 *
 * **Example (Making a point)**
 *
 * \`\`\`ts check
 * const p: Point = origin // {@link NotHere} in a fence is no link
 * \`\`\`
 *
 * **Example (Reading x)**
 *
 * \`\`\`ts
 * origin.x // => 0
 * \`\`\`
 *
 * @see {@link Box}
 * @category models
 */
export interface Point {
  readonly x: number
  readonly y: number
}

/**
 * The point at zero, as {@link Missing} is not.
 *
 * @category constructors
 */
export const origin: Point = { x: 0, y: 0 }

/**
 * Adds two numbers.
 *
 * @category combinators
 */
export function add(a: number): (b: number) => number
export function add(a: number, b: number): number
export function add(a: number, b?: number): number | ((b: number) => number) {
  return b === undefined ? (c: number) => a + c : a + b
}

/**
 * A box with an area.
 *
 * @category models
 */
export class Box {
  /** The width. */
  readonly width = 1
  /** The area of the box. */
  area(): number {
    return this.width
  }
  /** Not documented outside. */
  private hidden = 2
}

/**
 * A size.
 *
 * @category models
 */
export type Size = "s" | "m"

/**
 * Geometry helpers.
 */
export declare namespace Geometry {
  /** A unit of length. */
  export type Unit = "mm" | "cm"
  /** A length. */
  export type Length = number
}

export { Hidden } from "./internal.ts"
export * as Internal from "./internal.ts"
`

const internal = `/**
 * What Shapes re-exports.
 *
 * @packageDocumentation
 */

/**
 * A hidden value.
 *
 * @category constants
 */
export const Hidden = "hidden"
`

const tree = {
  "packages/fixture/package.json": json({ name: "@fixture/docs", type: "module", exports: { "./*": "./src/*.ts" } }),
  "packages/fixture/tsconfig.json": json({
    compilerOptions: {
      strict: true,
      target: "es2022",
      lib: ["es2022"],
      module: "preserve",
      moduleResolution: "bundler",
      allowImportingTsExtensions: true,
      noEmit: true,
      types: []
    },
    include: ["src"]
  }),
  "packages/fixture/src/Shapes.ts": shapes,
  "packages/fixture/src/internal.ts": internal
}

const extract = Effect.gen(function* () {
  yield* onMain()
  const findings = yield* docsModel({ package: O.some("packages/fixture"), force: false })
  const repo = yield* Repo
  const text = yield* repo.text(repo.join(repo.root, ".data/docs/packages-fixture.json"))
  const again = yield* docsModel({ package: O.some("@fixture/docs"), force: false })
  const forced = yield* docsModel({ package: O.some("packages/fixture"), force: true })
  const second = yield* repo.text(repo.join(repo.root, ".data/docs/packages-fixture.json"))
  return { findings, text, again, forced, second }
})

const extracted = inTree(
  tree,
  Effect.flatMap(Layer.build(DocExtractorLive), (extractor) => Effect.provideContext(extract, extractor))
)

const { Resolved, Unresolved } = DocLinkResolution.cases

const byName = (apis: ReadonlyArray<DocApi.Encoded>) => (apiName: string) =>
  O.getOrThrow(A.findFirst(apis, (api) => api.apiName === apiName && api.moduleName === "@fixture/docs/Shapes"))

describe("docs model", () => {
  it.effect(
    "reads each form of export of a fixture package into a model that decodes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const { findings, text } = yield* extracted
      const model = yield* S.decodeEffect(S.fromJsonString(DocModel))(text)
      const encoded = yield* S.encodeEffect(DocModel)(model)
      const api = byName(encoded.apis)

      expect(A.map(encoded.modules, (module) => module.moduleName)).toEqual([
        "@fixture/docs/Shapes",
        "@fixture/docs/internal"
      ])
      expect(
        A.map(
          A.filter(encoded.apis, (record) => record.moduleName === "@fixture/docs/Shapes"),
          (record) => `${record.scope} ${record.bucket ?? "none"} ${record.apiName}`
        )
      ).toEqual([
        "root-declaration type Point",
        "root-declaration value origin",
        "root-declaration value add",
        "root-declaration value Box",
        "member none Box.width",
        "member none Box.area",
        "root-declaration type Size",
        "namespace none Geometry",
        "namespace-declaration type Geometry.Unit",
        "namespace-declaration type Geometry.Length",
        "root-declaration value Hidden",
        "namespace none Internal"
      ])

      const point = api("Point")
      expect(point.description).toEqual({
        lead: "A point on a plane.",
        whenToUse: "Whenever two numbers travel together; see {@link Renamed} and {@link Box.area}.",
        details: "Kept as a plain object.",
        gotchas: "The axes are not checked; {@link https://example.test} is a web address."
      })
      expect(A.map(point.examples, (example) => [example.title, example.language, example.info])).toEqual([
        ["Making a point", "ts", "ts check"],
        ["Reading x", "ts", "ts"]
      ])
      expect(point.tags.category).toBe("models")
      expect(point.category).toEqual({ role: "models", from: "written" })

      // An import alias reaches the declaration it names; a member link reaches the member; a web address and a link
      // in a fence are no links.
      expect(A.map(point.links, (link) => [link.raw, link.resolution])).toEqual([
        [
          "{@link Renamed}",
          Resolved.make({
            apiId: "root-declaration:value:@fixture/docs/internal.Hidden",
            apiFqn: "@fixture/docs/internal.Hidden"
          })
        ],
        [
          "{@link Box.area}",
          Resolved.make({ apiId: "member:none:@fixture/docs/Shapes.Box.area", apiFqn: "@fixture/docs/Shapes.Box.area" })
        ]
      ])
      expect(A.map(point.see, (see) => A.map(see.links, (link) => link.resolution))).toEqual([
        [
          Resolved.make({
            apiId: "root-declaration:value:@fixture/docs/Shapes.Box",
            apiFqn: "@fixture/docs/Shapes.Box"
          })
        ]
      ])

      // A link to a name nothing declares is listed, with its line.
      expect(api("origin").links[0]?.resolution).toEqual(Unresolved.make({ reason: "not-found", candidates: [] }))
      expect(A.map(A.drop(findings, 1), (finding) => modelSentence(finding).text)).toEqual([
        "  link resolves to no record  packages/fixture/src/Shapes.ts:45  {@link Missing}  no record of that name"
      ])

      // A function's overloads are one record with each signature; a re-export is importable from its own module.
      expect(api("add").signature).toBe(
        "declare function add(a: number): (b: number) => number\ndeclare function add(a: number, b: number): number"
      )
      expect(api("Hidden").importable).toBe(true)
      expect(api("Hidden").importGuidance?.importDeclaration).toBe('import { Hidden } from "@fixture/docs/Shapes"')
      expect(api("Size").importGuidance).toBeNull()
      expect(
        A.map(
          A.flatMap(
            A.filter(encoded.modules, (module: DocModule.Encoded) => module.moduleName === "@fixture/docs/Shapes"),
            (module: DocModule.Encoded): ReadonlyArray<DocDiagnostic.Encoded> => module.diagnostics
          ),
          (diagnostic: DocDiagnostic.Encoded) => diagnostic.code
        )
      ).toEqual(["when-to-use-format", "url-link", "unresolved-link"])
    })
  )

  it.effect(
    "writes the same bytes again, and does not write a model whose sources are unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { again, forced, text, second } = yield* extracted
      expect(A.map(again, ModelFinding.guards.Current)).toEqual([true])
      expect(A.map(A.take(forced, 1), ModelFinding.guards.Written)).toEqual([true])
      expect(second).toBe(text)
    })
  )
})
