/**
 * The documentation extractor on a fixture package written to a temporary repository: each form of export gets its
 * record (a const, an overloaded function, a class and its documented members, an interface, a type, a namespace and
 * its declarations, a re-export with its block above the statement and `export * as`), a block is split into its
 * sections, titled examples and tags (`@deprecated`, a member's `@default`), and each link resolves through an import
 * alias, a barrel's re-export and a member, also when it is written over two lines, or is listed as unresolved. A kit
 * file is no module. Of two files that share a module's name, the first keeps the records both declare. The model
 * decodes against its schema, a second forced run an hour later writes the same bytes, and a change to a config the
 * package extends or to another package's file makes the model stale. The site's own model holds the exported modules
 * alone, and a link to a private module is unresolved there without falling back to a public record of its name. The
 * packages it reads in one program have the signatures each has in its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { DocApi, DocDiagnostic, DocModule } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution, DocModel } from "@beep/doc-model/DocModel.schema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { ModelFinding, docsModel } from "../src/commands/Docs/DocModel.task.ts"
import { inTree, json, onMain, repoRunLayer } from "./support/tree.ts"

const shapes = `/**
 * Shapes the fixture documents.
 *
 * @packageDocumentation
 */

import { Passed } from "./Barrel.ts"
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
 * **Example** (Making a point)
 *
 * \`\`\`ts check
 * const p: Point = origin // {@link NotHere} in a fence is no link
 * \`\`\`
 *
 * **Example** (Reading x)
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

/**
 * Opens with its section.
 *
 * **Details**
 *
 * Links {@link
 * Box.area} over a line, and {@link Passed} through a barrel.
 *
 * @see {@link
 * Size} the sizes
 * @category models
 */
export type Wide = Size

/**
 * **Details**
 *
 * A block that opens with its section.
 *
 * @category models
 */
export type Bare = Size

/**
 * Old options.
 *
 * @deprecated Use Point instead.
 * @category models
 */
export interface OldOptions {
  /**
   * The size.
   *
   * @default "m"
   */
  readonly size?: Size
}

/**
 * The hidden value, passed on.
 *
 * @category constants
 */
export { Hidden } from "./internal.ts"
export * as Internal from "./internal.ts"
`

const barrel = `/**
 * A barrel.
 *
 * @packageDocumentation
 */

/**
 * The names the barrel passes on.
 *
 * @category constants
 */
export { Hidden as Passed } from "./internal.ts"
`

const kitFile = `/**
 * A file of the kit.
 *
 * @packageDocumentation
 */

/**
 * Held by its hash.
 *
 * @category constants
 */
export const held = 1
`

const localFile = `/**
 * A file of the kit's package written here.
 *
 * @packageDocumentation
 */

/**
 * Written here.
 *
 * @category constants
 */
export const local = 1
`

const compilerOptions = {
  strict: true,
  target: "es2022",
  lib: ["es2022"],
  module: "preserve",
  moduleResolution: "bundler",
  allowImportingTsExtensions: true,
  noEmit: true,
  types: []
}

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
  "tsconfig.base.json": json({ compilerOptions }),
  "packages/fixture/tsconfig.json": json({ extends: "../../tsconfig.base.json", include: ["src"] }),
  "packages/fixture/src/Shapes.ts": shapes,
  "packages/fixture/src/Barrel.ts": barrel,
  "packages/fixture/src/internal.ts": internal,
  "packages/foundation/kit/package.json": json({
    name: "@fixture/kit",
    type: "module",
    exports: { "./*": "./src/*.ts" }
  }),
  "packages/foundation/kit/tsconfig.json": json({ compilerOptions, include: ["src"] }),
  "packages/foundation/kit/vendor.json": json({ files: [{ path: "src/Kit.ts", sha256: "0" }] }),
  "packages/foundation/kit/src/Kit.ts": kitFile,
  "packages/foundation/kit/src/Local.ts": localFile
}

