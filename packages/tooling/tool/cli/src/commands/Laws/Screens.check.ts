/**
 * Checks that Tailwind can find classes used by every screen package the app declares as a dependency.
 * A package qualifies when its source contains a TSX file. Its source directory must appear in the development
 * stylesheet's `@source` directives, and its package directory must appear under its name in `screenPackages`
 * for the production build. Production narrows the scan to files reachable from the entry. Missing a package
 * can leave a screen's text intact while the styles used only by that screen disappear.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Every package with screens in both lists, or what is missing
 *
 * **Details**
 *
 * What `laws screens` finds: every package with screens in both lists, or a refusal and each thing missing.
 *
 * @see {@link ScreensFinding.Encoded} for the input alternatives including `Listed.Encoded` and `Refused.Encoded`
 * @category models
 */
export const ScreensFinding = S.TaggedUnion({
  Listed: {
    names: S.Array(S.String).pipe(S.annotateKey({ description: "The packages with screens, each in both lists" }))
  },
  Refused: {},
  NoBlock: {},
  NoSource: {
    name: S.String.pipe(S.annotateKey({ description: "The package with screens" })),
    where: S.String.pipe(S.annotateKey({ description: "Its folder, from the root" })),
    add: S.String.pipe(S.annotateKey({ description: "The path the missing @source line names" }))
  },
  NotListed: {
    name: S.String.pipe(S.annotateKey({ description: "The package with screens" })),
    where: S.String.pipe(S.annotateKey({ description: "Its folder, from the root" }))
  },
  NoPackage: {
    name: S.String.pipe(S.annotateKey({ description: "The name screenPackages lists" })),
    where: S.String.pipe(S.annotateKey({ description: "The folder it points at, which holds no package" }))
  },
  NoFolder: {
    where: S.String.pipe(S.annotateKey({ description: "The folder an @source line names, which does not exist" }))
  }
}).pipe(
  $I.annotate("ScreensFinding", { description: "Every package with screens in both lists, or what is missing" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    screensSentence: schema.match({
      Listed: ({ names }) =>
        out(`check-screens OK  ${names.length} packages with screens, each in both lists: ${A.join(names, ", ")}`),
      Refused: () => err("check-screens FAIL"),
      NoBlock: () => err("  apps/inventory/vite.config.ts has no `const screenPackages = { ... }` to read"),
      NoSource: ({ name, where, add }) =>
        err(
          `  ${name} has screens (${where}/src) and no \`@source\` line in apps/inventory/src/web/index.css: add @source "${add}";`
        ),
      NotListed: ({ name, where }) =>
        err(
          `  ${name} has screens and is not in \`screenPackages\` in apps/inventory/vite.config.ts with its folder (${where}): the production stylesheet would lack its classes`
        ),
      NoPackage: ({ name, where }) => err(`  screenPackages names ${name} at ${where}, which is no package`),
      NoFolder: ({ where }) => err(`  index.css names the source ${where}, which does not exist`)
    })
  }))
)

export type ScreensFinding = typeof ScreensFinding.Type

export declare namespace ScreensFinding {
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"Listed"`. Read the decoded payload from `names`.
   *
   * @category models
   */
  export type Listed = Extract<ScreensFinding, { readonly _tag: "Listed" }>
  /**
   * The wire representation of the `Listed` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Listed {
    /**
     * The `Listed` case of `ScreensFinding` in its serialized form, with `names`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Listed"
      readonly names: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<ScreensFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `ScreensFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"NoBlock"`.
   *
   * @category models
   */
  export type NoBlock = Extract<ScreensFinding, { readonly _tag: "NoBlock" }>
  /**
   * The wire representation of the `NoBlock` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoBlock {
    /**
     * The `NoBlock` case of `ScreensFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoBlock"
    }
  }
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"NoSource"`.
   *
   * @category models
   */
  export type NoSource = Extract<ScreensFinding, { readonly _tag: "NoSource" }>
  /**
   * The wire representation of the `NoSource` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoSource {
    /**
     * The `NoSource` case of `ScreensFinding` in its serialized form, with `name`, `where`, `add`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoSource"
      readonly name: string
      readonly where: string
      readonly add: string
    }
  }
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"NotListed"`.
   *
   * @category models
   */
  export type NotListed = Extract<ScreensFinding, { readonly _tag: "NotListed" }>
  /**
   * The wire representation of the `NotListed` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotListed {
    /**
     * The `NotListed` case of `ScreensFinding` in its serialized form, with `name`, `where`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotListed"
      readonly name: string
      readonly where: string
    }
  }
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"NoPackage"`.
   *
   * @category models
   */
  export type NoPackage = Extract<ScreensFinding, { readonly _tag: "NoPackage" }>
  /**
   * The wire representation of the `NoPackage` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoPackage {
    /**
     * The `NoPackage` case of `ScreensFinding` in its serialized form, with `name`, `where`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoPackage"
      readonly name: string
      readonly where: string
    }
  }
  /**
   * Narrows `ScreensFinding` to records whose `_tag` is `"NoFolder"`. Read the decoded payload from `where`.
   *
   * @category models
   */
  export type NoFolder = Extract<ScreensFinding, { readonly _tag: "NoFolder" }>
  /**
   * The wire representation of the `NoFolder` case of `ScreensFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoFolder {
    /**
     * The `NoFolder` case of `ScreensFinding` in its serialized form, with `where`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoFolder"
      readonly where: string
    }
  }
  /**
   * The encoded form accepted by the `ScreensFinding` schema.
   *
   * @see {@link ScreensFinding} for the schema that distinguishes the cases including `Listed.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded =
    | Listed.Encoded
    | Refused.Encoded
    | NoBlock.Encoded
    | NoSource.Encoded
    | NotListed.Encoded
    | NoPackage.Encoded
    | NoFolder.Encoded
}

/**
 * Compares the packages with screens against both lists.
 *
 * @category programs
 */
