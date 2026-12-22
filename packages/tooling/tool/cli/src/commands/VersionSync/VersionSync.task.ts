/**
 * A version or a date written in more than one place has one source, named here, and every other place is made
 * equal to it.
 *
 * **Details**
 *
 * | What | Its one source | The places that follow it |
 * | --- | --- | --- |
 * | bun | `.bun-version` | `packageManager`; a `bun-version:` in a workflow; "Bun 1.2.3" in the standing documents |
 * | Node | `engines.node` of the root's package.json (its major) | the major of the exact version `.tool-versions` pins, which the workflows and a version manager run; a `node-version:` in a workflow; "Node 22 or newer" in the documents; the major of every `@types/node` (a problem, since only the registry knows the newest of a major) |
 * | Effect | the `effect` every package.json states (the root's `catalog` when there is one) | every `@effect/*` package that is released with it; "Effect 4.1" and "effect 4.1.4" in the documents; the versions `vendor sync` writes into a vendored package |
 * | `@effect/tsgo`, TypeScript, Better Auth | the one version the package.json files state | their name followed by a version in the documents |
 * | Alchemy | `alchemy` in the package.json files; the vendored Alchemy folder's `sources.json` when the packages are kept as files | every `@alchemy.run/*` dependency; with kept files, each dependency's `<version>-<commit>` and each override's file |
 * | the Cloudflare compatibility date | the app's `wrangler.jsonc` | every other `wrangler*.jsonc`; `compatibilityDate` in a `cloudflare.config.ts`; `compatibility: { date }` in a package that declares `alchemy` |
 * | a GitHub action's version | the CI workflow, `ci.yml` | the same action in every other workflow |
 * | the CLI's version | its package.json | `version` in its `bin.main.ts` |
 * | the Effect language service's schema | the installed `@effect/tsgo` | a `$schema` that names the library's repository instead |
 *
 * The standing documents are `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs` (its evidence folders `qa` and
 * `session` left out) and the Claude agents' folder. A version is read only after its own name, and after a name written
 * small only when it is whole: "Effect 4.1" and "effect 4.1.4" are versions, "no effect 1.5 s later" is not. `explorations/`, `goals/` and the root's `DECISIONS.md` are records
 * of what was true when they were written, and are never rewritten.
 *
 * Two sources that disagree (a package at another `effect` than the rest) are a problem the command names and does
 * not repair: `deps:lint` says which package, and a person decides which version is meant.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as PathFilter from "effect/PathFilter"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Found, FoundBlock, SyncText } from "../../Sync.rules.ts"
import {
  blankComments,
  entriesOf,
  lineAt,
  literally,
  objectOf,
  stringValues,
  syncTextReaders
} from "../../Sync.rules.ts"
import type { Mode, SyncFinding } from "../../Sync.schema.ts"
import { Drift, Plan, Problem, mergePlans, settle } from "../../Sync.schema.ts"
import { decodeJsonc, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

const versions = S.Record(S.String, S.String)

/**
 * A version as written, read into its lead and version
 *
 * **Details**
 *
 * A version as a `package.json` writes it: what leads it (`^`, `~`, `>=`, spaces, or nothing) and the version.
 *
 * @see {@link WrittenVersion.Encoded} for the `lead` and `version` fields
 * @category models
 */
export class WrittenVersion extends S.Opaque<WrittenVersion, { readonly brand: unique symbol }>()(
  S.Struct({
    lead: S.String.pipe(S.annotateKey({ description: "What leads the version: ^, ~, a comparison or spaces" })),
    version: S.String.pipe(S.annotateKey({ description: "The version itself, its numbers first" }))
  }).pipe($I.annotate("WrittenVersion", { description: "A version as written, read into its lead and version" }))
) {}