const extract = Effect.gen(function* () {
  yield* onMain()
  const findings = yield* docsModel({ package: O.some("packages/fixture"), force: false })
  const repo = yield* Repo
  const text = yield* repo.text(repo.join(repo.root, ".data/docs/packages-fixture.json"))
  const again = yield* docsModel({ package: O.some("@fixture/docs"), force: false })
  // An hour on, the inputs unchanged: the model written again keeps the time it was first taken.
  yield* TestClock.adjust("1 hour")
  const forced = yield* docsModel({ package: O.some("packages/fixture"), force: true })
  const second = yield* repo.text(repo.join(repo.root, ".data/docs/packages-fixture.json"))
  yield* docsModel({ package: O.some("packages/foundation/kit"), force: false })
  const kit = yield* repo.text(repo.join(repo.root, ".data/docs/packages-foundation-kit.json"))
  // A config the package extends changes, then another package's file: each time the model is stale.
  yield* repo.write(
    repo.join(repo.root, "tsconfig.base.json"),
    json({ compilerOptions: { ...compilerOptions, target: "es2023" } })
  )
  const afterBase = yield* docsModel({ package: O.some("packages/fixture"), force: false })
  yield* repo.write(
    repo.join(repo.root, "packages/foundation/kit/src/Local.ts"),
    `${localFile}\nexport const more = 2\n`
  )
  const afterOther = yield* docsModel({ package: O.some("packages/fixture"), force: false })
  const third = yield* repo.text(repo.join(repo.root, ".data/docs/packages-fixture.json"))
  return { findings, text, again, forced, second, kit, afterBase, afterOther, third }
})

const extracted = inTree(
  tree,
  DocExtractorLive.pipe(
    Layer.build,
    Effect.flatMap((extractor) => Effect.provideContext(extract, extractor))
  )
)

const { Resolved, Unresolved } = DocLinkResolution.cases

const byName = (apis: ReadonlyArray<DocApi.Encoded>) => (apiName: string) =>
  O.getOrThrow(A.findFirst(apis, (api) => api.apiName === apiName && api.moduleName === "@fixture/docs/Shapes"))

const uses = 'import { EventEmitter } from "events"\nexport const made = (): unknown => EventEmitter\n'

/** One repository at `prefix`, whose package imports an untyped package found only above every repository's root. */
const placed = (prefix: string) => ({
  "node_modules/events/package.json": json({ name: "events", version: "3.3.0", main: "events.js" }),
  [`${prefix}/package.json`]: json({ name: "root", workspaces: ["packages/*"] }),
  [`${prefix}/tsconfig.base.json`]: json({ compilerOptions }),
  [`${prefix}/packages/fixture/package.json`]: json({ name: "@fixture/docs", type: "module" }),
  [`${prefix}/packages/fixture/tsconfig.json`]: json({ extends: "../../tsconfig.base.json", include: ["src"] }),
  [`${prefix}/packages/fixture/src/Uses.ts`]: uses
})

/** The fixture package's inputs' hash, in the repository at `prefix`. */
const hashAt = ({
  prefix,
  extra = {}
}: {
  readonly prefix: string
  readonly extra?: R.ReadonlyRecord<string, string>
}) =>
  inTree(
    { ...placed(prefix), ...extra },
    Effect.gen(function* () {
      yield* onMain()
      const extractor = yield* Layer.build(DocExtractorLive)
      return yield* Effect.gen(function* () {
        const docs = yield* DocExtractor
        const packages = yield* docs.packages
        const workspaceHash = yield* docs.workspaceHash(packages)
        return yield* docs.inputHash({
          packages: A.filter(packages, (pkg) => pkg.dir === "packages/fixture"),
          workspaceHash
        })
      }).pipe(Effect.provideContext(extractor))
    }),
    prefix
  )

const shownFile = `import type { hidden, shared } from "./internal.ts"

/**
 * See {@link hidden}, {@link shared}, {@link other} and {@link Missing}.
 *
 * @category constants
 */
export const shown: typeof hidden | typeof shared = 1

/**
 * Another value.
 *
 * @category constants
 */
export const other = 2
`

const twinFile = `/**
 * A public value with the name of a private one.
 *
 * @category constants
 */
export const shared = 9
`

const privateFile = `/**
 * A value no other package reads.
 *
 * @category constants
 */
export const hidden = 1

/**
 * A value whose name a public module also gives.
 *
 * @category constants
 */
export const shared = 2
`