export const screens = Effect.fn("Screens.screens")(function* (): Effect.fn.Return<
  ReadonlyArray<ScreensFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const app = repo.join(repo.root, "apps", "inventory")
  const css = repo.join(app, "src", "web", "index.css")
  const vite = repo.join(app, "vite.config.ts")

  const all = yield* repo.workspaces
  const packagesDir = repo.join(repo.root, "packages")
  const workspaces = A.filter(all, (workspace) => Str.startsWith(`${packagesDir}/`)(workspace.dir))
  const appPackage = yield* repo.json(Manifest)(repo.join(app, "package.json"))
  const declared = R.keys(R.union(appPackage.dependencies, appPackage.devDependencies, (_, next) => next))
  const withScreens = yield* Effect.filter(
    A.filter(workspaces, (workspace) => O.exists(workspace.manifest.name, (name) => A.contains(declared, name))),
    (workspace) =>
      repo.files(repo.join(workspace.dir, "src")).pipe(Effect.map(A.some((file) => Str.endsWith(".tsx")(file)))),
    { concurrency: 1 }
  )

  // Tailwind resolves each source directory relative to the stylesheet.
  const cssText = yield* repo.text(css)
  const sources = A.dedupe(
    A.map(A.fromIterable(Str.matchAll(/^@source "([^"]+)";/gm)(cssText)), (match) =>
      repo.resolve(repo.dirname(css), match[1] ?? "")
    )
  )
  // Vite resolves each package directory relative to the configuration module.
  const viteText = yield* repo.text(vite)
  const block = O.fromNullishOr(/const screenPackages = \{([\s\S]*?)\n\}/.exec(viteText))
  const listed = block.pipe(
    O.match({
      onNone: () => R.empty<string, string>(),
      onSome: (found) =>
        R.fromIterableWith(
          A.fromIterable(
            Str.matchAll(/"([^"]+)":\s*fileURLToPath\(new URL\("([^"]+)", import\.meta\.url\)\)/g)(found[1] ?? "")
          ),
          (match) => [match[1] ?? "", repo.resolve(repo.dirname(vite), match[2] ?? "")] as const
        )
    })
  )

  const missingBlock = O.isNone(block)
    ? A.of<ScreensFinding>(ScreensFinding.cases.NoBlock.make({}))
    : A.empty<ScreensFinding>()
  const perPackage = A.flatMap(withScreens, (workspace) => {
    const name = O.getOrElse(workspace.manifest.name, () => "undefined")
    const where = repo.relative(workspace.dir, repo.root)
    const src = repo.join(workspace.dir, "src")
    const noSource = A.contains(sources, src)
      ? A.empty<ScreensFinding>()
      : A.of<ScreensFinding>(
          ScreensFinding.cases.NoSource.make({ name, where, add: repo.relative(src, repo.dirname(css)) })
        )
    const notListed = O.contains(R.get(listed, name), workspace.dir)
      ? A.empty<ScreensFinding>()
      : A.of<ScreensFinding>(ScreensFinding.cases.NotListed.make({ name, where }))
    return A.appendAll(noSource, notListed)
  })
  const noPackage = yield* Effect.forEach(
    R.toEntries(listed),
    ([name, dir]) =>
      repo
        .exists(repo.join(dir, "package.json"))
        .pipe(
          Effect.map((present) =>
            present
              ? A.empty<ScreensFinding>()
              : A.of<ScreensFinding>(
                  ScreensFinding.cases.NoPackage.make({ name, where: repo.relative(dir, repo.root) })
                )
          )
        ),
    { concurrency: 1 }
  )
  const noSourceFolder = yield* Effect.forEach(
    A.filter(sources, (dir) => Str.startsWith(packagesDir)(dir)),
    (dir) =>
      repo
        .exists(dir)
        .pipe(
          Effect.map((present) =>
            present
              ? A.empty<ScreensFinding>()
              : A.of<ScreensFinding>(ScreensFinding.cases.NoFolder.make({ where: repo.relative(dir, repo.root) }))
          )
        ),
    { concurrency: 1 }
  )
  const problems = A.appendAll(
    A.appendAll(missingBlock, perPackage),
    A.appendAll(A.flatten(noPackage), A.flatten(noSourceFolder))
  )
  return A.isArrayNonEmpty(problems)
    ? A.prepend<ScreensFinding, ScreensFinding>(problems, ScreensFinding.cases.Refused.make({}))
    : A.of<ScreensFinding>(
        ScreensFinding.cases.Listed.make({
          names: A.map(withScreens, (workspace) => O.getOrElse(workspace.manifest.name, () => "undefined"))
        })
      )
})
