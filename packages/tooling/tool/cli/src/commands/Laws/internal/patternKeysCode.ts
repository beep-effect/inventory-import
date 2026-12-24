/**
 * What `laws pattern-keys` (`PatternKeys.check.ts`) reads in one UI package's `exports`, with no file opened: each key
 * against the registry of kinds. A key is kept when it is the manifest's own key, a
 * named exception (`patternKeysExceptions`), a key into the kit's vendored folders (`laws exports` holds those), or the
 * pattern key the registry's maker writes (`patternKey`) for a kind whose `exportedBy` names the package's layer and,
 * for a package with its own row (`libraryOpens`: the kit and the form package), a kind that row names, or a `null`
 * that closes an `internal/` folder (`"./internal/*": null`, one for each such folder).
 * Every other key is one of four: a key that names one file (an exact key, which the law's ledger may list), a pattern
 * of an opened kind with another target, a pattern of no kind the layer opens, or a target that is not one path.
 *
 * **Details**
 *
 * `laws boundaries` reads a domain's and a contract's pattern keys through the same `readPatternKey`, so the two laws
 * never differ on what a kind's key is.
 *
 * decision: 2026-11-29-a-ui-package-exports-one-pattern-key-per-kind
 * decision: 2026-11-30-a-slices-web-package-opens-the-kinds-the-app-reads
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { KindKey, Layer, endingOf, kinds, patternKey } from "../Kinds.schema.ts"
import { isVendoredUi, kitFolder, libraryOpens } from "./uiPackages.ts"

/**
 * What a pattern key is to the registry of kinds
 *
 * **Details**
 *
 * What a key written as a pattern is to the registry: the maker's key for a kind the layer opens, a kind the layer
 * opens with another target, or no kind the layer opens (an unknown kind, a closed one, a folder under a pattern).
 *
 * @see {@link PatternReading.Encoded} for the input alternatives including `Opened.Encoded` and `WrongTarget.Encoded`
 * @category models
 */
export const PatternReading = S.TaggedUnion({
  Opened: { kind: S.String.pipe(S.annotateKey({ description: "The kind the key opens" })) },
  WrongTarget: {
    kind: S.String.pipe(S.annotateKey({ description: "The kind the key names, which the layer opens" })),
    wanted: S.String.pipe(S.annotateKey({ description: "The target the maker writes for it" }))
  },
  NotOpened: {}
}).pipe($I.annotate("PatternReading", { description: "What a pattern key is to the registry of kinds" }))

export type PatternReading = typeof PatternReading.Type

export declare namespace PatternReading {
  /**
   * Narrows `PatternReading` to records whose `_tag` is `"Opened"`. Read the decoded payload from `kind`.
   *
   * @category models
   */
  export type Opened = Extract<PatternReading, { readonly _tag: "Opened" }>
  /**
   * The wire representation of the `Opened` case of `PatternReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Opened {
    /**
     * The `Opened` case of `PatternReading` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Opened"
      readonly kind: string
    }
  }
  /**
   * Narrows `PatternReading` to records whose `_tag` is `"WrongTarget"`.
   *
   * @category models
   */
  export type WrongTarget = Extract<PatternReading, { readonly _tag: "WrongTarget" }>
  /**
   * The wire representation of the `WrongTarget` case of `PatternReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongTarget {
    /**
     * The `WrongTarget` case of `PatternReading` in its serialized form, with `wanted`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongTarget"
      readonly kind: string
      readonly wanted: string
    }
  }
  /**
   * Narrows `PatternReading` to records whose `_tag` is `"NotOpened"`.
   *
   * @category models
   */
  export type NotOpened = Extract<PatternReading, { readonly _tag: "NotOpened" }>
  /**
   * The wire representation of the `NotOpened` case of `PatternReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOpened {
    /**
     * The `NotOpened` case of `PatternReading` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOpened"
    }
  }
  /**
   * The encoded form accepted by the `PatternReading` schema.
   *
   * @see {@link PatternReading} for the schema that distinguishes the cases including `Opened.Encoded` and `WrongTarget.Encoded`
   * @category models
   */
  export type Encoded = Opened.Encoded | WrongTarget.Encoded | NotOpened.Encoded
}

