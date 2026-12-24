/**
 * The pure parts of `beep vendor alchemy`, each word for word and byte for byte as the Python script they replaced
 * had them: which sibling a package names by the registry's address, the one edit a kept manifest gets, the file each
 * package is kept as, the `overrides` block and the version the root and each workspace ask for, the lockfile's hash
 * of each file, the README's part that names the pin, and every problem the check finds, in the script's order and
 * sentences.
 *
 * **Details**
 *
 * Python's own printing is kept where the script's text came from it: `json.dumps` escapes every character outside
 * printable ASCII (`pythonJson`), `repr` quotes a text in single quotes and prints a missing value as `None`
 * (`pythonRepr`), and `.1f` rounds an exact half to even (`size`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { PatchKey } from "../Patches/Patches.schema.ts"
import type { Pin, PinnedPackage } from "./Alchemy.schema.ts"
import { CommitSha, PinnedSpec, PullRequestNumber, RegistryAddress } from "./Alchemy.schema.ts"

/**
 * The registry the library builds every commit of its `main` and of its pull requests to.
 *
 * @category constants
 */
export const registry = "https://pkg.alchemy.run"

/**
 * Its host, which no install may ask for.
 *
 * @category constants
 */
export const registryHost = "pkg.alchemy.run"

/**
 * The library, whose `main` or pull request a move reads.
 *
 * @category constants
 */
export const library = "https://github.com/alchemy-run/alchemy"

/**
 * The packages a move starts from; every package they need comes with them. Why each is one is in the script's
 * comment in the vendored package documentation.
 *
 * @category constants
 */
export const roots: ReadonlyArray<string> = [
  "alchemy",
  "@alchemy.run/domain",
  "@alchemy.run/cloudflare",
  "@alchemy.run/git",
  // Git exports its S3 store from the root, so its declarations need AWS even though the peer is optional.
  "@alchemy.run/aws",
  "@alchemy.run/github",
  "@alchemy.run/1password",
  "@alchemy.run/better-auth",
  "@alchemy.run/neon",
  "@alchemy.run/ontology",
  "@alchemy.run/stripe"
]

/**
 * The keys of a manifest that name what a package depends on.
 *
 * @category constants
 */
export const dependencyKeys: ReadonlyArray<string> = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies"
]

/**
 * The folder the files are kept in, from the root.
 *
 * @category constants
 */
export const vendorFolder = "vendor/alchemy"

export type PinTarget = Data.TaggedEnum<{
  readonly Main: {}
  readonly Commit: { readonly commit: CommitSha }
  readonly PullRequest: { readonly number: PullRequestNumber; readonly commit: O.Option<CommitSha> }
}>

/**
 * What a move is asked to pin, read from its argument: the head of `main`, a commit, or a pull request's commit (its
 * head, or the commit named after it), with its constructors and matchers. The registry's own spelling names a pull
 * request: `pr:3873`, `pr:3873:62821d8`.
 *
 * @category models
 */
export const PinTarget = Data.taggedEnum<PinTarget>()

const pullRequestTarget = /^pr:(\d+)(?::([0-9a-f]{7,40}))?$/

/**
 * What a move's argument asks for, or the sentence that says why it asks for nothing.
 *
 * **Example** (Reading a move's argument)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { pinTarget } from "./AlchemyPin.rules.ts"
 *
 * Result.isSuccess(pinTarget("main")) // => true
 * Result.isSuccess(pinTarget("62821d8")) // => true
 * Result.isSuccess(pinTarget("pr:3873")) // => true
 * Result.isSuccess(pinTarget("pr:3873:62821d8")) // => true
 * Result.isFailure(pinTarget("pr:0")) // => true
 * Result.isFailure(pinTarget("62821")) // => true
 * ```
 *
 * @category converting
 */
export const pinTarget = (asked: string): Result.Result<PinTarget, string> => {
  const refused = Result.fail(
    `${pythonRepr(asked)} is not a commit: give at least its first seven characters, "main", or a pull request as pr:<number> or pr:<number>:<commit>`
  )
  if (asked === "main") return Result.succeed(PinTarget.Main())
  if (CommitSha.is(asked)) return Result.succeed(PinTarget.Commit({ commit: asked }))
  const found = pullRequestTarget.exec(asked)
  if (found === null) return refused
  return O.match(PullRequestNumber.decodeOption(Number(found[1])), {
    onNone: () => refused,
    onSome: (number) =>
      Result.succeed(PinTarget.PullRequest({ number, commit: O.filter(O.fromUndefinedOr(found[2]), CommitSha.is) }))
  })
}