export declare namespace WrittenVersion {
  /**
   * The encoded value of `WrittenVersion`, written out.
   *
   * @see {@link WrittenVersion} for the schema that checks the `lead` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly lead: string
    readonly version: string
  }
}

/** A version as written, read into its lead and the version: `^4.1.5` is `^` and `4.1.5`. */
const writtenVersionOf = (text: string): WrittenVersion => {
  const version = Str.replace(/^[\^~<>=\s]+/, "")(text)
  return WrittenVersion.make({ lead: Str.slice(0, text.length - version.length)(text), version })
}

/**
 * A version as written, read into its lead and version
 *
 * **Details**
 *
 * A version as a `package.json` writes it, read into its lead and version; written back as the same text.
 *
 * **Example** (Keeping the comparison operator when parsing a version)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { VersionSpec } from "./VersionSync.task.ts"
 *
 * const requested = Result.getOrThrow(S.decodeResult(VersionSpec)(">=22"))
 * requested.lead // => ">="
 * requested.version // => "22"
 * ```
 *
 * @see {@link VersionSpec.Encoded} for the version spec supplied as a string
 * @category models
 */
export const VersionSpec = S.String.pipe(
  S.decodeTo(S.toType(WrittenVersion), {
    decode: SchemaGetter.transform(writtenVersionOf),
    encode: SchemaGetter.transform((written: WrittenVersion.Encoded) => `${written.lead}${written.version}`)
  }),
  $I.annotate("WrittenVersionSpec", { description: "A version as written, read into its lead and version" })
)

export type VersionSpec = typeof VersionSpec.Type

export declare namespace VersionSpec {
  /**
   * The encoded value of `VersionSpec`, written out.
   *
   * @see {@link VersionSpec} for the schema that checks the version spec supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** What leads a version `bun add` writes: `^`, `~` or nothing. */
// literal-case: the range marks of a semver version, as npm writes them
const TypesLead = LiteralKit(["^", "~", ""]).pipe(
  $I.annotate("TypesLead", { description: "What leads a version bun add writes" })
)

/** A spec that names no registry version: a workspace's own package, or the catalog's. */
const ReferenceSpec = S.String.check(S.isPattern(/^(?:workspace|catalog):/)).pipe(
  $I.annotate("ReferenceSpec", { description: "A dependency spec that is a workspace or catalog reference" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * A package.json's own version, its Node and the versions it asks for
 *
 * **Details**
 *
 * The parts of a `package.json` a version is read from.
 *
 * @see {@link VersionedPackage.Encoded} for fields such as `catalog` and `version`
 * @see {@link VersionSpec} for the version formats the reader accepts
 * @category models
 */
export class VersionedPackage extends S.Class<VersionedPackage, { readonly brand: unique symbol }>(
  $I.id("VersionedPackage")
)(
  {
    name: S.String.pipe(S.annotateKey({ description: "The package's name" }), S.OptionFromOptionalKey),
    version: S.String.pipe(S.annotateKey({ description: "The package's own version" }), S.OptionFromOptionalKey),
    engines: S.Struct({ node: S.OptionFromOptionalKey(VersionSpec) }).pipe(
      S.annotateKey({ description: "The runtimes it needs: the root states the oldest Node" }),
      S.OptionFromOptionalKey
    ),
    dependencies: versions.pipe(
      S.annotateKey({ description: "Run-time dependencies" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    devDependencies: versions.pipe(
      S.annotateKey({ description: "Development dependencies" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    peerDependencies: versions.pipe(
      S.annotateKey({ description: "Peer dependencies" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    optionalDependencies: versions.pipe(
      S.annotateKey({ description: "Optional dependencies" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    catalog: versions.pipe(
      S.annotateKey({ description: "The root's catalog, when versions are kept there once" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  },
  { description: "A package.json's own version, its Node and the versions it asks for" }
) {}
export declare namespace VersionedPackage {
  /**
   * `VersionedPackage` on the wire.
   *
   * @see {@link VersionedPackage} for the schema that checks fields such as `catalog` and `version`
   * @category models
   */
  export interface Encoded {
    readonly catalog?: { readonly [key: string]: string }
    readonly version?: string
    readonly name?: string
    readonly engines?: { readonly node?: string }
    readonly dependencies?: { readonly [key: string]: string }
    readonly devDependencies?: { readonly [key: string]: string }
    readonly peerDependencies?: { readonly [key: string]: string }
    readonly optionalDependencies?: { readonly [key: string]: string }
  }
}

/**
 * The commit and files the Alchemy packages are pinned to
 *
 * **Details**
 *
 * The record of the Alchemy packages kept as files: the commit they were built from, and each package's version and
 * file.
 *
 * @see {@link KeptPackages.Encoded} for the `commit` and `packages` fields
 * @category models
 */
export class KeptPackages extends S.Class<KeptPackages, { readonly brand: unique symbol }>($I.id("KeptPackages"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit of the library the files were built from" })),
    packages: S.Array(
      S.Struct({
        package: S.String.pipe(S.annotateKey({ description: "The package's name" })),
        version: S.String.pipe(S.annotateKey({ description: "The version its own package.json states" })),
        file: S.String.pipe(S.annotateKey({ description: "Its file, beside the record" }))
      })
    ).pipe(S.annotateKey({ description: "The packages kept as files" }))
  },
  { description: "The commit and files the Alchemy packages are pinned to" }
) {}
export declare namespace KeptPackages {
  /**
   * `KeptPackages` on the wire.
   *
   * @see {@link KeptPackages} for the schema that checks the `commit` and `packages` fields
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly packages: ReadonlyArray<{ readonly package: string; readonly version: string; readonly file: string }>
  }
}

/** A `package.json`, its text and what it says. */
interface PackageText extends SyncText {
  readonly decoded: VersionedPackage
}

// literal-case: package.json's own field names
const blocks = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies", "catalog"] as const
const nothing = Plan.make({ checked: 0 })
const inside = (block: FoundBlock) => (found: Found) => found.start > block.start && found.end < block.end
const numbered = (spec: string) => writtenVersionOf(spec).version
const isRegistryVersion = (spec: string) => !ReferenceSpec.is(spec)

/**
 * The one version the package.json files state for a dependency: the spec they agree on, the problem of their
 * disagreement, or nothing when none asks for it.
 */
type Stated = Data.TaggedEnum<{
  readonly Agreed: { readonly spec: string }
  readonly Disagreed: { readonly problem: Problem }
  readonly Unasked: {}
}>
const Stated = Data.taggedEnum<Stated>()

/** What a dependency with no one stated version comes to: nothing checked, and its disagreement said. */
const unstatedPlan = (source: Exclude<Stated, { readonly _tag: "Agreed" }>): Plan =>
  Plan.make({ checked: 0, problems: Stated.$is("Disagreed")(source) ? [source.problem] : [] })

/**
 * The places of one file where a pattern's capture, which ends the match, states a value, each compared with what
 * belongs there.
 *
 * @category getters
 */
export const places =
  (site: {
    readonly at: SyncText
    readonly what: string
    readonly expected: (found: string) => string
    /** A match that is not a place after all, from its whole text and what it captured. */
    readonly unless?: { (found: string): (whole: string) => boolean; (whole: string, found: string): boolean }
  }) =>
  (pattern: RegExp): Plan => {
    const { at, what, expected } = site
    const matches = A.filter(
      A.fromIterable(Str.matchAll(pattern)(withoutComments(at.file)(at.text))),
      (match) => site.unless === undefined || !site.unless(match[0], match[1] ?? "")
    )
    return Plan.make({
      checked: matches.length,
      drifts: A.flatMap(matches, (match) => {
        const found = match[1] ?? ""
        const end = (match.index ?? 0) + match[0].length
        const wanted = expected(found)
        return found === wanted
          ? []
          : [
              Drift.make({
                file: at.file,
                line: lineAt(at.text)(end - found.length),
                what,
                found,
                expected: wanted,
                start: end - found.length,
                end,
                text: wanted
              })
            ]
      })
    })
  }

/** The packages named `@effect/*` that are not released with `effect`. */
const apart = ["@effect/tsgo", "@effect/language-service"]

/** Whether a dependency is released with `effect`, at its version. */
const movesWithEffect = (name: string): boolean =>
  name === "effect" || (Str.startsWith("@effect/")(name) && !A.contains(apart, name))

/**
 * A file's text with its comments turned into spaces, so a value in a comment is never a place and every offset is
 * the file's own: `//` and `/* *\/` in JSON with comments and in code, `#` to the end of a line in YAML. A document's
 * text is read whole: its sentences are the places.
 *
 * @category combinators
 */
export const withoutComments =
  (file: string) =>
  (text: string): string =>
    /\.(jsonc?|[cm]?[jt]sx?)$/.test(file)
      ? blankComments(text)
      : /\.ya?ml$/.test(file)
        ? A.join(
            A.map(Str.split("\n")(text), (line) => {
              const comment = /(^|[ \t])#/.exec(line)
              if (comment === null) return line
              const from = comment.index + (comment[1] ?? "").length
              return `${Str.slice(0, from)(line)}${Str.repeat(line.length - from)(" ")}`
            }),
            "\n"
          )
        : text

/**
 * A name followed by a version in a sentence: "Effect 4.1", "`effect` 4.1.4's source", "Better Auth 1.7.22".
 *
 * @category constructors
 */
export const named = (names: ReadonlyArray<string>): RegExp =>
  new RegExp(
    `(?<![\\w@/.-])(?:${A.join(A.map(names, literally), "|")})\`?(?:'s)?\\s+v?(\\d+\\.\\d+(?:\\.\\d+)?(?:-[0-9A-Za-z]+(?:\\.[0-9A-Za-z]+)*)?)(?![\\w])`,
    "g"
  )

/**
 * Two numbers after a name written small ("no effect 1.5 s later") are a figure, not a version: after such a name
 * only a whole version is read.
 */
const aFigure: {
  (found: string): (whole: string) => boolean
  (whole: string, found: string): boolean
} = dual(2, (whole: string, found: string): boolean => /^[a-z]/.test(whole) && /^\d+\.\d+$/.test(found))

/**
 * A version as precisely as a sentence states it: "4.1" stays two numbers, anything longer is the whole version.
 *
 * **Example** (Updating the version while preserving its written precision)
 *
 * ```ts
 * import { asWritten } from "./VersionSync.task.ts"
 *
 * asWritten("4.2.0")("4.1") // => "4.2"
 * asWritten("4.2.0")("4.1.4") // => "4.2.0"
 * ```
 *
 * @category converting
 */
export const asWritten =
  (version: string) =>
  (found: string): string =>
    /^\d+\.\d+$/.test(found) ? A.join(A.take(Str.split(".")(version), 2), ".") : version

/**
 * Compares every place a version or date is repeated with its source, and writes nothing.
 *
 * @category programs
 */
export const versionSyncPlan = Effect.fn("VersionSync.plan")(function* (): Effect.fn.Return<Plan, RepoError, Repo> {
  const repo = yield* Repo
  const { read, readIfThere } = syncTextReaders("VersionSync")(repo)
  const readPackage = Effect.fn("VersionSync.readPackage")(function* (
    absolute: string
  ): Effect.fn.Return<PackageText, RepoError> {
    const at = yield* read(absolute)
    const decoded = yield* decodeJsonc(VersionedPackage)(at.file, at.text)
    return { ...at, decoded } satisfies PackageText
  })
  const filesIn: {
    (wanted: (name: string) => boolean): (dir: string) => Effect.Effect<ReadonlyArray<SyncText>, RepoError>
    (dir: string, wanted: (name: string) => boolean): Effect.Effect<ReadonlyArray<SyncText>, RepoError>
  } = dual(
    2,
    Effect.fn("VersionSync.filesIn")(function* (
      dir: string,
      wanted: (name: string) => boolean
    ): Effect.fn.Return<ReadonlyArray<SyncText>, RepoError> {
      const entries = yield* repo.entries(dir)
      return yield* Effect.forEach(
        A.filter(entries, (entry) => !entry.directory && wanted(entry.name)),
        (entry) => read(entry.path),
        { concurrency: 1 }
      )
    })
  )

  const byFolder = Order.mapInput(Order.String, (workspace: Workspace) => workspace.dir)
  const unsorted = yield* repo.workspaces
  const workspaces = A.sort(unsorted, byFolder)
  const rootPackage = yield* readPackage(repo.join(repo.root, "package.json"))
  const workspacePackages = yield* Effect.forEach(
    workspaces,
    (workspace) => readPackage(repo.join(workspace.dir, "package.json")),
    { concurrency: 1 }
  )
  const packages = A.prepend(workspacePackages, rootPackage)

  // The standing documents and the workflows.
  const rootDocuments = yield* filesIn(repo.root, (name) => A.contains(["CLAUDE.md", "AGENTS.md", "README.md"], name))
  const docsDir = repo.join(repo.root, "docs")
  const underDocs = yield* repo.files(docsDir)
  const standingDocs = PathFilter.select(["**/*.md", "!qa/**", "!session/**"], { dot: true })
  const docsDocuments = yield* Effect.forEach(
    A.filter(underDocs, (file) => !PathFilter.excludes(standingDocs, repo.relative(file, docsDir))),
    read,
    { concurrency: 1 }
  )
  const agentDocuments = yield* filesIn(repo.join(repo.root, ".claude", "agents"), Str.endsWith(".md"))
  const documents = A.flatten([rootDocuments, docsDocuments, agentDocuments])
  const workflowsDir = repo.join(repo.root, ".github", "workflows")
  const workflows = yield* filesIn(workflowsDir, (name) => Str.endsWith(".yml")(name) || Str.endsWith(".yaml")(name))

  /** Every place a package.json asks for a dependency by a registry version. */
  const asked = (name: string) =>
    A.flatMap(packages, (at) =>
      A.flatMap(blocks, (block) =>
        O.match(objectOf(block)(at.text), {
          onNone: () => A.empty<{ readonly at: PackageText; readonly found: Found; readonly block: string }>(),
          onSome: (found) =>
            A.map(
              A.filter(A.filter(stringValues(name)(at.text), inside(found)), (value) => isRegistryVersion(value.value)),
              (value) => ({ at, found: value, block })
            )
        })
      )
    )
  /** The one version the package.json files state for a dependency: the root's catalog first, else what all agree on. */
  const stated = (name: string): Stated => {
    const all = asked(name)
    const catalogued = A.findFirst(all, (one) => one.block === "catalog")
    if (O.isSome(catalogued)) return Stated.Agreed({ spec: catalogued.value.found.value })
    const bySpec = R.toEntries(A.groupBy(all, (one) => one.found.value))
    if (bySpec.length <= 1) {
      return O.match(A.head(bySpec), {
        onNone: () => Stated.Unasked(),
        onSome: ([spec]) => Stated.Agreed({ spec })
      })
    }
    return Stated.Disagreed({
      problem: Problem.make({
        file: "package.json",
        message: `\`${name}\` is asked for at more than one version (${A.join(
          A.map(bySpec, ([spec, uses]) => `${spec} in ${A.join(A.dedupe(A.map(uses, (use) => use.at.file)), ", ")}`),
          "; "
        )}): nothing can follow it until they agree. \`bun run beep deps lint\` names them`
      })
    })
  }
  // The catalog: a dependency it names has its version there and nowhere else. One written as a version in a
  // package.json beside it would be installed as a second copy, and nothing that follows the catalog would say so.
  const names = O.match(objectOf("catalog")(rootPackage.text), {
    onNone: () => A.empty<string>(),
    onSome: (catalog) => A.map(entriesOf(catalog)(rootPackage.text), ([name]) => name.value)
  })
  const cataloguedPlan = (): Plan => {
    const beside = A.flatMap(names, (name) =>
      A.map(
        A.filter(asked(name), (one) => one.block !== "catalog"),
        (one) => ({ ...one, name })
      )
    )
    return Plan.make({
      checked: names.length,
      drifts: A.map(beside, ({ at, found, name }) =>
        Drift.make({
          file: at.file,
          line: lineAt(at.text)(found.start),
          what: `\`${name}\`, which the catalog of the root's package.json holds (then \`bun install\`)`,
          found: found.value,
          expected: "catalog:",
          start: found.start,
          end: found.end,
          text: "catalog:"
        })
      )
    })
  }
  // A version that follows another. For a name the catalog holds, only the catalog's own entry follows: a version
  // written beside it is `cataloguedPlan`'s to name, once, with the one thing to write there.
  const following: {
    (spec: string, what: string): (name: string) => Plan
    (name: string, spec: string, what: string): Plan
  } = dual(3, (name: string, spec: string, what: string): Plan => {
    const held = A.contains(names, name)
    const uses = A.filter(asked(name), (one) => !held || one.block === "catalog")
    return Plan.make({
      checked: uses.length,
      drifts: A.flatMap(uses, ({ at, found }) =>
        found.value === spec
          ? []
          : [
              Drift.make({
                file: at.file,
                line: lineAt(at.text)(found.start),
                what,
                found: found.value,
                expected: spec,
                start: found.start,
                end: found.end,
                text: spec
              })
            ]
      )
    })
  })
  const inDocuments: {
    (names: ReadonlyArray<string>, version: string, source: string): (label: string) => Plan
    (label: string, names: ReadonlyArray<string>, version: string, source: string): Plan
  } = dual(4, (label: string, names: ReadonlyArray<string>, version: string, source: string): Plan =>
    mergePlans(
      A.map(documents, (at) =>
        places({
          at,
          what: `${label}'s version, from ${source}`,
          expected: asWritten(version),
          unless: aFigure
        })(named(names))
      )
    )
  )
  const dependencyNames = A.dedupe(
    A.flatMap(packages, (at) =>
      A.flatMap(
        [
          at.decoded.dependencies,
          at.decoded.devDependencies,
          at.decoded.peerDependencies,
          at.decoded.optionalDependencies
        ],
        R.keys
      )
    )
  )

  // bun: `.bun-version`.
  const bunPlan = Effect.fn("VersionSync.bun")(function* (): Effect.fn.Return<Plan, RepoError> {
    const source = yield* readIfThere(repo.join(repo.root, ".bun-version"))
    if (O.isNone(source)) return nothing
    const version = yield* readLine(source.value.text)
    const same = () => version
    return mergePlans(
      A.flatten([
        [
          places({ at: rootPackage, what: "`packageManager`, from .bun-version", expected: same })(
            /"packageManager"\s*:\s*"bun@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)(?=["+])/g
          )
        ],
        A.map(workflows, (at) =>
          places({ at: at, what: "`bun-version`, from .bun-version", expected: same })(
            /\bbun-version:\s*["']?([\w.-]+)/g
          )
        ),
        [inDocuments("bun", ["Bun", "bun"], version, ".bun-version")]
      ])
    )
  })

  // Node: the oldest the root's package.json allows. The one version CI and a version manager run is pinned in
  // `.tool-versions` (turbo hashes that file into every task, so a result is never replayed under another Node);
  // its major is the major `engines.node` names.
  const nodePlan = Effect.fn("VersionSync.node")(function* (): Effect.fn.Return<Plan, RepoError> {
    const major = rootPackage.decoded.engines.pipe(
      O.flatMap((engines) => engines.node),
      O.flatMap((range) => O.map(Str.match(/^\d+/)(range.version), (found) => found[0]))
    )
    if (O.isNone(major)) return nothing
    const pinned = yield* readIfThere(repo.join(repo.root, ".tool-versions"))
    // Which version of another major to pin is a person's to say, so a wrong major is a problem, not a repair.
    const pins = A.flatMap(O.toArray(pinned), (at) =>
      A.map(A.fromIterable(Str.matchAll(/^node(?:js)?[ \t]+v?((\d+)[\w.-]*)/gm)(at.text)), (match) => ({ at, match }))
    )
    const pinProblems = A.flatMap(pins, ({ at, match }) =>
      match[2] === major.value
        ? []
        : [
            Problem.make({
              file: at.file,
              message: `line ${lineAt(at.text)(match.index ?? 0)}: Node ${match[1] ?? ""} is pinned, and \`engines.node\` names Node ${major.value}: pin an exact ${major.value}.x.y, or change \`engines.node\` with it`
            })
          ]
    )
    const same = () => major.value
    const what = "Node's version, from `engines.node` of the root's package.json"
    // Node's types are for the Node that runs the code: their major is the major `engines.node` names. Which version
    // of that major is newest only the registry knows, so a wrong major is a problem, not a repair.
    const types = asked("@types/node")
    const typesProblems = A.flatMap(types, ({ at, found }) => {
      // Their major is read from a version led by `^`, `~` or nothing, as `bun add` writes one.
      const written = writtenVersionOf(found.value)
      const typesMajor = TypesLead.is(written.lead)
        ? O.map(Str.match(/^(\d+)\./)(written.version), (parts) => `${parts[1]}`)
        : O.none()
      return O.contains(typesMajor, major.value)
        ? []
        : [
            Problem.make({
              file: at.file,
              message: `line ${lineAt(at.text)(found.start)}: @types/node ${found.value} is not for Node ${major.value}, which \`engines.node\` and the workflows name: write the newest ${major.value}.x (\`bun info @types/node@${major.value} version\`), then \`bun install\``
            })
          ]
    })
    return mergePlans(
      A.flatten([
        [Plan.make({ checked: pins.length, problems: pinProblems })],
        A.map(workflows, (at) =>
          places({ at: at, what: what, expected: same })(/\bnode-version:\s*["']?(\d+(?:\.[\dx]+)*)(?![\w/*])/g)
        ),
        A.map(documents, (at) =>
          places({ at: at, what: what, expected: same })(/\bNode(?:\.js)?\s+(\d+)(?= or newer)/g)
        ),
        [Plan.make({ checked: types.length, problems: typesProblems })]
      ])
    )
  })

  // A dependency whose version is also written in sentences.
  const written: {
    (name: string, names: ReadonlyArray<string>): (label: string) => Plan
    (label: string, name: string, names: ReadonlyArray<string>): Plan
  } = dual(3, (label: string, name: string, names: ReadonlyArray<string>): Plan => {
    const source = stated(name)
    return Stated.$is("Agreed")(source)
      ? inDocuments(label, names, numbered(source.spec), `the \`${name}\` the package.json files state`)
      : unstatedPlan(source)
  })

  // Effect: the packages released with it, the documents, and what `vendor sync` writes.
  const effectPlan = Effect.fn("VersionSync.effect")(function* (): Effect.fn.Return<Plan, RepoError> {
    const source = stated("effect")
    if (!Stated.$is("Agreed")(source)) return unstatedPlan(source)
    const spec = source.spec
    const family = A.filter(dependencyNames, (name) => Str.startsWith("@effect/")(name) && !A.contains(apart, name))
    const cli = A.findFirst(workspaces, (workspace) => O.contains(workspace.manifest.name, "@beep/repo-cli"))
    const vendorSync = yield* O.match(cli, {
      onNone: () => Effect.succeed(O.none<SyncText>()),
      onSome: (workspace) => readIfThere(repo.join(workspace.dir, "src", "commands", "Vendor", "VendorSync.task.ts"))
    })
    const pinnedInCode = ["effect", "@effect/vitest", "@effect/platform-node", "@types/node", "vitest"]
    const inVendorSync = O.match(vendorSync, {
      onNone: () => A.empty<Plan>(),
      onSome: (at) =>
        A.map(pinnedInCode, (name) => {
          // An Effect package follows `effect`, as the same plan moves it in every package.json: read from the
          // files before the write, it would lag one run behind.
          const own = movesWithEffect(name) ? Stated.Agreed({ spec }) : stated(name)
          if (!Stated.$is("Agreed")(own)) return unstatedPlan(own)
          return places({
            at: at,
            what: `the \`${name}\` a vendored package is given, from the package.json files`,
            expected: () => own.spec
          })(new RegExp(`\\["${literally(name)}",\\s*"([^"]+)(?=")`, "g"))
        })
    })
    // `vendor sync` gives a vendored package type-fest at the version the packages ask for.
    const typeFest = stated("type-fest")
    const typeFestInVendorSync = O.match(vendorSync, {
      onNone: () => A.empty<Plan>(),
      onSome: (at) => [
        Stated.$is("Agreed")(typeFest)
          ? places({
              at,
              what: "the `type-fest` a vendored package is given, from the package.json files",
              expected: () => typeFest.spec
            })(/name === "type-fest" \? "([^"]+)(?=")/g)
          : unstatedPlan(typeFest)
      ]
    })
    return mergePlans(
      A.flatten([
        A.map(family, (name) => following(name, spec, "an Effect package's version, from `effect`")),
        [inDocuments("Effect", ["Effect", "effect"], numbered(spec), "the `effect` the package.json files state")],
        inVendorSync,
        typeFestInVendorSync
      ])
    )
  })

  // Alchemy: one version for its packages, or the commit and files they are kept at.
  const alchemyPlan = Effect.fn("VersionSync.alchemy")(function* (): Effect.fn.Return<Plan, RepoError> {
    const record = yield* readIfThere(repo.join(repo.root, "vendor", "alchemy", "sources.json"))
    const family = A.filter(dependencyNames, Str.startsWith("@alchemy.run/"))
    if (O.isNone(record)) {
      const source = stated("alchemy")
      if (!Stated.$is("Agreed")(source)) return unstatedPlan(source)
      const spec = source.spec
      return mergePlans(
        A.append(
          A.map(family, (name) => following(name, spec, "an Alchemy package's version, from `alchemy`")),
          inDocuments("Alchemy", ["Alchemy", "alchemy"], numbered(spec), "the `alchemy` the package.json files state")
        )
      )
    }
    const kept = yield* decodeJsonc(KeptPackages)(record.value.file, record.value.text)
    const overrides = objectOf("overrides")(rootPackage.text)
    return mergePlans(
      A.flatMap(kept.packages, (one) => {
        const pinned = following(
          one.package,
          `${one.version}-${kept.commit}`,
          "a kept package's version and commit, from vendor/alchemy/sources.json"
        )
        const file = `file:vendor/alchemy/${one.file}`
        const overridden = O.match(overrides, {
          onNone: () => A.empty<Found>(),
          onSome: (block) => A.filter(stringValues(one.package)(rootPackage.text), inside(block))
        })
        return [
          pinned,
          Plan.make({
            checked: overridden.length,
            drifts: A.flatMap(overridden, (found) =>
              found.value === file
                ? []
                : [
                    Drift.make({
                      file: rootPackage.file,
                      line: lineAt(rootPackage.text)(found.start),
                      what: "a kept package's override, from vendor/alchemy/sources.json",
                      found: found.value,
                      expected: file,
                      start: found.start,
                      end: found.end,
                      text: file
                    })
                  ]
            )
          })
        ]
      })
    )
  })

  // The Cloudflare compatibility date: the app's wrangler.jsonc.
  const isWrangler = (name: string) => /^wrangler[\w.-]*\.jsonc?$/.test(name)
  const datePlan = Effect.fn("VersionSync.date")(function* (): Effect.fn.Return<Plan, RepoError> {
    const perWorkspace = yield* Effect.forEach(workspaces, (workspace) => filesIn(workspace.dir, isWrangler), {
      concurrency: 1
    })
    const configs = A.flatten(perWorkspace)
    const stating = A.filter(configs, (at) => A.isReadonlyArrayNonEmpty(stringValues("compatibility_date")(at.text)))
    const source = O.orElse(
      A.findFirst(stating, (at) => Str.startsWith("apps/")(at.file) && Str.endsWith("/wrangler.jsonc")(at.file)),
      () => A.head(stating)
    )
    if (O.isNone(source)) return nothing
    const date = A.head(stringValues("compatibility_date")(source.value.text))
    if (O.isNone(date)) return nothing
    const same = () => date.value.value
    const what = `the compatibility date, from ${source.value.file}`
    const stacks = yield* Effect.forEach(
      A.filter(workspacePackages, (at) =>
        R.has({ ...at.decoded.dependencies, ...at.decoded.devDependencies }, "alchemy")
      ),
      Effect.fnUntraced(function* (at): Effect.fn.Return<ReadonlyArray<SyncText>, RepoError> {
        const sources = yield* repo.files(repo.join(repo.dirname(at.absolute), "src"))
        return yield* Effect.forEach(A.filter(sources, Str.endsWith(".ts")), read, { concurrency: 1 })
      }),
      { concurrency: 1 }
    )
    // The Cloudflare Vite plugin's own configuration of a Worker.
    const viteConfigs = yield* Effect.forEach(
      workspaces,
      (workspace) => filesIn(workspace.dir, (name) => name === "cloudflare.config.ts"),
      { concurrency: 1 }
    )
    return mergePlans(
      A.flatten([
        A.map(
          A.filter(stating, (at) => at.file !== source.value.file),
          (at) => places({ at: at, what: what, expected: same })(/"compatibility_date"\s*:\s*"([^"]+)(?=")/g)
        ),
        A.map(A.flatten(stacks), (at) =>
          places({ at: at, what: what, expected: same })(/\bcompatibility:\s*\{\s*date:\s*"([^"]+)(?=")/g)
        ),
        A.map(A.flatten(viteConfigs), (at) =>
          places({ at: at, what: what, expected: same })(/\bcompatibilityDate:\s*"([^"]+)(?=")/g)
        )
      ])
    )
  })

  // A GitHub action: the version the check's workflow uses.
  // An action pinned by a commit is left alone: its version comment would go stale, and a commit is a choice.
  const uses = /\buses:\s*([\w./-]+)@(?![0-9a-f]{40}\b)([\w.-]+)/g
  const actionsPlan = (): Plan => {
    const source = O.orElse(
      A.findFirst(workflows, (at) => Str.endsWith("/fleet-ci.yml")(at.file)),
      () => A.findFirst(workflows, (at) => Str.endsWith("/ci.yml")(at.file))
    )
    if (O.isNone(source)) return nothing
    const pinned = R.fromIterableWith(Str.matchAll(uses)(source.value.text), (match) => [
      match[1] ?? "",
      match[2] ?? ""
    ])
    return mergePlans(
      A.flatMap(
        A.filter(workflows, (at) => at.file !== source.value.file),
        (at: SyncText) =>
          R.collect(pinned, (action, version) =>
            places({ at: at, what: `${action}'s version, from ${source.value.file}`, expected: () => version })(
              new RegExp(`\\buses:\\s*${literally(action)}@(?![0-9a-f]{40}\\b)([\\w.-]+)`, "g")
            )
          )
      )
    )
  }

  // The CLI's version, and the Effect language service's schema.
  const cliPlan = Effect.fn("VersionSync.cli")(function* (): Effect.fn.Return<Plan, RepoError> {
    const own = A.findFirst(workspacePackages, (at) => O.contains(at.decoded.name, "@beep/repo-cli"))
    if (O.isNone(own)) return nothing
    const version = own.value.decoded.version
    const entry = yield* readIfThere(repo.join(repo.dirname(own.value.absolute), "src", "bin.main.ts"))
    if (O.isNone(version) || O.isNone(entry)) return nothing
    return places({
      at: entry.value,
      what: `the CLI's version, from ${own.value.file}`,
      expected: () => version.value
    })(/\bversion:\s*"([^"]+)(?=")/g)
  })
  const schemaPlan = Effect.fn("VersionSync.schema")(function* (): Effect.fn.Return<Plan, RepoError> {
    const installed = repo.join(repo.root, "node_modules", "@effect", "tsgo", "schema.json")
    if (!(yield* repo.exists(installed))) return nothing
    const dirs = A.prepend(
      A.map(workspaces, (workspace) => workspace.dir),
      repo.root
    )
    const perDir = yield* Effect.forEach(
      dirs,
      (dir) => filesIn(dir, (name) => Str.startsWith("tsconfig")(name) && Str.endsWith(".json")(name)),
      { concurrency: 1 }
    )
    return mergePlans(
      A.map(A.flatten<ReadonlyArray<ReadonlyArray<SyncText>>>(perDir), (at) => {
        const relative = repo.relative(installed, repo.dirname(at.absolute))
        const local = Str.startsWith(".")(relative) ? relative : `./${relative}`
        return places({
          at: at,
          what: "the Effect language service's schema, from the installed @effect/tsgo",
          expected: () => local
        })(/"\$schema"\s*:\s*"(https:\/\/raw\.githubusercontent\.com\/Effect-TS\/tsgo\/[^"]+)(?=")/g)
      })
    )
  })

  const bun = yield* bunPlan()
  const effect = yield* effectPlan()
  const alchemy = yield* alchemyPlan()
  const date = yield* datePlan()
  const cli = yield* cliPlan()
  const schema = yield* schemaPlan()
  const node = yield* nodePlan()
  return mergePlans([
    bun,
    node,
    cataloguedPlan(),
    effect,
    written("@effect/tsgo", "@effect/tsgo", ["@effect/tsgo"]),
    written("TypeScript", "typescript", ["TypeScript", "typescript"]),
    written("Better Auth", "better-auth", ["Better Auth", "better-auth"]),
    alchemy,
    date,
    actionsPlan(),
    cli,
    schema
  ])
})

/**
 * `version-sync`: plans, then names, writes or lists what differs, as the mode asks.
 *
 * @category programs
 */
export const versionSync = Effect.fn("VersionSync.versionSync")(function* (
  mode: Mode
): Effect.fn.Return<ReadonlyArray<SyncFinding>, RepoError, Repo> {
  const plan = yield* versionSyncPlan()
  return yield* settle(plan, { command: "version-sync", repair: "bun run version-sync -- --write", mode })
})