/** The kind a key of the form `./*.<kind>` names; none for any other form. */
const kindOfKey = (key: string): O.Option<string> => KindKey.decodeOption(key)

/**
 * What a pattern key of a package of layer `layer` is to the registry: `Opened` only when the key is `./*.<kind>`,
 * the kind's `exportedBy` names the layer, and the target is the one `patternKey` writes.
 *
 * **Example** (Opening a component pattern in a web package)
 *
 * ```ts
 * import { PatternReading, readPatternKey } from "./patternKeysCode.ts"
 *
 * const pattern = readPatternKey({ key: "./*.component", target: "./src/*.component.tsx", layer: "web" })
 * pattern // => PatternReading.cases.Opened.make({ kind: "component" })
 * ```
 *
 * @category converting
 */
export const readPatternKey = ({
  key,
  target,
  layer
}: {
  readonly key: string
  readonly target: unknown
  readonly layer: Layer
}): PatternReading =>
  kindOfKey(key).pipe(
    O.filter((kind) => O.exists(R.get(kinds, kind), (registered) => A.contains(registered.exportedBy, layer))),
    O.match({
      onNone: () => PatternReading.cases.NotOpened.make({}),
      onSome: (kind) => {
        const wanted = patternKey(kind)[1]
        return target === wanted
          ? PatternReading.cases.Opened.make({ kind })
          : PatternReading.cases.WrongTarget.make({ kind, wanted })
      }
    })
  )

/**
 * An export key of a UI package that names one file and is kept by a decision
 *
 * **Details**
 *
 * A key a UI package keeps although it names one file and opens no kind, by the decision that names it: the kit's
 * stylesheets and its test helper, catalog-web's test fixtures, and review's fixtures. The key and its target are both held: a key re-pointed is no
 * longer the exception.
 *
 * decision: 2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay
 *
 * @see {@link PatternKeysException.Encoded} for fields such as `dir` and `key`
 * @category models
 */
export class PatternKeysException extends S.Opaque<PatternKeysException, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root" })),
    key: S.String.pipe(S.annotateKey({ description: "The export key" })),
    target: S.String.pipe(S.annotateKey({ description: "Its target, as package.json writes it" })),
    why: S.String.pipe(S.annotateKey({ description: "Why it is kept, in a few words" }))
  }).pipe(
    $I.annotate("PatternKeysException", {
      description: "An export key of a UI package that names one file and is kept by a decision"
    })
  )
) {}

export declare namespace PatternKeysException {
  /**
   * The encoded value of `PatternKeysException`, written out.
   *
   * @see {@link PatternKeysException} for the schema that checks fields such as `dir` and `key`
   * @category models
   */
  export interface Encoded {
    readonly dir: string
    readonly key: string
    readonly target: string
    readonly why: string
  }
}

const stylesheet = "a stylesheet, which is no kind"
const fixture = "a test fixture another package's tests or tools read"

/**
 * The named exceptions: the kit's two stylesheets and its test helper `StorageTwin`, catalog-web's two parity
 * fixtures, which the app's CLI reads, and review's fixtures, which the app's gallery reads. The client's TestWorld
 * key, which catalog-web's tests read, is one too. Adding one is the repository owner's decision.
 *
 * **Details**
 *
 * decision: 2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay
 * decision: 2026-11-30-the-clients-testworld-is-a-named-exception
 *
 * @category constants
 */