/** JSON text, read into whatever it holds. */

/**
 * `text` with each match of a global `pattern` replaced by what `by` makes of it.
 *
 * Wrapping each digit of `a1b2` in angle brackets produces `a<1>b<2>`.
 */
const replacedEach = ({
  text,
  pattern,
  by
}: {
  readonly text: string
  readonly pattern: RegExp
  readonly by: (found: RegExpMatchArray) => string
}): string => {
  const found = A.fromIterable(Str.matchAll(pattern)(text))
  const end = A.reduce(found, { text: "", at: 0 }, (done, match) => ({
    text: `${done.text}${Str.slice(done.at, match.index)(text)}${by(match)}`,
    at: (match.index ?? 0) + match[0].length
  }))
  return `${end.text}${Str.slice(end.at)(text)}`
}

/**
 * The SHA-256 an address of the registry names, when the text is one.
 *
 * **Example** (Reading the hash from a registry archive address)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { addressSha256 } from "./AlchemyPin.rules.ts"
 *
 * const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
 * addressSha256(`https://pkg.alchemy.run/alchemy/-/${hash}.tgz`) // => O.some(hash)
 * ```
 *
 * @category getters
 */
export const addressSha256 = (spec: unknown): O.Option<string> =>
  O.map(RegistryAddress.decodeUnknownOption(spec), (file) => file.sha256)

/**
 * Whether a version asked for is a pinned one, `<version>-<seven hex>`.
 *
 * @category predicates
 */
export const isPinnedSpec = PinnedSpec.is

/**
 * A manifest's map under one key, as its entries in order; nothing when it has none or it is not a map.
 *
 * @category getters
 */
export const entriesOf: {
  /**
   * Data-last. Ignoring a non-object dependency field.
   *
   * **Example** (Ignoring a non-object dependency field)
   *
   * ```ts
   * import { entriesOf } from "./AlchemyPin.rules.ts"
   *
   * entriesOf("dependencies")({ dependencies: false }) // => []
   * ```
   */
  (key: string): (manifest: unknown) => ReadonlyArray<readonly [string, unknown]>
  /**
   * Data-first. Reading the pinned dependency entries.
   *
   * **Example** (Reading the pinned dependency entries)
   *
   * ```ts
   * import { entriesOf } from "./AlchemyPin.rules.ts"
   *
   * entriesOf({ dependencies: { alchemy: "1.0" } }, "dependencies") // => [["alchemy", "1.0"]]
   * ```
   */
  (manifest: unknown, key: string): ReadonlyArray<readonly [string, unknown]>
} = dual(2, (manifest: unknown, key: string): ReadonlyArray<readonly [string, unknown]> => {
  const field = P.isObject(manifest) ? manifest[key] : undefined
  return P.isObject(field) ? R.toEntries(field) : []
})

/**
 * The siblings an install fetches: its dependencies, and its peers that are not optional, each named by the
 * registry's address.
 *
 * **Example** (Ignoring dependencies outside the Alchemy package family)
 *
 * ```ts
 * import { needs } from "./AlchemyPin.rules.ts"
 *
 * needs({ dependencies: { a: "^1" } }) // => []
 * ```
 *
 * @category getters
 */
export const needs = (manifest: unknown): ReadonlyArray<readonly [string, string]> => {
  const optional = A.filterMap(entriesOf(manifest, "peerDependenciesMeta"), ([name, meta]) =>
    P.isObject(meta) && Boolean(meta["optional"]) ? Result.succeed(name) : Result.failVoid
  )
  const peers = A.filter(entriesOf(manifest, "peerDependencies"), ([name]) => !A.contains(optional, name))
  const found = R.fromEntries([...entriesOf(manifest, "dependencies"), ...peers])
  return A.filterMap(R.toEntries(found), ([name, spec]) =>
    P.isString(spec) && O.isSome(addressSha256(spec)) ? Result.succeed([name, spec] as const) : Result.failVoid
  )
}

/**
 * The file a package is kept as: its name without the leading `@`, `/` as `-`, then the commit.
 *
 * **Example** (Naming the archive for a pinned Alchemy commit)
 *
 * ```ts
 * import { pinnedFile } from "./AlchemyPin.rules.ts"
 *
 * pinnedFile("@alchemy.run/domain", "449ba5c") // => "alchemy.run-domain-449ba5c.tgz"
 * ```
 *
 * @category formatting
 */
