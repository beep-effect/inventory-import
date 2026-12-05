/**
 * A design-system package's exact exports, held to account (decision "ui-packages brief", (b)). Run from the
 * package's folder. Every file under `src/components` and `src/hooks` has exactly one export entry, and every entry
 * names a file that exists, so a component the shadcn CLI adds cannot be forgotten and no entry points at nothing.
 * A key into the vendored folders is exact: no wildcard. The kit's house files export the other way, one pattern key
 * for each kind the kit opens (the kit's house files get pattern keys, the vendored files stay), held by
 * `laws pattern-keys`, so a wildcard whose target is outside the vendored folders is that law's and not refused here;
 * a domain and a contract are `laws boundaries`' (decision 25b). This law is run for
 * `packages/foundation/ui-system/ui` only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { kitVendored } from "./internal/uiPackages.ts"

/**
 * Exact exports, or a refusal and each problem with them
 *
 * **Details**
 *
 * What `laws exports` finds: the package's exports are exact, or it is refused and each problem follows.
 *
 * @category models
 */
export const ExportsFinding = S.TaggedUnion({
  Exact: {
    name: S.String.pipe(S.annotateKey({ description: "The package's name" })),
    entries: S.Int.pipe(S.annotateKey({ description: "How many export entries it has" }))
  },
  Refused: { name: S.String.pipe(S.annotateKey({ description: "The package's name" })) },
  Wildcard: { key: S.String.pipe(S.annotateKey({ description: "The export entry that has a wildcard" })) },
  NamesNoFile: { key: S.String.pipe(S.annotateKey({ description: "The export entry whose target is no file" })) },
  Unlisted: {
    file: S.String.pipe(S.annotateKey({ description: "A component or hook with no export entry, from the package" }))
  }
}).pipe(
  $I.annotate("ExportsFinding", { description: "Exact exports, or a refusal and each problem with them" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    exportsSentence: schema.match({
      Exact: ({ name, entries }) => out(`check-exports OK  ${name}: ${entries} exact entries`),
      Refused: ({ name }) => err(`check-exports FAIL  ${name}`),
      Wildcard: ({ key }) => err(`  ${key}: a wildcard export`),
      NamesNoFile: ({ key }) => err(`  ${key}: names no file`),
      Unlisted: ({ file }) => err(`  ${file}: no export entry`)
    })
  }))
)

export type ExportsFinding = typeof ExportsFinding.Type

export declare namespace ExportsFinding {
  /**
   * Narrows `ExportsFinding` to records whose `_tag` is `"Exact"`.
   *
   * @category models
   */
  export type Exact = Extract<ExportsFinding, { readonly _tag: "Exact" }>
  /**
   * The wire representation of the `Exact` case of `ExportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Exact {
    /**
     * The `Exact` case of `ExportsFinding` in its serialized form, with `name`, `entries`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Exact"
      readonly name: string
      readonly entries: number
    }
  }
  /**
   * Narrows `ExportsFinding` to records whose `_tag` is `"Refused"`. Read the decoded payload from `name`.
   *
   * @category models
   */
  export type Refused = Extract<ExportsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `ExportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `ExportsFinding` in its serialized form, with `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly name: string
    }
  }
  /**
   * Narrows `ExportsFinding` to records whose `_tag` is `"Wildcard"`. Read the decoded payload from `key`.
   *
   * @category models
   */
  export type Wildcard = Extract<ExportsFinding, { readonly _tag: "Wildcard" }>
  /**
   * The wire representation of the `Wildcard` case of `ExportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wildcard {
    /**
     * The `Wildcard` case of `ExportsFinding` in its serialized form, with `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Wildcard"
      readonly key: string
    }
  }
  /**
   * Narrows `ExportsFinding` to records whose `_tag` is `"NamesNoFile"`. Read the decoded payload from `key`.
   *
   * @category models
   */
  export type NamesNoFile = Extract<ExportsFinding, { readonly _tag: "NamesNoFile" }>
  /**
   * The wire representation of the `NamesNoFile` case of `ExportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NamesNoFile {
    /**
     * The `NamesNoFile` case of `ExportsFinding` in its serialized form, with `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NamesNoFile"
      readonly key: string
    }
  }
  /**
   * Narrows `ExportsFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Unlisted = Extract<ExportsFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `ExportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `ExportsFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly file: string
    }
  }
  /**
   * The encoded form accepted by the `ExportsFinding` schema.
   *
   * @category models
   */
  export type Encoded = Exact.Encoded | Refused.Encoded | Wildcard.Encoded | NamesNoFile.Encoded | Unlisted.Encoded
}

/** Whether a target, from the package's folder, is in a vendored folder: `./src/components/button.tsx`. */
const intoVendored = (target: string): boolean =>
  A.some(kitVendored, (folder) => Str.startsWith(`./${folder}/`)(target) || Str.startsWith(`${folder}/`)(target))

/**
 * Checks the `package.json` of the folder the command was started in.
 *
 * @category programs
 */
export const exactExports = Effect.fn("Exports.exactExports")(function* (): Effect.fn.Return<
  ReadonlyArray<ExportsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const root = repo.cwd
  const manifest = yield* repo.json(Manifest)(repo.join(root, "package.json"))
  const entries = R.toEntries(manifest.exports)
  const wrong = yield* Effect.forEach(
    entries,
    Effect.fnUntraced(function* ([key, target]): Effect.fn.Return<ReadonlyArray<ExportsFinding>, RepoError> {
      // A wildcard key with a null target opens nothing: it denies a folder, as `"./internal/*": null` does.
      if (Str.includes("*")(key) && P.isNull(target)) return A.empty<ExportsFinding>()
      if (Str.includes("*")(key) || Str.includes("*")(String(target)))
        return !P.isString(target) || intoVendored(target)
          ? A.of<ExportsFinding>(ExportsFinding.cases.Wildcard.make({ key }))
          : A.empty<ExportsFinding>()
      if (!P.isString(target) || !(yield* repo.exists(repo.join(root, target))))
        return A.of<ExportsFinding>(ExportsFinding.cases.NamesNoFile.make({ key }))
      return A.empty<ExportsFinding>()
    }),
    { concurrency: 1 }
  )
  const targets = A.map(entries, ([, target]) => repo.join(root, String(target)))
  const unlisted = yield* Effect.forEach(
    kitVendored,
    (folder) =>
      repo
        .files(repo.join(root, folder))
        .pipe(
          Effect.map((files) =>
            A.flatMap(files, (file) =>
              A.contains(targets, file)
                ? A.empty<ExportsFinding>()
                : A.of<ExportsFinding>(ExportsFinding.cases.Unlisted.make({ file: repo.relative(file, root) }))
            )
          )
        ),
    { concurrency: 1 }
  )
  const problems = A.appendAll(A.flatten(wrong), A.flatten(unlisted))
  const name = O.getOrElse(manifest.name, () => "undefined")
  return A.isArrayNonEmpty(problems)
    ? A.prepend<ExportsFinding, ExportsFinding>(problems, ExportsFinding.cases.Refused.make({ name }))
    : A.of<ExportsFinding>(ExportsFinding.cases.Exact.make({ name, entries: entries.length }))
})