export const patternKeysExceptions: ReadonlyArray<PatternKeysException> = [
  PatternKeysException.make({ dir: kitFolder, key: "./theme.css", target: "./src/theme.css", why: stylesheet }),
  PatternKeysException.make({
    dir: kitFolder,
    key: "./utilities.css",
    target: "./src/utilities.css",
    why: stylesheet
  }),
  PatternKeysException.make({
    dir: kitFolder,
    key: "./StorageTwin",
    target: "./test/support/Storage.twin.ts",
    why: "the kit's test helper, read by other packages' tests"
  }),
  PatternKeysException.make({
    dir: "packages/catalog/web",
    key: "./CsvCorpus",
    target: "./test/csvCorpus.ts",
    why: fixture
  }),
  PatternKeysException.make({
    dir: "packages/catalog/web",
    key: "./XlsxParityCases",
    target: "./test/xlsxParityCases.ts",
    why: fixture
  }),
  PatternKeysException.make({
    dir: "packages/client",
    key: "./TestWorld",
    target: "./test/TestWorld.fixture.ts",
    why: fixture
  }),
  PatternKeysException.make({
    dir: "packages/review",
    key: "./fixtures/*",
    target: "./test/fixtures/*.ts",
    why: fixture
  })
]

/**
 * Why a UI package's export key is kept: package.json, a named exception, vendored, or an opened kind
 *
 * **Details**
 *
 * Why a key is kept: the manifest's own key, a named exception, a key into the kit's vendored folders, the pattern key of a
 * kind the layer opens, or a `null` that closes an `internal/` folder.
 *
 * @see {@link KeptAs.Encoded} for the input alternatives including `"PackageJson"` and `"Exception"`
 * @see {@link PatternKeysException} for the exceptions that let a key stay
 * @category models
 */
export const KeptAs = LiteralKit(["PackageJson", "Exception", "Vendored", "Opened", "Denied"]).pipe(
  $I.annotate("KeptAs", {
    description: "Why a UI package's export key is kept: package.json, a named exception, vendored, or an opened kind"
  })
)

export type KeptAs = typeof KeptAs.Type

export declare namespace KeptAs {
  /**
   * The encoded value of `KeptAs`, written out.
   *
   * @see {@link KeptAs} for the schema that distinguishes the cases including `"PackageJson"` and `"Exception"`
   * @category models
   */
  export type Encoded = "PackageJson" | "Exception" | "Vendored" | "Opened" | "Denied"
}

/**
 * What one export key of a UI package is to the law
 *
 * @see {@link KeyReading.Encoded} for the input alternatives including `Kept.Encoded` and `Exact.Encoded`
 * @category models
 */
export const KeyReading = S.TaggedUnion({
  Kept: { as: KeptAs.pipe(S.annotateKey({ description: "Why it is kept" })) },
  Exact: {
    target: S.String.pipe(S.annotateKey({ description: "Its target, as package.json writes it" })),
    file: S.String.pipe(S.annotateKey({ description: "The file it names, from the root: what its ledger line is" }))
  },
  WrongTarget: {
    target: S.String.pipe(S.annotateKey({ description: "Its target, as package.json writes it" })),
    wanted: S.String.pipe(S.annotateKey({ description: "The target the maker writes for its kind" }))
  },
  NotOpened: {},
  NotAPath: {}
}).pipe($I.annotate("KeyReading", { description: "What one export key of a UI package is to the law" }))

export type KeyReading = typeof KeyReading.Type