export const pinnedFile: {
  /**
   * Data-last. Reusing the revision for another package.
   *
   * **Example** (Reusing the revision for another package)
   *
   * ```ts
   * import { pinnedFile } from "./AlchemyPin.rules.ts"
   *
   * pinnedFile("abc123")("alchemy") // => "alchemy-abc123.tgz"
   * ```
   */
  (commit: string): (name: string) => string
  /**
   * Data-first. Naming a scoped package archive.
   *
   * **Example** (Naming a scoped package archive)
   *
   * ```ts
   * import { pinnedFile } from "./AlchemyPin.rules.ts"
   *
   * pinnedFile("@alchemy/core", "abc123") // => "alchemy-core-abc123.tgz"
   * ```
   */
  (name: string, commit: string): string
} = dual(
  2,
  (name: string, commit: string): string => `${Str.replace(/\//g, "-")(Str.replace(/^@+/, "")(name))}-${commit}.tgz`
)

/**
 * A value as Python's `json.dumps` writes it (with `indent`, as `json.dumps(value, indent=2)`): what
 * `JSON.stringify` writes, with every code unit from U+007F up written as `\uXXXX` in lower case.
 *
 * **Example** (Escaping non-ASCII text for Python JSON)
 *
 * ```ts
 * import { pythonJson } from "./AlchemyPin.rules.ts"
 *
 * pythonJson({ value: "é" }) // => "\"\\u00e9\""
 * ```
 *
 * @category formatting
 */
export const pythonJson = ({ value, indent }: { readonly value: unknown; readonly indent?: number }): string =>
  S.encodeUnknownOption(S.fromJsonString(S.Unknown, { space: indent }))(value).pipe(
    O.getOrElse(() => "null"),
    Str.split(""),
    A.map((unit) =>
      unit >= "" ? `\\u${Str.padStart(4, "0")(O.getOrElse(Str.charCodeAt(0)(unit), () => 0).toString(16))}` : unit
    ),
    A.join("")
  )

/** Escapes a control character not covered by Python’s named escapes. */
const pythonPrintable = (char: string): string => {
  const code = O.getOrElse(Str.codePointAt(0)(char), () => 0)
  return code < 0x20 || Num.between(code, { minimum: 0x7f, maximum: 0xa0 })
    ? `\\x${Str.padStart(2, "0")(code.toString(16))}`
    : char
}

/** Text as Python's `repr` writes it: in single quotes unless it holds one and no double quote, the rest escaped. */
const pythonText = (text: string): string => {
  const quote = Str.includes("'")(text) && !Str.includes('"')(text) ? '"' : "'"
  const escaped = A.join(
    A.map(A.fromIterable(text), (char) => {
      if (char === "\\" || char === quote) return `\\${char}`
      if (char === "\n") return "\\n"
      if (char === "\r") return "\\r"
      if (char === "\t") return "\\t"
      return pythonPrintable(char)
    }),
    ""
  )
  return `${quote}${escaped}${quote}`
}

/**
 * A value as Python's `repr` writes the value `json.loads` made of it: a text quoted, nothing as `None`, a truth as
 * `True` or `False`, a number as itself; a list or map as JSON, which is near Python's and not equal to it.
 *
 * **Example** (Rendering an absent value in Python)
 *
 * ```ts
 * import { pythonRepr } from "./AlchemyPin.rules.ts"
 *
 * pythonRepr(undefined) // => "None"
 * ```
 *
 * @category formatting
 */
export const pythonRepr = (value: unknown): string => {
  if (P.isString(value)) return pythonText(value)
  if (P.isNullish(value)) return "None"
  if (P.isBoolean(value)) return value ? "True" : "False"
  if (P.isNumber(value)) return `${value}`
  return pythonJson({ value })
}

/** A value as Python's `str` writes the value `json.loads` made of it, for the texts the problems name. */
const pythonStr = (value: unknown): string => (P.isString(value) ? value : pythonRepr(value))

/**
 * The notice a kept manifest gets under `"//"`.
 *
 * @category formatting
 */
export const noticeOf = (commit: string): string =>
  `Changed from the build of commit ${commit} that ${registry} served: the addresses of sibling packages are replaced by '<version>-${commit}', so an install needs no registry for them. Nothing else differs.`

/**
 * What the one edit of a manifest comes to: the text written, and how many sibling addresses it replaced.
 *
 * @category models
 */
export interface ManifestEdit {
  readonly raw: string
  readonly rewritten: number
}