/** One package that exports two of its three modules, and one that exports none. */
const partlyPublic = {
  "tsconfig.base.json": json({ compilerOptions }),
  "packages/one/package.json": json({
    name: "@fixture/one",
    type: "module",
    exports: { "./Shown": "./src/Shown.ts", "./Twin": "./src/Twin.ts" }
  }),
  "packages/one/tsconfig.json": json({ extends: "../../tsconfig.base.json", include: ["src"] }),
  "packages/one/src/Shown.ts": shownFile,
  "packages/one/src/Twin.ts": twinFile,
  "packages/one/src/internal.ts": privateFile,
  "packages/two/package.json": json({ name: "@fixture/two", type: "module" }),
  "packages/two/tsconfig.json": json({ extends: "../../tsconfig.base.json", include: ["src"] }),
  "packages/two/src/Private.ts": twinFile
}

const exporting = (name: string) => json({ name, type: "module", exports: { "./Read": "./src/Read.ts" } })

/** Two packages with the same compiler options, one of them with an ambient module, and one with the DOM's library. */
const sameAndOther = {
  "tsconfig.base.json": json({ compilerOptions }),
  "packages/one/package.json": exporting("@fixture/one"),
  "packages/one/tsconfig.json": json({ extends: "../../tsconfig.base.json", include: ["src"] }),
  "packages/one/src/Read.ts": "/** Counts. */\nexport function count(kept: boolean) {\n  return kept ? 1 : null\n}\n",
  "packages/two/package.json": exporting("@fixture/two"),
  "packages/two/tsconfig.json": json({ extends: "../../tsconfig.base.json", include: ["src", "types"] }),
  "packages/two/types/ambient.d.ts": 'declare module "ambient" {\n  export const words: string\n}\n',
  "packages/two/src/Read.ts":
    'import { words } from "ambient"\n\n/** Reads. */\nexport function read() {\n  return words\n}\n',
  "packages/three/package.json": exporting("@fixture/three"),
  "packages/three/tsconfig.json": json({
    extends: "../../tsconfig.base.json",
    compilerOptions: { lib: ["ESNext", "DOM"] },
    include: ["src"]
  }),
  "packages/three/src/Read.ts": "/** Names the page. */\nexport function title() {\n  return document.title\n}\n"
}

const siteOptions = { package: O.none<string>(), published: true, force: false }