export declare namespace KeyReading {
  /**
   * Narrows `KeyReading` to records whose `_tag` is `"Kept"`. Read the decoded payload from `as`.
   *
   * @category models
   */
  export type Kept = Extract<KeyReading, { readonly _tag: "Kept" }>
  /**
   * The wire representation of the `Kept` case of `KeyReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Kept {
    /**
     * The `Kept` case of `KeyReading` in its serialized form, with `as`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Kept"
      readonly as: KeptAs.Encoded
    }
  }
  /**
   * Narrows `KeyReading` to records whose `_tag` is `"Exact"`.
   *
   * @category models
   */
  export type Exact = Extract<KeyReading, { readonly _tag: "Exact" }>
  /**
   * The wire representation of the `Exact` case of `KeyReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Exact {
    /**
     * The `Exact` case of `KeyReading` in its serialized form, with `target`, `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Exact"
      readonly target: string
      readonly file: string
    }
  }
  /**
   * Narrows `KeyReading` to records whose `_tag` is `"WrongTarget"`.
   *
   * @category models
   */
  export type WrongTarget = Extract<KeyReading, { readonly _tag: "WrongTarget" }>
  /**
   * The wire representation of the `WrongTarget` case of `KeyReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongTarget {
    /**
     * The `WrongTarget` case of `KeyReading` in its serialized form, with `target`, `wanted`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongTarget"
      readonly target: string
      readonly wanted: string
    }
  }
  /**
   * Narrows `KeyReading` to records whose `_tag` is `"NotOpened"`.
   *
   * @category models
   */
  export type NotOpened = Extract<KeyReading, { readonly _tag: "NotOpened" }>
  /**
   * The wire representation of the `NotOpened` case of `KeyReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOpened {
    /**
     * The `NotOpened` case of `KeyReading` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOpened"
    }
  }
  /**
   * Narrows `KeyReading` to records whose `_tag` is `"NotAPath"`.
   *
   * @category models
   */
  export type NotAPath = Extract<KeyReading, { readonly _tag: "NotAPath" }>
  /**
   * The wire representation of the `NotAPath` case of `KeyReading` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAPath {
    /**
     * The `NotAPath` case of `KeyReading` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAPath"
    }
  }
  /**
   * The encoded form accepted by the `KeyReading` schema.
   *
   * @see {@link KeyReading} for the schema that distinguishes the cases including `Kept.Encoded` and `Exact.Encoded`
   * @category models
   */
  export type Encoded = Kept.Encoded | Exact.Encoded | WrongTarget.Encoded | NotOpened.Encoded | NotAPath.Encoded
}

/**
 * Whether a key closes an `internal/` folder: `./internal/*`, or `./<path>/internal/*` for a nested one, never climbing
 * out with `..`. With a `null` target it is the deny line Effect writes for each `internal/` folder.
 *
 * A null target for `./Review/internal/*` keeps those internal modules private.
 */
const isInternalDeny = (key: string): boolean =>
  Str.startsWith("./")(key) && Str.endsWith("/internal/*")(key) && !Str.includes("..")(key)

/** A folder from the root, with no closing slash. */
const bareFolder = (dir: string): string => (Str.endsWith("/")(dir) ? Str.slice(0, -1)(dir) : dir)

/**
 * The path from the repository root to the file named by a package export.
 *
 * **Example** (The path from the repository root to the file named by a package export)
 *
 * ```ts
 * import { targetFile } from "./patternKeysCode.ts"
 *
 * targetFile({ dir: "example/", target: "./entry" }) // => "example/entry"
 * ```
 *
 * @category getters
 */
export const targetFile = ({ dir, target }: { readonly dir: string; readonly target: string }): string =>
  `${bareFolder(dir)}/${Str.startsWith("./")(target) ? Str.slice(2)(target) : target}`

/** Why a key is kept as it is written, if it is: the manifest's own key, an exception, or a denied internal folder. */
const keptAs = ({
  folder,
  key,
  target
}: {
  readonly folder: string
  readonly key: string
  readonly target: unknown
}): O.Option<KeptAs> => {
  if (key === "./package.json" && target === "./package.json") return O.some(KeptAs.Enum.PackageJson)
  if (
    A.some(
      patternKeysExceptions,
      (exception) => exception.dir === folder && exception.key === key && exception.target === target
    )
  )
    return O.some(KeptAs.Enum.Exception)
  return P.isNull(target) && isInternalDeny(key) ? O.some(KeptAs.Enum.Denied) : O.none()
}