/**
 * The one edit a kept manifest gets: each sibling's address replaced by `<its version>-<commit>`, the text replaced
 * everywhere it stands and counted once a key it changed; then, when anything was replaced, the notice added as the
 * last key. `versionOf` gives a sibling's version (the library's own for an optional peer that was not fetched). A
 * sibling still named by the registry's address afterwards is the sentence that stops the move.
 *
 * **Example** (Replacing a sibling's registry address with its pinned version)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as Str from "effect/String"
 * import { manifestEdit } from "./AlchemyPin.rules.ts"
 *
 * const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
 * const raw = `{"dependencies":{"alchemy":"https://pkg.alchemy.run/alchemy/-/${hash}.tgz"}}\n`
 * const change = Result.getOrThrow(manifestEdit({ name: "demo", raw, commit: "abc1234", versionOf: () => "2.0.0" }))
 * change.rewritten // => 1
 * Str.includes('"alchemy":"2.0.0-abc1234"')(change.raw) // => true
 * Str.includes('"//"')(change.raw) // => true
 * ```
 *
 * **Example** (Keeping the original manifest bytes when no dependency needs rewriting)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { manifestEdit } from "./AlchemyPin.rules.ts"
 *
 * const raw = '{"version":"1"}\n'
 * const change = Result.getOrThrow(manifestEdit({ name: "demo", raw, commit: "abc1234", versionOf: () => "1" }))
 * change.raw // => raw
 * change.rewritten // => 0
 * ```
 *
 * @category constructors
 */
export const manifestEdit = ({
  name,
  raw,
  commit,
  versionOf
}: {
  readonly name: string
  readonly raw: string
  readonly commit: string
  readonly versionOf: (sibling: string) => string
}): Result.Result<ManifestEdit, string> => {
  const manifest = UnknownValue.FromJson.decodeOption(raw)
  if (O.isNone(manifest)) return Result.fail(`${name}: its package.json is not JSON`)
  const specs = A.flatMap(dependencyKeys, (key) =>
    A.filter(entriesOf(manifest.value, key), ([, spec]) => O.isSome(addressSha256(spec)))
  )
  const edited = A.reduce(specs, { raw, rewritten: 0 }, (done, [sibling, spec]) => {
    const changed = A.join(
      Str.split(done.raw, pythonJson({ value: spec })),
      pythonJson({ value: `${versionOf(sibling)}-${commit}` })
    )
    return { raw: changed, rewritten: done.rewritten + (changed === done.raw ? 0 : 1) }
  })
  const after = UnknownValue.FromJson.decodeOption(edited.raw)
  const still = A.findFirst(
    A.flatMap(dependencyKeys, (key) => O.match(after, { onNone: () => [], onSome: entriesOf(key) })),
    ([, spec]) => Str.includes(registryHost)(pythonStr(spec))
  )
  if (O.isSome(still))
    return Result.fail(`${name}: its package.json still names ${still.value[0]} by the registry's address`)
  if (edited.rewritten === 0) return Result.succeed(edited)
  const trimmed = Str.trimEnd(edited.raw)
  const end = O.getOrElse(Str.lastIndexOf("}")(trimmed), () => -1)
  const noticed = `${Str.trimEnd(Str.slice(0, end)(edited.raw))},\n  "//": ${pythonJson({ value: noticeOf(commit) })}\n}\n`
  return O.isSome(UnknownValue.FromJson.decodeOption(noticed))
    ? Result.succeed({ raw: noticed, rewritten: edited.rewritten })
    : Result.fail(`${name}: its package.json is not JSON once the notice is added`)
}

/**
 * What the root's `overrides` must say: every pinned package to its file here.
 *
 * @category getters
 */
export const expectedOverrides = (pin: Pin): ReadonlyArray<readonly [string, string]> =>
  A.map(pin.packages, (source) => [source.package, `file:${vendorFolder}/${source.file}`] as const)

/**
 * What every workspace must ask for: each pinned package at `<version>-<commit>`.
 *
 * @category getters
 */
export const expectedSpec = (pin: Pin): ReadonlyArray<readonly [string, string]> =>
  A.map(pin.packages, (source) => [source.package, `${source.version}-${pin.commit}`] as const)

/** The value a list of pairs gives a name. */
const valueOf = <V>({
  pairs,
  name
}: {
  readonly pairs: ReadonlyArray<readonly [string, V]>
  readonly name: string
}): O.Option<V> =>
  O.map(
    A.findFirst(pairs, ([key]) => key === name),
    ([, value]) => value
  )