describe("docs model --published", () => {
  it.effect(
    "holds the exported modules alone, with their signatures, and leaves a link to a private module unresolved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      yield* inTree(
        partlyPublic,
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const context = yield* Layer.build(DocExtractorLive)
          yield* Effect.gen(function* () {
            const written = yield* docsModel(siteOptions)
            // The count says what the pages print as plain text; no line names a link as if it were wrong.
            expect(A.map(written, (finding) => ModelFinding.guards.Written(finding))).toEqual([true])
            const everyModel = yield* repo.exists(repo.join(repo.root, ".data/docs/model.json"))
            expect(everyModel).toBe(false)
            const text = yield* repo.text(repo.join(repo.root, ".data/docs/site.json"))
            const site = yield* Effect.flatMap(DocModel.FromJson.decodeEffect(text), DocModel.encodeEffect)
            expect(site.signatures).toBe("Every")
            expect(A.map(site.modules, (module) => module.moduleName)).toEqual([
              "@fixture/one/Shown",
              "@fixture/one/Twin"
            ])
            expect(A.every(site.modules, (module) => module.public === true)).toBe(true)
            expect(A.map(site.apis, (api) => api.apiName)).toEqual(["shown", "other", "shared"])
            expect(A.map(site.apis, (api) => api.hasFqnCollision)).toEqual([false, false, false])
            const links = A.flatMap(site.apis, (api) => api.links)
            // `shared` is the private module's: the public record of that name is not what the link means.
            expect(A.map(links, (link) => [link.raw, link.resolution._tag])).toEqual([
              ["{@link hidden}", "Unresolved"],
              ["{@link shared}", "Unresolved"],
              ["{@link other}", "Resolved"],
              ["{@link Missing}", "Unresolved"]
            ])
          }).pipe(Effect.provideContext(context))
        })
      )
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "gives packages read in one program the signatures each has in a program of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      yield* inTree(
        sameAndOther,
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const context = yield* Layer.build(DocExtractorLive)
          yield* Effect.gen(function* () {
            const signaturesIn = Effect.fnUntraced(function* (
              file: string
            ): Effect.fn.Return<ReadonlyArray<string>, RepoError | S.SchemaError> {
              const text = yield* repo.text(repo.join(repo.root, file))
              const model = yield* Effect.flatMap(DocModel.FromJson.decodeEffect(text), DocModel.encodeEffect)
              return A.map(model.apis, (api) => `${api.apiFqn}: ${api.signature}`)
            })
            yield* docsModel(siteOptions)
            const site = yield* signaturesIn(".data/docs/site.json")
            const alone = yield* Effect.forEach(
              ["packages/one", "packages/three", "packages/two"],
              (folder) =>
                docsModel({ package: O.some(folder), force: true }).pipe(
                  Effect.andThen(signaturesIn(`.data/docs/${Str.replace("/", "-")(folder)}.json`))
                ),
              { concurrency: 1 }
            )
            expect(site).toEqual(A.flatten(alone))
            const printed = A.join(site, "\n")
            // The ambient module reaches no import by path, and only the third package has the DOM's library.
            expect(printed).toContain("read(): string")
            expect(printed).toContain("title(): string")
            expect(printed).not.toMatch(/\bany\b/)
          }).pipe(Effect.provideContext(context))
        })
      )
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "leaves the whole workspace's model as it was, which still tells a private target from a missing one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      yield* inTree(
        partlyPublic,
        Effect.gen(function* () {
          yield* onMain()
          const context = yield* Layer.build(DocExtractorLive)
          yield* Effect.gen(function* () {
            yield* docsModel(siteOptions)
            const whole = yield* docsModel({ package: O.none(), force: false })
            expect(A.map(A.filter(whole, ModelFinding.guards.Unresolved), (link) => link.raw)).toEqual([
              "{@link Missing}"
            ])
            const again = yield* docsModel(siteOptions)
            expect(A.map(again, (finding) => ModelFinding.guards.Current(finding))).toEqual([true])
          }).pipe(Effect.provideContext(context))
        })
      )
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "is refused with an option that asks for one package or for inputs alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | ReadonlyArray<ModelFinding>> {
      yield* inTree(
        partlyPublic,
        Effect.gen(function* () {
          yield* onMain()
          const context = yield* Layer.build(DocExtractorLive)
          yield* Effect.gen(function* () {
            const one = yield* Effect.flip(docsModel({ ...siteOptions, package: O.some("packages/one") }))
            const inputs = yield* Effect.flip(docsModel({ ...siteOptions, inputsOnly: true }))
            const shared = yield* Effect.flip(docsModel({ ...siteOptions, workspaceInputsOnly: true }))
            expect([one.message, inputs.message]).toEqual([
              "--published reads every package's published modules, so it is run without package or prepared-input options",
              "--published reads every package's published modules, so it is run without package or prepared-input options"
            ])
            expect(shared.message).toContain("--workspace-inputs-only is run without")
          }).pipe(Effect.provideContext(context))
        })
      )
    }),
    { timeout: 60_000 }
  )
})