/**
 * What one export key of the UI package in `dir` (from the root), of layer `layer`, is to the law.
 *
 * **Example** (Resolving an exact entry and retaining the internal deny rule)
 *
 * ```ts
 * import { KeyReading, readKey } from "./patternKeysCode.ts"
 *
 * const input = { dir: "example", layer: "web" } as const
 * readKey({ ...input, key: "./Entry", target: "./entry" }) // => KeyReading.cases.Exact.make({ target: "./entry", file: "example/entry" })
 * readKey({ ...input, key: "./Review/internal/*", target: null }) // => KeyReading.cases.Kept.make({ as: "Denied" })
 * ```
 *
 * @category converting
 */
export const readKey = ({
  dir,
  layer,
  key,
  target
}: {
  readonly dir: string
  readonly layer: Layer
  readonly key: string
  readonly target: unknown
}): KeyReading => {
  const folder = bareFolder(dir)
  const kept = keptAs({ folder, key, target })
  if (O.isSome(kept)) return KeyReading.cases.Kept.make({ as: kept.value })
  if (!P.isString(target)) return KeyReading.cases.NotAPath.make({})
  // A target that climbs out (`..`) is never into the vendored folders, whatever folder it passes through.
  if (!Str.includes("..")(target) && isVendoredUi(targetFile({ dir: folder, target })))
    return KeyReading.cases.Kept.make({ as: KeptAs.Enum.Vendored })
  if (!Str.includes("*")(key) && !Str.includes("*")(target))
    return KeyReading.cases.Exact.make({ target, file: targetFile({ dir: folder, target }) })
  return PatternReading.match(readPatternKey({ key, target, layer }), {
    Opened: ({ kind }) =>
      A.contains(openedIn({ dir: folder, layer }), kind)
        ? KeyReading.cases.Kept.make({ as: KeptAs.Enum.Opened })
        : KeyReading.cases.NotOpened.make({}),
    WrongTarget: ({ wanted }) => KeyReading.cases.WrongTarget.make({ target, wanted }),
    NotOpened: () => KeyReading.cases.NotOpened.make({})
  })
}

/**
 * The kinds a layer opens, by name, in the registry's order.
 *
 * **Example** (The kinds a layer opens, by name, in the registry's order)
 *
 * ```ts
 * import { openedBy } from "./patternKeysCode.ts"
 *
 * openedBy("web") // => ["value", "state", "rules", "screen", "atoms", "runtime", "data", "component", "browser"]
 * ```
 *
 * @category getters
 */
export const openedBy = (layer: Layer): ReadonlyArray<string> =>
  A.map(
    A.filter(R.toEntries(kinds), ([, kind]) => A.contains(kind.exportedBy, layer)),
    ([name]) => name
  )

/**
 * The package's own row of kinds (`libraryOpens`), if it has one.
 *
 * **Example** (Resolving the form package’s own export kinds)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ownRow } from "./patternKeysCode.ts"
 *
 * ownRow("packages/foundation/ui-system/form/") // => O.some(["rules", "value", "runtime", "atoms", "browser"])
 * ```
 *
 * @category getters
 */
export const ownRow = (dir: string): O.Option<ReadonlyArray<string>> =>
  O.map(
    A.findFirst(libraryOpens, (row) => row.dir === bareFolder(dir)),
    (row) => row.kinds
  )

/**
 * The kinds the package in `dir`, of layer `layer`, opens, in the registry's order: its layer's, narrowed to its own
 * row where it has one. A row never opens a kind its layer does not.
 *
 * **Example** (Listing public module kinds for a UI library)
 *
 * ```ts
 * import { openedIn } from "./patternKeysCode.ts"
 *
 * openedIn({ dir: "packages/foundation/ui-system/form", layer: "library" }) // => ["value", "rules", "atoms", "runtime", "browser"]
 * ```
 *
 * @category getters
 */