/**
 * The root's manifest with its `overrides` block written for the pin: the overrides that name no file here kept, the
 * pin's added, all sorted by name, the block replaced where it stands in the text.
 *
 * **Example** (Replacing an obsolete local tarball in the root overrides)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
 * import { overridesWritten } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * const raw = '{\n  "overrides": {\n    "demo": "file:vendor/alchemy/old.tgz"\n  }\n}'
 * const changed = Result.getOrThrow(overridesWritten({ raw, pin }))
 * Str.includes('"demo": "file:vendor/alchemy/demo.tgz"')(changed) // => true
 * Str.includes("old.tgz")(changed) // => false
 * ```
 *
 * @category combinators
 */
export const overridesWritten = ({
  raw,
  pin
}: {
  readonly raw: string
  readonly pin: Pin
}): Result.Result<string, string> => {
  const manifest = UnknownValue.FromJson.decodeOption(raw)
  const others = manifest.pipe(
    O.match({ onNone: A.empty<readonly [string, unknown]>, onSome: entriesOf("overrides") }),
    A.filter(([, spec]) => !Str.startsWith(`file:${vendorFolder}/`)(pythonStr(spec)))
  )
  const merged = R.fromEntries([...others, ...expectedOverrides(pin)])
  const sorted = R.fromEntries(
    A.sort(
      R.toEntries(merged),
      Order.mapInput(Order.String, ([name]: readonly [string, unknown]) => name)
    )
  )
  const block = `"overrides": ${Str.replace(/\n/g, "\n  ")(pythonJson({ value: sorted, indent: 2 }))}`
  const found = /"overrides": \{[\s\S]*?\n {2}\}/.exec(raw)
  if (found === null) return Result.fail('package.json: no "overrides" block to replace')
  const replaced = `${Str.slice(0, found.index)(raw)}${block}${Str.slice(found.index + found[0].length)(raw)}`
  return O.isSome(UnknownValue.FromJson.decodeOption(replaced))
    ? Result.succeed(replaced)
    : Result.fail("package.json: the overrides block written is not JSON")
}

/**
 * A workspace's manifest asking for the pin: each pinned package it asks for at another pinned version is replaced,
 * as `"name": "spec"`, wherever that text stands.
 *
 * **Example** (Updating the version of a pinned workspace dependency)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
 * import { workspaceWritten } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * const raw = '{"dependencies": {"demo": "1.0.0-1234567"}}'
 * workspaceWritten({ raw, pin }) // => '{"dependencies": {"demo": "2.0.0-abc1234"}}'
 * ```
 *
 * @category combinators
 */
export const workspaceWritten = ({ raw, pin }: { readonly raw: string; readonly pin: Pin }): string => {
  const manifest = UnknownValue.FromJson.decodeOption(raw)
  const wanted = expectedSpec(pin)
  const asked = A.flatMap(dependencyKeys, (key) => O.match(manifest, { onNone: () => [], onSome: entriesOf(key) }))
  return A.reduce(asked, raw, (text, [name, spec]) =>
    O.match(valueOf({ pairs: wanted, name }), {
      onNone: () => text,
      onSome: (want) =>
        spec !== want && isPinnedSpec(spec)
          ? A.join(Str.split(text, `"${name}": "${pythonStr(spec)}"`), `"${name}": "${want}"`)
          : text
    })
  )
}

/** Text as a regular expression that matches it literally. */
const literally = (text: string): string => Str.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&")(text)

/**
 * The lockfile's entry of a pinned package: `["<name>@vendor/alchemy/<file>", {…}, "sha512-…"]`, its hash the
 * second group.
 *
 * **Example** (Matching the pinned archive and rejecting a different file)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { PinnedPackage } from "./Alchemy.schema.ts"
 * import { lockEntry } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const lock = '["demo@vendor/alchemy/demo.tgz", {}, "sha512-old"]'
 * lockEntry(source).test(lock) // => true
 * lockEntry(source).test(Str.replace("demo.tgz", "other.tgz")(lock)) // => false
 * ```
 *
 * @category constructors
 */
export const lockEntry = (source: PinnedPackage): RegExp =>
  new RegExp(
    `(\\["${literally(source.package)}@vendor/alchemy/${literally(source.file)}", \\{.*?\\}, ")(sha512-[^"]+)("\\])`,
    "g"
  )