describe("docs model", () => {
  it.effect(
    "reuses the site fingerprint on a second read and preserves the model bytes on a forced write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      yield* inTree(
        placed("site"),
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const context = yield* Layer.build(DocExtractorLive)
          yield* Effect.gen(function* () {
            const options = { package: O.none<string>(), force: false }
            const path = repo.join(repo.root, ".data/docs/model.json")
            yield* docsModel(options)
            const first = yield* repo.text(path)
            const site = yield* Effect.flatMap(DocModel.FromJson.decodeEffect(first), DocModel.encodeEffect)
            expect(site.signatures).toBe("Every")
            expect(A.map(site.apis, (api) => api.signature)).toEqual(["declare function made(): unknown"])
            const second = yield* docsModel(options)
            expect(A.some(second, ModelFinding.guards.Current)).toBe(true)
            yield* TestClock.adjust("1 hour")
            yield* docsModel({ ...options, force: true })
            const forced = yield* repo.text(path)
            expect(forced).toBe(first)
          }).pipe(Effect.provideContext(context))
        }),
        "site"
      )
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "hashes the same commit the same wherever its checkout is, and nothing above its root",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const shallow = yield* hashAt({ prefix: "near" })
      const deep = yield* hashAt({ prefix: "far/down/the/tree" })
      expect(deep).toBe(shallow)
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "ignores generated test roots while hashing ordinary tests in a documentation project",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const fixture = {
        "site/packages/fixture/tsconfig.json": json({ compilerOptions, include: ["src", "test"] }),
        "site/packages/fixture/test/Uses.test.ts": "export const ordinary = 1"
      }
      const clean = yield* hashAt({ prefix: "site", extra: fixture })
      const warm = yield* hashAt({
        prefix: "site",
        extra: {
          ...fixture,
          "site/packages/fixture/test/doc-examples/nested/Uses.1.ts": "export const example = 1",
          "site/packages/fixture/test/Encoded.types.test.ts": "export const comparison = 1"
        }
      })
      const changed = yield* hashAt({
        prefix: "site",
        extra: {
          ...fixture,
          "site/packages/fixture/test/Uses.test.ts": "export const ordinary = 2"
        }
      })
      expect(warm).toBe(clean)
      expect(changed).not.toBe(clean)
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "reuses the workspace and package fingerprints prepared by the model task graph",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const local = { package: O.some("."), force: true }
      const workspaceInputs = { package: O.none<string>(), force: false, workspaceInputsOnly: true }
      const prepared = { ...local, inputsOnly: true, usePreparedInputs: true }
      const consume = { ...local, usePreparedInputs: true }
      yield* inTree(
        tree,
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const extractor = yield* Layer.build(DocExtractorLive)
          const workspace = yield* docsModel(workspaceInputs).pipe(Effect.provideContext(extractor))
          expect(A.map(workspace, ModelFinding.guards.Inputs)).toEqual([true])
          const targetsPrepared = yield* repo.exists(repo.join(repo.cwd, ".data/docs/targets.json"))
          const kitPrepared = yield* repo.exists(repo.join(repo.root, "packages/foundation/kit/.data/docs/model.json"))
          assertTrue(targetsPrepared)
          assertTrue(kitPrepared)
          yield* docsModel(prepared).pipe(Effect.provideContext(extractor))
          const hash = yield* repo.text(repo.join(repo.cwd, ".data/docs/model.sha256"))
          const consumed = yield* docsModel(consume).pipe(Effect.provideContext(extractor))
          expect(A.map(consumed, ModelFinding.guards.Current)).toEqual([true])
          const modelPath = repo.join(repo.cwd, ".data/docs/model.json")
          const stagedText = yield* repo.text(modelPath)
          const staged = yield* DocModel.FromJson.decodeEffect(stagedText)
          assertSome(staged.inputHash, hash)
          yield* docsModel(local).pipe(Effect.provideContext(extractor))
          const direct = yield* Effect.flatMap(repo.text(modelPath), DocModel.FromJson.decodeEffect)
          // The staged fingerprint covers every package its program was shared with, so only the fingerprints differ.
          const encodedDirect = yield* DocModel.encodeEffect(direct)
          const encodedStaged = yield* DocModel.encodeEffect(staged)
          expect(encodedDirect.inputHash).not.toBe(hash)
          expect({ ...encodedDirect, inputHash: hash }).toEqual(encodedStaged)
        }),
        "packages/fixture"
      )
    })
  )

  it.effect(
    "prints only a dual's overloads in a package's own model, which says so and is written again when one changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const auxiliary = "packages/fixture/auxiliary.ts"
      const calls = "export interface Calls {\n(a: number, b: number): number\n(b: number): (a: number) => number\n}"
      const plus =
        'import { dual } from "effect/Function"\nimport type { Calls } from "../auxiliary.ts"\nexport const plus: Calls = dual(2, (a: number, b: number) => a + b)'
      yield* inTree(
        { ...tree, [auxiliary]: calls, "packages/fixture/src/Plus.ts": plus },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const extractor = yield* Layer.build(DocExtractorLive)
          const ownModel = Effect.gen(function* () {
            yield* docsModel({ package: O.none(), force: false, workspaceInputsOnly: true })
            const text = yield* repo.text(repo.join(repo.root, "packages/fixture/.data/docs/model.json"))
            return yield* Effect.flatMap(DocModel.FromJson.decodeEffect(text), DocModel.encodeEffect)
          }).pipe(Effect.provideContext(extractor))
          const overloads = (model: DocModel.Encoded) =>
            A.flatMap(model.apis, (api) => A.map(api.overloads, (overload) => overload.signature))

          const own = yield* ownModel
          expect(own.signatures).toBe("Overloads")
          expect(overloads(own)).toEqual([
            "declare function plus(a: number, b: number): number",
            "declare function plus(b: number): (a: number) => number"
          ])
          // A re-exported namespace keeps the text of its statement, which no type-checker prints.
          expect(A.some(own.apis, (api) => api.scope !== "Namespace" && api.signature !== null)).toBe(false)

          const whole = { package: O.some("packages/fixture"), force: false, inputsOnly: true }
          yield* docsModel(whole).pipe(Effect.provideContext(extractor))
          const wholeHash = yield* repo.text(repo.join(repo.root, ".data/docs/packages-fixture.sha256"))
          expect(own.inputHash).not.toBe(wholeHash)

          const wider = Str.replace("b: number): number", "b: number, c: number): number")(calls)
          yield* repo.write(repo.join(repo.root, auxiliary), wider)
          const after = yield* ownModel
          expect(after.inputHash).not.toBe(own.inputHash)
          assertSome(A.head(overloads(after)), "declare function plus(a: number, b: number, c: number): number")
        })
      )
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "invalidates a package model when a dual's imported signature example outside src changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const base = "node_modules/@fixture/compiler/base.json"
      const auxiliary = "packages/fixture/auxiliary.ts"
      const source = "packages/fixture/src/Independent.ts"
      const calls =
        "export interface Calls {\n/** Data-first.\n *\n * **Example** (Add)\n * ```ts\n * plus(1,2)\n * ```\n */\n(a:number,b:number):number\n(b:number):(a:number)=>number\n}"
      const fixture = {
        "packages/fixture/package.json": tree["packages/fixture/package.json"],
        "packages/fixture/tsconfig.json": json({ extends: "@fixture/compiler/base.json", include: ["src"] }),
        [base]: json({ compilerOptions }),
        [auxiliary]: calls,
        [source]:
          'import { dual } from "effect/Function"\nimport type {Calls} from "../auxiliary"\nexport const plus: Calls = dual(2,(x:number,y:number)=>x+y)'
      }
      const listing = repoRunLayer(() =>
        Effect.succeed(
          toolAnswer({ code: 0, bytes: new Uint8Array(), stdout: A.join(R.keys(fixture), "\0"), stderr: "" })
        )
      )
      yield* inTree(
        fixture,
        Effect.gen(function* () {
          const repo = yield* Repo
          const repoContext = yield* Layer.build(listing)
          const extractor = yield* Layer.build(DocExtractorLive).pipe(Effect.provideContext(repoContext))
          const run = docsModel({ package: O.some("packages/fixture"), force: false }).pipe(
            Effect.provideContext(Context.merge(repoContext, extractor))
          )
          yield* run
          yield* repo.write(repo.join(repo.root, auxiliary), Str.replace("plus(1,2)", "unrelated(1,2)")(calls))
          const afterSource = yield* run
          expect(A.map(A.take(afterSource, 1), ModelFinding.guards.Written)).toEqual([true])
          yield* repo.write(
            repo.join(repo.root, base),
            json({ compilerOptions: { ...compilerOptions, strict: false } })
          )
          const afterConfig = yield* run
          expect(A.map(A.take(afterConfig, 1), ModelFinding.guards.Written)).toEqual([true])
        })
      )
    })
  )

  it.effect(
    "reads the blocks an installed package writes for the signatures a dual and a member are typed with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const block = ({ form, call }: { readonly form: string; readonly call: string }) =>
        `/**\n * Adds, ${form}.\n *\n * **Example** (Adding ${form})\n *\n * \`\`\`ts\n * declare const adder: Adder\n * ${call}\n * \`\`\`\n */`
      const installed = `export interface Calls {
  ${block({ form: "data-first", call: "adder.plus(1, 2)" })}
  (a: number, b: number): number
  ${block({ form: "data-last", call: "adder.plus(2)(1)" })}
  (b: number): (a: number) => number
}
`
      const source = `import { dual } from "effect/Function"
import type { Calls } from "@fixture/calls"

/**
 * Adds two numbers.
 *
 * @category combinators
 */
export const plus: Calls = dual(2, (a: number, b: number) => a + b)

/**
 * What adds.
 *
 * @category models
 */
export interface Adder {
  /** Adds two numbers. */
  readonly plus: Calls
}

/**
 * The one adder.
 *
 * @category constants
 */
export const adder: Adder = { plus }
`
      yield* inTree(
        {
          ...tree,
          "node_modules/@fixture/calls/package.json": json({ name: "@fixture/calls", types: "index.d.ts" }),
          "node_modules/@fixture/calls/index.d.ts": installed,
          "packages/fixture/src/Plus.ts": source
        },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const extractor = yield* Layer.build(DocExtractorLive)
          yield* docsModel({ package: O.none(), force: false, workspaceInputsOnly: true }).pipe(
            Effect.provideContext(extractor)
          )
          const text = yield* repo.text(repo.join(repo.root, "packages/fixture/.data/docs/model.json"))
          const model = yield* Effect.flatMap(DocModel.FromJson.decodeEffect(text), DocModel.encodeEffect)
          const read = A.filter(model.modules, (module) => Str.endsWith("src/Plus.ts")(module.file))
          expect(A.map(read, (module) => module.diagnostics)).toEqual([[]])
          const plus = A.filter(model.apis, (api) => api.apiName === "plus" && A.isReadonlyArrayNonEmpty(api.overloads))
          expect(
            A.flatMap(plus, (api) =>
              A.map(api.overloads, (overload) => [overload.form, overload.lead, A.length(overload.examples)])
            )
          ).toEqual([
            ["DataFirst", "Adds, data-first.", 1],
            ["DataLast", "Adds, data-last.", 1]
          ])
        })
      )
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "reads each form of export of a fixture package into a model that decodes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const { findings, text, kit } = yield* extracted
      const model = yield* DocModel.FromJson.decodeEffect(text)
      const encoded = yield* DocModel.encodeEffect(model)
      const api = byName(encoded.apis)
      expect(encoded.signatures).toBe("Every")

      expect(A.map(encoded.modules, (module) => module.moduleName)).toEqual([
        "@fixture/docs/Barrel",
        "@fixture/docs/Shapes",
        "@fixture/docs/internal"
      ])
      expect(
        A.map(
          A.filter(encoded.modules, (module) => module.public === true),
          (module) => module.moduleName
        )
      ).toEqual(["@fixture/docs/Barrel", "@fixture/docs/Shapes", "@fixture/docs/internal"])
      expect(
        A.map(
          A.filter(encoded.apis, (record) => record.moduleName === "@fixture/docs/Shapes"),
          (record) => `${record.scope} ${record.bucket ?? "none"} ${record.apiName}`
        )
      ).toEqual([
        "RootDeclaration Type Point",
        "RootDeclaration Value origin",
        "RootDeclaration Value add",
        "RootDeclaration Value Box",
        "Member none Box.width",
        "Member none Box.area",
        "RootDeclaration Type Size",
        "Namespace none Geometry",
        "NamespaceDeclaration Type Geometry.Unit",
        "NamespaceDeclaration Type Geometry.Length",
        "RootDeclaration Type Wide",
        "RootDeclaration Type Bare",
        "RootDeclaration Type OldOptions",
        "Member none OldOptions.size",
        "RootDeclaration Value Hidden",
        "Namespace none Internal"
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
      // An interface's role is generated from its form; the tag as written stays in its tags.
      expect(point.category).toEqual({ role: "models", from: "Generated" })

      // An import alias reaches the declaration it names; a member link reaches the member; a web address and a link
      // in a fence are no links.
      expect(A.map(point.links, (link) => [link.raw, link.resolution])).toEqual([
        [
          "{@link Renamed}",
          Resolved.make({
            apiId: "RootDeclaration:Value:@fixture/docs/internal.Hidden",
            apiFqn: "@fixture/docs/internal.Hidden"
          })
        ],
        [
          "{@link Box.area}",
          Resolved.make({ apiId: "Member:none:@fixture/docs/Shapes.Box.area", apiFqn: "@fixture/docs/Shapes.Box.area" })
        ]
      ])
      expect(A.map(point.see, (see) => A.map(see.links, (link) => link.resolution))).toEqual([
        [
          Resolved.make({
            apiId: "RootDeclaration:Value:@fixture/docs/Shapes.Box",
            apiFqn: "@fixture/docs/Shapes.Box"
          })
        ]
      ])

      // A link to a name nothing declares is listed, with its line.
      expect(api("origin").links[0]?.resolution).toEqual(Unresolved.make({ reason: "NotFound", candidates: [] }))
      expect(A.map(A.drop(findings, 1), (finding) => ModelFinding.modelSentence(finding).text)).toEqual([
        "  link resolves to no record  packages/fixture/src/Shapes.ts:46  {@link Missing}  no record of that name"
      ])

      // A function's overloads are one record with each signature; a re-export is importable from its own module.
      expect(api("add").signature).toBe(
        "declare function add(a: number): (b: number) => number\ndeclare function add(a: number, b: number): number"
      )
      // A link written over two lines reads as on one, and resolves by its name; so does its `@see`. A link through a
      // barrel's re-export reaches the declaration.
      const wide = api("Wide")
      expect(A.map(wide.links, (link) => [link.raw, link.target, link.symbol === null, link.resolution])).toEqual([
        [
          "{@link\nBox.area}",
          "Box.area",
          false,
          Resolved.make({ apiId: "Member:none:@fixture/docs/Shapes.Box.area", apiFqn: "@fixture/docs/Shapes.Box.area" })
        ],
        [
          "{@link Passed}",
          "Passed",
          false,
          Resolved.make({
            apiId: "RootDeclaration:Value:@fixture/docs/internal.Hidden",
            apiFqn: "@fixture/docs/internal.Hidden"
          })
        ]
      ])
      expect(
        A.map(wide.see, (see) => [see.text, A.map(see.links, (link) => [link.raw, link.target, link.resolution])])
      ).toEqual([
        [
          "{@link\nSize} the sizes",
          [
            [
              "{@link\nSize}",
              "Size",
              Resolved.make({
                apiId: "RootDeclaration:Type:@fixture/docs/Shapes.Size",
                apiFqn: "@fixture/docs/Shapes.Size"
              })
            ]
          ]
        ]
      ])

      // A block that opens with a section keeps it; @deprecated and a member's @default are read.
      expect(api("Bare").description).toEqual({
        lead: null,
        whenToUse: null,
        details: "A block that opens with its section.",
        gotchas: null
      })
      expect(api("OldOptions").tags).toEqual({ category: "models", deprecated: "Use Point instead.", default: null })
      expect(api("OldOptions.size").tags).toEqual({ category: null, deprecated: null, default: '"m"' })

      // A block above `export { ... } from` belongs to each name it lists.
      expect(api("Hidden").description.lead).toBe("The hidden value, passed on.")

      // A kit file held by its hash is no module of the model; the kit package's own file is.
      const kitModel = yield* DocModel.FromJson.decodeEffect(kit)
      expect(A.map(kitModel.modules, (module) => module.moduleName)).toEqual(["@fixture/kit/Local"])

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
      ).toEqual([
        "when-to-use-format",
        "see-purpose",
        "url-link",
        "unresolved-link",
        "see-purpose",
        "missing-description"
      ])
    })
  )

  it.effect(
    "keeps the first record of an id that two files share, and every record in the order it was read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/fixture/src/Twin.ts"
      const folder = "packages/fixture/src/Twin/index.ts"
      const model = yield* inTree(
        {
          "packages/fixture/package.json": tree["packages/fixture/package.json"],
          "packages/fixture/tsconfig.json": tree["packages/fixture/tsconfig.json"],
          "tsconfig.base.json": tree["tsconfig.base.json"],
          [file]: "export const zebra = 1\nexport const shared = 1\nexport const apple = 1\n",
          [folder]: "export const mango = 2\nexport const shared = 2\nexport const banana = 2\n"
        },
        Effect.gen(function* () {
          yield* onMain()
          const extractor = yield* Layer.build(DocExtractorLive)
          const docs = Context.get(extractor, DocExtractor)
          const packages = yield* docs.packages
          return yield* docs.model({ packages, generatedAt: O.none() })
        })
      )
      expect(A.map(model.apis, (api) => [api.apiName, api.source.file])).toEqual([
        ["zebra", file],
        ["shared", file],
        ["apple", file],
        ["mango", folder],
        ["banana", folder]
      ])
    })
  )

  it.effect(
    "writes the same bytes again an hour on, does not write a model whose sources are unchanged, and is stale when an extended config or another package changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { again, forced, text, second, afterBase, afterOther, third } = yield* extracted
      expect(A.map(again, ModelFinding.guards.Current)).toEqual([true])
      expect(A.map(A.take(forced, 1), ModelFinding.guards.Written)).toEqual([true])
      expect(second).toBe(text)
      expect(A.map(A.take(afterBase, 1), ModelFinding.guards.Written)).toEqual([true])
      expect(A.map(A.take(afterOther, 1), ModelFinding.guards.Written)).toEqual([true])
      expect(third).not.toBe(text)
    })
  )
})