export const openedIn = ({ dir, layer }: { readonly dir: string; readonly layer: Layer }): ReadonlyArray<string> =>
  O.match(ownRow(dir), {
    onNone: () => openedBy(layer),
    onSome: (row) => A.filter(openedBy(layer), (kind) => A.contains(row, kind))
  })

/**
 * Who opens a package's kinds, in words, and where that is written: the package itself by its row of `libraryOpens`,
 * else every package of its layer by the registry's `exportedBy`.
 *
 * **Example** (Identifying the export rules for a web package)
 *
 * ```ts
 * import { openerOf } from "./patternKeysCode.ts"
 *
 * openerOf({ dir: "packages/catalog/web", layer: "web" }) // => { who: "a web package", source: "Kinds.schema.ts, exportedBy" }
 * ```
 *
 * @category getters
 */
export const openerOf = ({
  dir,
  layer
}: {
  readonly dir: string
  readonly layer: Layer
}): { readonly who: string; readonly source: string } =>
  O.isSome(ownRow(dir))
    ? { who: "this package", source: "its row of libraryOpens, uiPackages.ts" }
    : { who: `a ${layer} package`, source: "Kinds.schema.ts, exportedBy" }

/**
 * What to write instead of an exact key whose target is `target`, in the package in `dir`, of layer `layer`: the
 * pattern key of the kind its ending names when the package opens it; otherwise why no key may name it.
 *
 * **Example** (Suggesting the export key for an atoms file)
 *
 * ```ts
 * import { exactAdvice } from "./patternKeysCode.ts"
 *
 * exactAdvice({ target: "./src/Example.atoms.ts", dir: "example", layer: "web" }) // => 'write the kind\'s one key, "./*.atoms": "./src/*.atoms.ts", and import the file by its path under src'
 * ```
 *
 * @category formatting
 */
export const exactAdvice = ({
  target,
  dir,
  layer
}: {
  readonly target: string
  readonly dir: string
  readonly layer: Layer
}): string => {
  const opened = openedIn({ dir, layer })
  const { who, source } = openerOf({ dir, layer })
  if (A.isReadonlyArrayEmpty(opened))
    return `the ${layer} layer opens no kind (Kinds.schema.ts, exportedBy): add no key, and import the file inside the package`
  return O.match(endingOf(target), {
    onNone: () =>
      `the file has no kind's ending: give it the ending of a kind ${who} opens (${A.join(opened, ", ")}), and that kind's pattern key reaches it`,
    onSome: (ending) =>
      A.contains(opened, ending)
        ? `write the kind's one key, "${patternKey(ending)[0]}": "${patternKey(ending)[1]}", and import the file by its path under src`
        : `${who} does not open a .${ending} file (${source}): move what other packages read into a kind it opens (${A.join(opened, ", ")}), or keep it inside the package`
  })
}

/**
 * The line of `text` (a `package.json`) that writes the key `key`, counted from 1; 0 when no line does.
 *
 * @category getters
 */
export const keyLine: {
  /**
   * Data-last. Reporting an absent package export.
   *
   * **Example** (Reporting an absent package export)
   *
   * ```ts
   * import { keyLine } from "./patternKeysCode.ts"
   *
   * keyLine("./Other")("{}") // => 0
   * ```
   */
  (key: string): (text: string) => number
  /**
   * Data-first. Locating an export key in a manifest.
   *
   * **Example** (Locating an export key in a manifest)
   *
   * ```ts
   * import { keyLine } from "./patternKeysCode.ts"
   *
   * keyLine('{\n  "exports": {\n    "./A": "./src/A.ts"\n  }\n}', "./A") // => 3
   * ```
   */
  (text: string, key: string): number
} = dual(2, (text: string, key: string): number =>
  O.match(
    A.findFirstIndex(Str.split("\n")(text), (line) => Str.startsWith(`"${key}":`)(Str.trim(line))),
    { onNone: () => 0, onSome: (index) => index + 1 }
  )
)