/**
 * The lockfile with a pinned package's hash written into each of its entries, and how many there were.
 *
 * **Example** (Rewriting the integrity field of a matching lock entry)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { PinnedPackage } from "./Alchemy.schema.ts"
 * import { lockWritten } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const lock = '["demo@vendor/alchemy/demo.tgz", {}, "sha512-old"]'
 * const changed = lockWritten({ lock, source, integrity: "sha512-new" })
 * changed.count // => 1
 * changed.lock // => '["demo@vendor/alchemy/demo.tgz", {}, "sha512-new"]'
 * ```
 *
 * @category combinators
 */
export const lockWritten = ({
  lock,
  source,
  integrity
}: {
  readonly lock: string
  readonly source: PinnedPackage
  readonly integrity: string
}): { readonly lock: string; readonly count: number } => ({
  lock: replacedEach({
    text: lock,
    pattern: lockEntry(source),
    by: (found) => `${found[1] ?? ""}${integrity}${found[3] ?? ""}`
  }),
  count: A.length(A.fromIterable(Str.matchAll(lockEntry(source))(lock)))
})

/**
 * A number to one decimal as Python's `.1f` writes it: from the number's exact value, an exact half to the even digit.
 *
 * **Example** (Rounding a tie to one decimal place)
 *
 * ```ts
 * import { oneDecimal } from "./AlchemyPin.rules.ts"
 *
 * oneDecimal(0.25) // => "0.2"
 * ```
 *
 * @category formatting
 */
export const oneDecimal = (value: number): string => {
  const exact = value.toFixed(70)
  const [whole, fraction = ""] = Str.split(exact, ".")
  const digit = Number(fraction[0] ?? "0")
  const rest = Str.slice(1)(fraction)
  const half = `5${Str.repeat(rest.length - 1)("0")}`
  const up = rest > half || (rest === half && digit % 2 === 1)
  const tenths = BigInt(`${whole}${digit}`) + (up ? 1n : 0n)
  const text = Str.padStart(2, "0")(`${tenths}`)
  return `${Str.slice(0, -1)(text)}.${Str.slice(-1)(text)}`
}

/**
 * A size as the README writes it: megabytes from a million bytes, kilobytes below.
 *
 * **Example** (A size as the README writes it: megabytes from a million bytes, kilobytes below)
 *
 * ```ts
 * import { size } from "./AlchemyPin.rules.ts"
 *
 * size(40_412_345) // => "40.4 MB"
 * ```
 *
 * @category formatting
 */
export const size = (count: number): string =>
  count >= 1e6 ? `${oneDecimal(count / 1e6)} MB` : `${oneDecimal(count / 1e3)} kB`

/**
 * The README's part that names the pin: the commit, the day, the count and size, and a row for each package.
 *
 * **Example** (Rendering the date and the pinned package in the README)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
 * import { section } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * const text = section(pin)
 * Str.includes("pinned on 2020-01-01")(text) // => true
 * Str.includes("| `demo` | 2.0.0 | MIT |")(text) // => true
 * ```
 *
 * @category formatting
 */
export const section = (pin: Pin): string =>
  `${A.join(
    [
      `The commit is \`${pin.commit}\` of the library's ${O.match(pin.pullRequest, {
        onNone: () => "`main`",
        onSome: (number) => `pull request [#${number}](${library}/pull/${number})`
      })}, pinned on ${DateTime.formatIsoDateUtc(pin.pinnedOn)}: ${pin.packages.length} packages, ${size(A.reduce(pin.packages, 0, (sum, p) => sum + p.bytes))} as files.`,
      "",
      "| Package | Version | Licence | Size | Sibling addresses replaced |",
      "| --- | --- | --- | ---: | ---: |",
      ...A.map(
        pin.packages,
        (p) =>
          `| \`${p.package}\` | ${p.version} | ${p.license ?? "None"} | ${size(p.bytes)} | ${p.addressesRewritten} |`
      )
    ],
    "\n"
  )}\n`

const readmePart = /(<!-- pin:start[^\n]*-->\n)([\s\S]*?)(<!-- pin:end -->)/

/**
 * The sentence for a README with no part between its marks.
 *
 * @category constants
 */
export const readmeMissing = "vendor/alchemy/README.md: the part between pin:start and pin:end is missing"

/**
 * The README with its part that names the pin written for the pin, or nothing when the marks are not there.
 *
 * **Example** (Refusing a README that lacks the pin markers)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
import * as O from "effect/Option"
 * import { readmeWritten } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * readmeWritten({ text: "# Packages", pin }) // => O.none()
 * ```
 *
 * @category combinators
 */
export const readmeWritten = ({ text, pin }: { readonly text: string; readonly pin: Pin }): O.Option<string> => {
  const every = new RegExp(readmePart.source, "g")
  return A.length(A.fromIterable(Str.matchAll(every)(text))) === 1
    ? O.some(replacedEach({ text, pattern: every, by: (found) => `${found[1] ?? ""}${section(pin)}${found[3] ?? ""}` }))
    : O.none()
}

/**
 * One file kept, as the check reads it: its name and, when it is there, its SHA-256 and the lockfile's hash of it.
 *
 * @category models
 */
export interface KeptFile {
  readonly file: string
  readonly sha256: string
  readonly integrity: string
}

/**
 * Everything the check reads, read beforehand: the pin, the files here, the manifests, the lockfile and the README.
 *
 * @category models
 */
export interface PinState {
  readonly pin: Pin
  /** The `.tgz` files in `vendor/alchemy`. */
  readonly onDisk: ReadonlyArray<string>
  /** The files the pin lists that are there. */
  readonly kept: ReadonlyArray<KeptFile>
  /** The root's manifest, as `json.loads` read it. */
  readonly root: unknown
  /** Workspace manifests matched by the root's globs, in git's order. */
  readonly workspaces: ReadonlyArray<{ readonly path: string; readonly manifest: unknown }>
  readonly lock: string
  readonly readme: string
}

/**
 * Everything that would make an install fetch another build, refuse the lockfile, or leave a page untrue, in the
 * script's order and words.
 *
 * **Example** (Accepting a consistent archive, lock entry, and generated README)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
 * import { problems, section } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * const lock = '["demo@vendor/alchemy/demo.tgz", {}, "sha512-old"]'
 * const state = {
 *   pin, onDisk: [source.file],
 *   kept: [{ file: source.file, sha256: source.sha256, integrity: "sha512-old" }],
 *   root: { overrides: { demo: "file:vendor/alchemy/demo.tgz" } }, workspaces: [], lock,
 *   readme: `<!-- pin:start -->\n${section(pin)}<!-- pin:end -->\n`
 * }
 * problems(state) // => []
 * ```
 *
 * @category getters
 */
export const problems = (state: PinState): ReadonlyArray<string> => {
  const { pin } = state
  const names = A.map(pin.packages, (source) => source.package)
  const files = A.map(pin.packages, (source) => source.file)
  const keptOf = (file: string) => A.findFirst(state.kept, (kept) => kept.file === file)
  const unlisted = A.map(
    A.sort(
      A.filter(A.dedupe(state.onDisk), (file) => !A.contains(files, file)),
      Order.String
    ),
    (file) => `vendor/alchemy/${file}: a file sources.json does not list`
  )
  const listed = A.flatMap(pin.packages, (source) =>
    O.match(keptOf(source.file), {
      onNone: () => [`${source.file}: listed in sources.json and not here`],
      onSome: (kept) =>
        kept.sha256 === source.sha256 ? [] : [`${source.file}: its bytes are not the ones sources.json names`]
    })
  )
  const overrides = entriesOf(state.root, "overrides")
  const wrongOverrides = A.flatMap(expectedOverrides(pin), ([name, spec]) => {
    const now = valueOf({ pairs: overrides, name })
    return O.contains(now, spec)
      ? []
      : [`package.json: overrides[${name}] is ${now.pipe(O.getOrUndefined, pythonRepr)}, not ${pythonRepr(spec)}`]
  })
  const strayOverrides = A.flatMap(overrides, ([name, spec]) =>
    Str.startsWith(`file:${vendorFolder}/`)(pythonStr(spec)) && !A.contains(names, name)
      ? [`package.json: overrides[${name}] names a file of a package that is not pinned`]
      : []
  )
  const patched = A.flatMap(entriesOf(state.root, "patchedDependencies"), ([key]) =>
    A.flatMap(O.toArray(PatchKey.decodeOption(key)), ({ package: name, appliesTo }) =>
      Str.startsWith(`${vendorFolder}/`)(appliesTo) &&
      !A.contains(files, Str.slice(`${vendorFolder}/`.length)(appliesTo))
        ? [
            `package.json: patchedDependencies names ${key}, which is not the pinned build: bun installs ${name} unpatched. \`bun run beep patches check\` says what to do with its patches`
          ]
        : []
    )
  )
  const wanted = expectedSpec(pin)
  const asking = A.prepend(state.workspaces, { path: "package.json", manifest: state.root })
  const workspaces = A.flatMap(asking, ({ path, manifest }) =>
    A.flatMap(dependencyKeys, (key) =>
      A.flatMap(entriesOf(manifest, key), ([name, spec]) =>
        O.match(valueOf({ pairs: wanted, name }), {
          onNone: () => [],
          onSome: (want) => (spec === want ? [] : [`${path}: asks for ${name} ${pythonStr(spec)}, not ${want}`])
        })
      )
    )
  )
  const registryNamed = Str.includes(registryHost)(state.lock)
    ? [`bun.lock: names ${registryHost}, so an install would fetch from the registry`]
    : []
  const lockNamed = A.map(
    A.sort(
      A.filter(
        A.dedupe(
          A.map(A.fromIterable(Str.matchAll(/vendor\/alchemy\/([^"]+\.tgz)/g)(state.lock)), (found) => found[1] ?? "")
        ),
        (file) => !A.contains(files, file)
      ),
      Order.String
    ),
    (file) => `bun.lock: names vendor/alchemy/${file}, which is not the pinned build`
  )
  const hashes = A.flatMap(pin.packages, (source) =>
    O.match(keptOf(source.file), {
      onNone: () => [],
      onSome: (kept) =>
        A.flatMap(A.fromIterable(Str.matchAll(lockEntry(source))(state.lock)), (entry) =>
          entry[2] === kept.integrity ? [] : [`bun.lock: the hash of ${source.package} is not its file's`]
        )
    })
  )
  const written = readmePart.exec(state.readme)
  const readme =
    written === null
      ? [readmeMissing]
      : written[2] === section(pin)
        ? []
        : ["vendor/alchemy/README.md: the part that names the pin is not what sources.json says"]
  return [
    ...unlisted,
    ...listed,
    ...wrongOverrides,
    ...strayOverrides,
    ...patched,
    ...workspaces,
    ...registryNamed,
    ...lockNamed,
    ...hashes,
    ...readme
  ]
}

/**
 * How many of the pinned packages the lockfile names.
 *
 * **Example** (Counting a matching archive once even when the lockfile repeats it)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
 * import { inLock } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * const lock = '["demo@vendor/alchemy/demo.tgz", {}, "sha512-old"]'
 * inLock({ pin, lock: lock + "\n" + lock }) // => 1
 * inLock({ pin, lock: "" }) // => 0
 * ```
 *
 * @category getters
 */
export const inLock = ({ pin, lock }: { readonly pin: Pin; readonly lock: string }): number =>
  A.length(A.filter(pin.packages, (source) => lockEntry(source).test(lock)))

/**
 * What the check says when it finds nothing wrong.
 *
 * **Example** (Reporting both the pin commit and the number of matched archives)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as DateTime from "effect/DateTime"
import { Pin, PinnedPackage } from "./Alchemy.schema.ts"
 * import { checkedSentence } from "./AlchemyPin.rules.ts"
 *
 * const source = PinnedPackage.make({
 *   package: "demo", version: "2.0.0", license: "MIT", file: "demo.tgz", bytes: 1250,
 *   sha256: Str.repeat(64)("a"), registryAddress: `https://pkg.alchemy.run/demo/-/${Str.repeat(64)("a")}.tgz`,
 *   registryBytes: 1250, addressesRewritten: 0
 * })
 * const pin = Pin.make({ commit: "abc1234", pinnedOn: DateTime.makeUnsafe("2020-01-01"), packages: [source] })
 * const message = checkedSentence({ pin, named: 1 })
 * Str.includes("1 files of commit abc1234 match sources.json")(message) // => true
 * Str.includes("bun.lock names 1 of them")(message) // => true
 * ```
 *
 * @category formatting
 */
export const checkedSentence = ({ pin, named }: { readonly pin: Pin; readonly named: number }): string =>
  `  ${pin.packages.length} files of commit ${pin.commit} match sources.json; the overrides, the workspaces and the README agree; bun.lock names ${named} of them by its file's hash and nothing by ${registryHost}.`

/**
 * What the check says when it finds something wrong, after each problem.
 *
 * **Example** (What the check says when it finds something wrong, after each problem)
 *
 * ```ts
 * import { inconsistent } from "./AlchemyPin.rules.ts"
 *
 * inconsistent(2) // => "The pin is not consistent: 2 thing(s) wrong."
 * ```
 *
 * @category formatting
 */
export const inconsistent = (count: number): string => `The pin is not consistent: ${count} thing(s) wrong.`
