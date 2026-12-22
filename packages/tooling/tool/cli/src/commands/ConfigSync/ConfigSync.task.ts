/**
 * Configuration that repeats what the workspaces already say, derived from them instead of kept by hand. A package
 * is added in one place (a folder with a `package.json` under a `workspaces` pattern); every list and path that
 * depends on where it is and what it holds follows from that:
 *
 * **Details**
 *
 * - `sources`: `.syncpackrc.json` reads the root's `package.json` and one pattern for each `workspaces` pattern, so
 *   `deps:lint`, `deps:outdated` and `deps:update` see every package;
 * - `catalog`: the version group of `.syncpackrc.json` that holds dependencies to `catalog:` lists every name of the
 *   root's `catalog`, so `deps:lint` refuses one written as a version in a package.json;
 * - `pins`: an exact-version rule in the shared dependency configuration requires an exact catalog version.
 *   Coupled packages must have matching versions. A follower requires its lead in the catalog, and a workspace
 *   declaring either dependency must use a catalog entry. The command reports mismatches for a person to resolve.
 * - `coverage`: every folder with a `package.json` under `apps` and `packages` fits a `workspaces` pattern, and every
 *   pattern names at least one;
 * - `paths`: a `$schema`, an `extends` and a path in a script name a file that exists; one that does not, and would
 *   from the repository's root, is written for the folder it is in (the depth of the package);
 * - `references`: a solution file (`"files": []`) references every project beside it, and the root's also every
 *   project of a package that its own `tsconfig.json` leaves out; no reference names nothing; a project that has
 *   `references` lists the packages its `package.json` declares;
 * - `scripts`: a package has the scripts turbo runs for what it holds: `check` type-checks each of its projects and
 *   counts against its ceiling file, `encoded:write` writes its Encoded drift test before that check, `examples:write` writes its doc-block examples as tests before that check, `test` exists beside a
 *   `vitest.config.ts`, `lint` unless it is vendored;
 * - `tasks`: every law has its script beside it: a root task of `turbo.json` (`//#name`) in the root's
 *   `package.json`, and a law of the tooling package's `turbo.json` in that package's; `check`,
 *   `check:full` and `check:ci` run each by reading the two (`check run --tier`), so no script names them;
 * - `vendored`: the formatter leaves every vendored package alone.
 *
 * The scratchpad (`scratchpad/`) is no workspace and is not read: its experiments import every package from the
 * root's install, and `bun run check` reads it only for the import boundary, keys and private paths.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Found, FoundBlock, SyncText } from "../../Sync.rules.ts"
import {
  anchorless,
  arrayOf,
  blankComments,
  entriesOf,
  fits,
  isLocalPath,
  lineAt,
  membersOf,
  objectOf,
  placed,
  renderArray,
  stringValues,
  stringsIn,
  syncTextReaders
} from "../../Sync.rules.ts"
import { syncSpan } from "../../Sync.rules.ts"
import type { Mode } from "../../Sync.schema.ts"
import { Drift, Plan, Problem, SyncFinding, mergePlans, settle } from "../../Sync.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { docPackageScripts, isDocLedgerTask, lawPackageDir, lawsOf, rootTaskOf } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { examplesWriteScript } from "../Docs/Examples.task.ts"
import { encodedWriteTask } from "../Laws/Encoded.check.ts"
import { installedTask } from "../Patches/PatchesCheck.check.ts"
import { ToolOutcome, lastLines, outcomeOf } from "../Scratch/ScratchTools.task.ts"

/**
 * A package.json's name, workspace patterns and scripts
 *
 * **Details**
 *
 * The parts of a `package.json` the derived configuration follows from.
 *
 * @see {@link PackageManifest.Encoded} for fields such as `name` and `workspaces`
 * @category models
 */
export class PackageManifest extends S.Class<PackageManifest, { readonly brand: unique symbol }>(
  $I.id("ConfigSyncPackageManifest")
)(
  {
    name: S.String.pipe(S.annotateKey({ description: "The package's name" }), S.OptionFromOptionalKey),
    workspaces: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The workspace patterns: only the repository's root has them" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    ),
    scripts: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The package's scripts, name to command" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  },
  { description: "A package.json's name, workspace patterns and scripts" }
) {}
export declare namespace PackageManifest {
  /**
   * `PackageManifest` on the wire.
   *
   * @see {@link PackageManifest} for the schema that checks fields such as `name` and `workspaces`
   * @category models
   */
  export interface Encoded {
    readonly name?: string
    readonly workspaces?: ReadonlyArray<string>
    readonly scripts?: { readonly [key: string]: string }
  }
}

/**
 * A tsconfig's file list and project references
 *
 * **Details**
 *
 * The parts of a `tsconfig` file the references follow from.
 *
 * @see {@link TsconfigFile.Encoded} for the `references` and `files` fields
 * @category models
 */
export class TsconfigFile extends S.Class<TsconfigFile, { readonly brand: unique symbol }>($I.id("TsconfigFile"))(
  {
    files: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The files it names: an empty list makes it a solution file" }),
      S.OptionFromOptionalKey
    ),
    references: S.Struct({ path: S.String }).pipe(
      S.Array,
      S.annotateKey({ description: "The projects it references, each a file or a folder" }),
      S.OptionFromOptionalKey
    )
  },
  { description: "A tsconfig's file list and project references" }
) {
  /** Whether the tsconfig is a solution file: it references projects and names no file of its own. */
  static readonly isSolution = (config: TsconfigFile): boolean =>
    O.isSome(config.references) && O.exists(config.files, A.isReadonlyArrayEmpty)
}
export declare namespace TsconfigFile {
  /**
   * `TsconfigFile` on the wire.
   *
   * @see {@link TsconfigFile} for the schema that checks the `references` and `files` fields
   * @category models
   */
  export interface Encoded {
    readonly references?: ReadonlyArray<{ readonly path: string }>
    readonly files?: ReadonlyArray<string>
  }
}

/** A tsconfig read whole: the keys that say which files its program holds, and every other key, which says how. */
const TsconfigObject = S.Record(S.String, S.Unknown)
type TsconfigObject = typeof TsconfigObject.Type

const equivalentOptions = R.makeEquivalence<string, unknown>(Eq.asEquivalence<unknown>())

/** The keys of a tsconfig that say which files its program holds; every other key says how they are checked. */
const programKeys: ReadonlyArray<string> = ["include", "files", "exclude", "references"]

const optionsOf = (config: TsconfigObject): TsconfigObject =>
  R.filter(config, (_, key) => !A.contains(programKeys, key))

const includedBy = (config: TsconfigObject): ReadonlyArray<string> => {
  const include = config["include"]
  return A.isArray(include) ? A.filter(include, P.isString) : A.empty<string>()
}

const listsNoFiles = (config: TsconfigObject): boolean =>
  !R.has(config, "files") && !R.has(config, "exclude") && !R.has(config, "references")

/**
 * Whether a package's test project already type-checks its main project: the same options, every folder the main one
 * includes is included by the test one, and neither names files, exclusions or references. The main project is then
 * not type-checked on its own: one program holds the source and its tests, and `laws boundaries` holds what the
 * source alone proved (the src-only type check).
 */
const coveredBy: {
  (test: TsconfigObject): (main: TsconfigObject) => boolean
  (main: TsconfigObject, test: TsconfigObject): boolean
} = dual(
  2,
  (main: TsconfigObject, test: TsconfigObject): boolean =>
    listsNoFiles(main) &&
    listsNoFiles(test) &&
    equivalentOptions(optionsOf(main), optionsOf(test)) &&
    A.isReadonlyArrayNonEmpty(includedBy(main)) &&
    A.every(includedBy(main), (folder) => A.contains(includedBy(test), folder))
)

/**
 * The task names turbo.json defines
 *
 * **Details**
 *
 * The parts of `turbo.json` the root scripts follow from.
 *
 * @see {@link TurboFile.Encoded} for the `tasks` field
 * @category models
 */
export class TurboFile extends S.Class<TurboFile, { readonly brand: unique symbol }>($I.id("TurboFile"))(
  {
    tasks: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The tasks, a root task as //#name" }))
  },
  { description: "The task names turbo.json defines" }
) {}
export declare namespace TurboFile {
  /**
   * `TurboFile` on the wire.
   *
   * @see {@link TurboFile} for the schema that checks the `tasks` field
   * @category models
   */
  export interface Encoded {
    readonly tasks: { readonly [key: string]: unknown }
  }
}

/**
 * An entry of syncpack's semverGroups: what it names and the range it holds
 *
 * **Details**
 *
 * One entry of the `semverGroups` of `.syncpackrc.json`: the dependencies it names (a name, or a pattern with `*` and
 * `**`) and the range it holds them to, `""` for an exact version. syncpack gives a dependency the first entry that
 * names it.
 *
 * @see {@link SemverGroup.Encoded} for fields such as `dependencies` and `range`
 * @category models
 */
export class SemverGroup extends S.Class<SemverGroup, { readonly brand: unique symbol }>($I.id("SemverGroup"))(
  {
    dependencies: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The dependencies it names, each a name or a pattern" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    ),
    range: S.String.pipe(
      S.annotateKey({ description: "The range it holds them to: the empty string for an exact version" }),
      S.OptionFromOptionalKey
    ),
    isIgnored: S.Boolean.pipe(
      S.annotateKey({ description: "Whether syncpack leaves what it names alone" }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    )
  },
  { description: "An entry of syncpack's semverGroups: what it names and the range it holds" }
) {}
export declare namespace SemverGroup {
  /**
   * `SemverGroup` on the wire.
   *
   * @see {@link SemverGroup} for the schema that checks fields such as `dependencies` and `range`
   * @category models
   */
  export interface Encoded {
    readonly dependencies?: ReadonlyArray<string>
    readonly range?: string
    readonly isIgnored?: boolean
  }
}

/**
 * The semverGroups of .syncpackrc.json
 *
 * **Details**
 *
 * The part of `.syncpackrc.json` the pins follow from: its `semverGroups`, in order.
 *
 * @see {@link SyncpackFile.Encoded} for the `semverGroups` field
 * @see {@link SemverGroup} for how one group specifies a version policy
 * @category models
 */
export class SyncpackFile extends S.Class<SyncpackFile, { readonly brand: unique symbol }>($I.id("SyncpackFile"))(
  {
    semverGroups: SemverGroup.pipe(
      S.Array,
      S.annotateKey({ description: "The semver groups, the first that names a dependency being its group" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    )
  },
  { description: "The semverGroups of .syncpackrc.json" }
) {}
export declare namespace SyncpackFile {
  /**
   * `SyncpackFile` on the wire.
   *
   * @see {@link SyncpackFile} for the schema that checks the `semverGroups` field
   * @category models
   */
  export interface Encoded {
    readonly semverGroups?: ReadonlyArray<SemverGroup.Encoded>
  }
}

/**
 * Two catalog dependencies written at one version, and why
 *
 * **Details**
 *
 * Two dependencies of the root's catalog that are written at one version: `follows` at the version of `lead`, for the
 * reason `why` gives.
 *
 * @see {@link HeldTogether.Encoded} for fields such as `lead` and `follows`
 * @category models
 */
export class HeldTogether extends S.Class<HeldTogether, { readonly brand: unique symbol }>($I.id("HeldTogether"))(
  {
    lead: S.String.pipe(S.annotateKey({ description: "The dependency whose version the other is written at" })),
    follows: S.String.pipe(S.annotateKey({ description: "The dependency written at the lead's version" })),
    why: S.String.pipe(S.annotateKey({ description: "Why the two move together, as the refusal says it" }))
  },
  { description: "Two catalog dependencies written at one version, and why" }
) {}
export declare namespace HeldTogether {
  /**
   * `HeldTogether` on the wire.
   *
   * @see {@link HeldTogether} for the schema that checks fields such as `lead` and `follows`
   * @category models
   */
  export interface Encoded {
    readonly lead: string
    readonly follows: string
    readonly why: string
  }
}

/**
 * Lists coupled dependencies and the reason each follower must match its lead’s exact catalog version.
 *
 * **Details**
 *
 * decision: 2026-12-03-config-sync-holds-the-exact-pins
 *
 * @category constants
 */
export const heldTogether: ReadonlyArray<HeldTogether> = [
  HeldTogether.make({
    lead: "drizzle-orm",
    follows: "drizzle-kit",
    why: "drizzle-kit writes the migrations and the snapshot that drizzle-orm's tables are compared with, so the two move as one pair"
  }),
  HeldTogether.make({
    lead: "better-auth",
    follows: "@better-auth/drizzle-adapter",
    why: "the adapter is the one better-auth itself depends on, so it moves with better-auth and never alone"
  }),
  HeldTogether.make({
    lead: "better-auth",
    follows: "@better-auth/core",
    why: "the core is the one better-auth itself depends on, and the auth tables' test reads its schema diff, so it moves with better-auth and never alone"
  })
]

/** A version written exactly: `1.0.0-rc.6`, `4.2.0`, with no operator, wildcard or second bound. */
const ExactVersion = S.String.check(
  S.isPattern(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/, { expected: "an exact version" })
).pipe(
  $I.annotate("ExactVersion", { description: "A version written exactly, with no range" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A specifier that names no registry version: `catalog:`, `workspace:*`, `file:…`, an address. */
const ProtocolSpecifier = S.String.check(S.isPattern(/^[a-z][a-z+.-]*:/, { expected: "a protocol specifier" })).pipe(
  $I.annotate("ProtocolSpecifier", { description: "A specifier with a protocol, which is no registry range" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

type SyncSpan = { readonly start: number; readonly end: number }
type DriftWords = { readonly what: string; readonly found: string; readonly expected: string; readonly text: string }

const drift: {
  (span: SyncSpan, words: DriftWords): (at: SyncText) => Drift
  (at: SyncText, span: SyncSpan, words: DriftWords): Drift
} = dual(3, (at: SyncText, span: SyncSpan, words: DriftWords): Drift =>
  Drift.make({ file: at.file, line: lineAt(at.text)(span.start), start: span.start, end: span.end, ...words })
)

const one = (plan: { readonly drifts?: ReadonlyArray<Drift>; readonly problems?: ReadonlyArray<Problem> }) =>
  Plan.make({ checked: 1, ...plan })
const agreed = Plan.make({ checked: 1 })

/** Whether a stretch of a file holds a comment, which rewriting the stretch whole would lose. */
const commentIn: {
  (span: SyncSpan): (at: SyncText) => boolean
  (at: SyncText, span: SyncSpan): boolean
} = dual(
  2,
  (at: SyncText, span: SyncSpan): boolean =>
    Str.slice(span.start, span.end)(at.text) !== Str.slice(span.start, span.end)(blankComments(at.text))
)

/**
 * A list or an object rewritten whole, or, when it holds a comment that the rewrite would lose, a problem that says
 * what to change by hand.
 */
const blockDrift: {
  (span: SyncSpan, words: DriftWords): (at: SyncText) => Plan
  (at: SyncText, span: SyncSpan, words: DriftWords): Plan
} = dual(3, (at: SyncText, span: SyncSpan, words: DriftWords): Plan =>
  commentIn(at, span)
    ? Plan.make({
        checked: 1,
        problems: [
          Problem.make({
            file: at.file,
            message: `line ${lineAt(at.text)(span.start)}: ${words.what} differs (found ${words.found}; expected ${words.expected}), and writing it would lose the comment inside it: change it by hand`
          })
        ]
      })
    : Plan.make({ checked: 1, drifts: [drift(at, span, words)] })
)
const nothing = Plan.make({ checked: 0 })
const quoted = (value: string) => `"${value}"`
const listed = (values: ReadonlyArray<string>) => (A.isReadonlyArrayEmpty(values) ? "nothing" : A.join(values, ", "))
const inside = (block: FoundBlock) => (found: Found) => found.start > block.start && found.end < block.end
const projectName = /^tsconfig\.[\w-]+\.json$/
const base = "tsconfig.base.json"
/** The project that holds a package's tests beside its source. */
const testProject = "tsconfig.test.json"

/**
 * Compares every derived list and path with what the workspaces say, and writes nothing.
 *
 * @category programs
 */
export const configSyncPlan = Effect.fn("ConfigSync.plan")(function* (): Effect.fn.Return<Plan, RepoError, Repo> {
  const repo = yield* Repo
  const { read, readIfThere } = syncTextReaders("ConfigSync")(repo)
  const fromHere: {
    (target: string): (dir: string) => string
    (dir: string, target: string): string
  } = dual(2, (dir: string, target: string) => {
    const relative = repo.relative(target, dir)
    return Str.startsWith(".")(relative) ? relative : `./${relative}`
  })

  const rootPackage = yield* read(repo.join(repo.root, "package.json"))
  const rootManifest = yield* decodeJsonc(PackageManifest)(rootPackage.file, rootPackage.text)
  const patterns = rootManifest.workspaces ?? []
  const byFolder = Order.mapInput(Order.String, (workspace: Workspace) => workspace.dir)
  const unsorted = yield* repo.workspaces
  const workspaces = A.sort(unsorted, byFolder)
  const folderOf = (workspace: Workspace) => repo.relative(workspace.dir, repo.root)

  // sources: what syncpack reads is the root and one pattern for each workspace pattern.
  const sourcesPlan = Effect.fn("ConfigSync.sources")(function* (): Effect.fn.Return<Plan, RepoError> {
    const config = yield* readIfThere(repo.join(repo.root, ".syncpackrc.json"))
    if (O.isNone(config)) return nothing
    const expected = A.prepend(
      A.map(patterns, (pattern) => `${pattern}/package.json`),
      "package.json"
    )
    const block = arrayOf("source")(config.value.text)
    if (O.isNone(block)) {
      return Plan.make({
        checked: 1,
        problems: [
          Problem.make({
            file: config.value.file,
            message: `has no "source" list: add "source": [] and run \`bun run config-sync\`, or syncpack reads only the packages it guesses`
          })
        ]
      })
    }
    const found = A.map(stringsIn(block.value)(config.value.text), (entry) => entry.value)
    if (A.join(found, "\n") === A.join(expected, "\n")) return agreed
    return blockDrift(config.value, block.value, {
      what: "`source`, from the `workspaces` of package.json",
      found: listed(found),
      expected: listed(expected),
      text: renderArray(block.value)(A.map(expected, quoted))
    })
  })

  /** Writes the list alone, or expands the group when its single line no longer fits. */
  const catalogGroupDrift = ({
    config,
    group,
    list,
    members,
    span,
    opens,
    words,
    items,
    array
  }: {
    readonly config: SyncText
    readonly group: { readonly start: number; readonly end: number }
    readonly list: { readonly start: number; readonly end: number }
    readonly members: ReadonlyArray<{ readonly start: number; readonly end: number }>
    readonly span: FoundBlock
    readonly opens: number
    readonly words: { readonly what: string; readonly found: string; readonly expected: string }
    readonly items: ReadonlyArray<string>
    readonly array: string
  }): Plan => {
    const text = config.text
    const onOneLine = !Str.includes("\n")(Str.slice(group.start, opens)(text))
    if (!onOneLine || !Str.includes("\n")(array)) return blockDrift(config, span, { ...words, text: array })
    // A group written on one line whose list no longer fits there: the formatter leaves such a group one key a line,
    // so the whole group is written that way, not a list broken inside a line.
    const key = '"dependencies": '
    const inner = `${span.indent}  `
    const body = A.map(members, (member) =>
      member.start === list.start
        ? `${key}${renderArray({ indent: inner, before: inner.length + key.length, after: 1 })(items)}`
        : Str.slice(member.start, member.end)(text)
    )
    return blockDrift(config, group, {
      ...words,
      text: `{\n${A.join(
        A.map(body, (member) => `${inner}${member}`),
        ",\n"
      )}\n${span.indent}}`
    })
  }

  // catalog: syncpack holds every dependency the root's catalog names to `catalog:`, so the group's list is the
  // catalog's names. A name missing from it could be written as a version in one package.json and nothing would say.
  const catalogPlan = Effect.fn("ConfigSync.catalog")(function* (): Effect.fn.Return<Plan, RepoError> {
    const config = yield* readIfThere(repo.join(repo.root, ".syncpackrc.json"))
    const catalog = objectOf("catalog")(rootPackage.text)
    if (O.isNone(config) || O.isNone(catalog)) return nothing
    const expected = A.sort(
      A.map(entriesOf(catalog.value)(rootPackage.text), ([name]) => name.value),
      Order.String
    )
    const text = config.value.text
    const missing = Plan.make({
      checked: 1,
      problems: [
        Problem.make({
          file: config.value.file,
          message: `has no version group that holds the catalog: add { "label": "...", "policy": "catalog", "dependencies": [], "dependencyTypes": ["prod", "dev", "peer"] } to "versionGroups" and run \`bun run config-sync\`, or a dependency of the root's catalog can be written as a version in one package.json`
        })
      ]
    })
    // The group is the item of `versionGroups` that says `"policy": "catalog"` itself, whatever order its keys are
    // in and whatever else it holds; its list is that item's own `dependencies`.
    const blanked = blankComments(text)
    const written = (member: { readonly start: number; readonly end: number }) =>
      Str.slice(member.start, member.end)(blanked)
    const group = O.flatMap(arrayOf("versionGroups")(text), (groups) =>
      A.findFirst(
        membersOf(groups)(text),
        (item) =>
          Str.startsWith("{")(written(item)) &&
          A.some(membersOf(item)(text), (member) => /^"policy"\s*:\s*"catalog"$/.test(written(member)))
      )
    )
    if (O.isNone(group)) return missing
    const members = membersOf(group.value)(text)
    const list = A.findFirst(members, (member) => /^"dependencies"\s*:\s*\[/.test(written(member)))
    if (O.isNone(list)) return missing
    const opens = list.value.start + O.getOrElse(Str.indexOf("[")(written(list.value)), () => 0)
    const span = placed({ start: opens, end: list.value.end })(text)
    const found = A.map(stringsIn(span)(text), (entry) => entry.value)
    if (A.join(found, "\n") === A.join(expected, "\n")) return agreed
    const words = {
      what: "the catalog group's `dependencies`, from the `catalog` of package.json",
      found: listed(found),
      expected: listed(expected)
    }
    const items = A.map(expected, quoted)
    const array = renderArray(span)(items)
    return catalogGroupDrift({
      config: config.value,
      group: group.value,
      list: list.value,
      members,
      span,
      opens,
      words,
      items,
      array
    })
  })

  // pins: an entry of the root's catalog whose semverGroups entry pins it exact is written as an exact version, and
  // each pair of `heldTogether` the catalog names is written at one version. No command can know which version was
  // meant, so each is a problem for a person.
  const pinsPlan = Effect.fn("ConfigSync.pins")(function* (): Effect.fn.Return<Plan, RepoError> {
    const catalog = objectOf("catalog")(rootPackage.text)
    if (O.isNone(catalog)) return nothing
    const entries = entriesOf(catalog.value)(rootPackage.text)
    const config = yield* readIfThere(repo.join(repo.root, ".syncpackrc.json"))
    const groups = O.isNone(config)
      ? A.empty<SemverGroup>()
      : (yield* decodeJsonc(SyncpackFile)(config.value.file, config.value.text)).semverGroups
    const lineOf = (found: Found) => lineAt(rootPackage.text)(found.start)
    // The group syncpack gives a name: the first that names it, when it pins exact and is not ignored.
    const exactGroupOf = (name: string): O.Option<SemverGroup> =>
      O.filter(
        A.findFirst(groups, (group) => A.some(group.dependencies, (pattern) => fits(pattern)(name))),
        (group) => !group.isIgnored && O.contains(group.range, "")
      )
    // Each name of a pair is held exact whatever .syncpackrc.json says, so a commit that widens a pin cannot turn the
    // rule off by editing, ignoring or removing the group that names it.
    const heldNames = A.dedupe(A.flatMap(heldTogether, (pair) => [pair.lead, pair.follows]))
    const pinned = A.filterMap(
      entries,
      Filter.fromPredicateOption(([name, value]) =>
        exactGroupOf(name.value).pipe(
          O.flatMap((group) =>
            O.map(
              A.findFirst(group.dependencies, (pattern) => fits(pattern)(name.value)),
              (pattern) => ({
                name,
                value,
                why: `.syncpackrc.json pins it exact (the semverGroups entry that names "${pattern}")`
              })
            )
          ),
          O.orElse(() =>
            A.contains(heldNames, name.value)
              ? O.some({
                  name,
                  value,
                  why: "config-sync holds it exact, as one of a pair written at one version (docs/standards/tables.md, TB-1)"
                })
              : O.none()
          )
        )
      )
    )
    const ranged = A.filter(pinned, ({ value }) => !ExactVersion.is(value.value) && !ProtocolSpecifier.is(value.value))
    const rangeProblems = A.map(ranged, ({ name, value, why }) => {
      const bare = Str.replace(/^[\^~=v]+/, "")(value.value)
      const write = ExactVersion.is(bare) ? `write "${bare}"` : "write the exact version it is held at"
      return Problem.make({
        file: rootPackage.file,
        message: `line ${lineOf(value)}: the catalog's "${name.value}" is "${value.value}", a range, and ${why}: ${write}`
      })
    })
    // A name of a pair is held only in the catalog: one declared by a package while the catalog does not name it would
    // escape both the range and the pair, and version-sync too.
    const catalogNames = A.map(entries, ([name]) => name.value)
    const rootDeclares = yield* repo.json(Manifest)(rootPackage.file)
    const declarers = A.prepend(
      A.map(workspaces, (workspace) => ({
        file: repo.relative(repo.join(workspace.dir, "package.json"), repo.root),
        names: Manifest.dependencyNames(workspace.manifest)
      })),
      { file: rootPackage.file, names: Manifest.dependencyNames(rootDeclares) }
    )
    const outsideProblems = A.flatMap(declarers, ({ file, names }) =>
      A.map(
        A.filter(A.dedupe(names), (name) => A.contains(heldNames, name) && !A.contains(catalogNames, name)),
        (name) =>
          Problem.make({
            file,
            message: `declares "${name}", which the root's catalog does not name: it is held there at one exact version with its pair (docs/standards/tables.md, TB-1). Write it in the catalog and ask for it as "catalog:"`
          })
      )
    )
    // The one that follows is never in the catalog without its lead, or the pair is asked of nothing.
    const loneProblems = A.flatMap(heldTogether, (pair) =>
      A.contains(catalogNames, pair.follows) && !A.contains(catalogNames, pair.lead)
        ? A.map(
            A.filter(entries, ([name]) => name.value === pair.follows),
            ([, value]) =>
              Problem.make({
                file: rootPackage.file,
                message: `line ${lineOf(value)}: the catalog names "${pair.follows}" but not "${pair.lead}": ${pair.why}. Write "${pair.lead}" in the catalog at the same version`
              })
          )
        : A.empty<Problem>()
    )
    const versionOf = (wanted: string): O.Option<Found> =>
      O.map(
        A.findFirst(entries, ([name]) => name.value === wanted),
        ([, value]) => value
      )
    const pairs = A.filterMap(
      heldTogether,
      Filter.fromPredicateOption((pair) =>
        O.all({ pair: O.some(pair), lead: versionOf(pair.lead), follows: versionOf(pair.follows) })
      )
    )
    const pairProblems = A.map(
      A.filter(pairs, ({ lead, follows }) => lead.value !== follows.value),
      ({ pair, lead, follows }) =>
        Problem.make({
          file: rootPackage.file,
          message: `line ${lineOf(follows)}: the catalog's "${pair.follows}" is "${follows.value}" and "${pair.lead}" is "${lead.value}": ${pair.why}. Write both at one version`
        })
    )
    return Plan.make({
      checked: pinned.length + pairs.length + declarers.length,
      problems: A.flatten([rangeProblems, pairProblems, loneProblems, outsideProblems])
    })
  })

  // coverage: every package fits a workspace pattern, and every pattern names a package.
  const folders = A.map(workspaces, folderOf)
  const coverage = Plan.make({
    checked: folders.length + patterns.length,
    problems: A.appendAll(
      A.map(
        A.filter(folders, (folder) => !A.some(patterns, (pattern) => fits(pattern)(folder))),
        (folder) =>
          Problem.make({
            file: `${folder}/package.json`,
            message: `is a package no \`workspaces\` pattern of the root's package.json covers: bun does not install it, and \`deps:lint\` and \`deps:update\` do not read it. Add a pattern for it`
          })
      ),
      A.map(
        A.filter(patterns, (pattern) => !A.some(folders, fits(pattern))),
        (pattern) =>
          Problem.make({
            file: "package.json",
            message: `the \`workspaces\` pattern "${pattern}" names no package: remove it, or the package it was written for has moved`
          })
      )
    )
  })

  /** The remedy depends on whether the path could be rooted at another depth. */
  const missingPathMessage = ({
    at,
    found,
    what,
    climbs
  }: {
    readonly at: SyncText
    readonly found: Found
    readonly what: string
    readonly climbs: boolean
  }): string =>
    climbs
      ? `line ${lineAt(at.text)(found.start)}: ${what} names ${found.value}, which does not exist here or from the repository's root (run \`bun install\` if it is an installed package's file)`
      : `line ${lineAt(at.text)(found.start)}: ${what} names ${found.value}, which is not beside it: write the file's new name`

  // paths: a `$schema`, an `extends` and a path in a script name a file that exists.
  const repairedPath: {
    (found: Found, what: string): (at: SyncText) => Effect.Effect<Plan, RepoError>
    (at: SyncText, found: Found, what: string): Effect.Effect<Plan, RepoError>
  } = dual(
    3,
    Effect.fn("ConfigSync.repairedPath")(function* (
      at: SyncText,
      found: Found,
      what: string
    ): Effect.fn.Return<Plan, RepoError> {
      if (!isLocalPath(found.value) && !Str.startsWith("../")(found.value)) return nothing
      const dir = repo.dirname(at.absolute)
      if (yield* repo.exists(repo.resolve(dir, found.value))) return agreed
      const fromRoot = repo.join(repo.root, anchorless(found.value))
      // Only a path that climbs to a parent folder or names an installed file can have the wrong depth; a path from
      // the file's own folder names that folder, so when nothing is there, the file was moved or renamed, and the root's file of that name is
      // another file.
      const climbs = Str.startsWith("../")(found.value) || Str.startsWith("node_modules/")(found.value)
      if (!climbs || !(yield* repo.exists(fromRoot))) {
        return one({
          problems: [
            Problem.make({
              file: at.file,
              message: missingPathMessage({ at, found, what, climbs })
            })
          ]
        })
      }
      const expected = fromHere(dir, fromRoot)
      return one({
        drifts: [
          drift(at, found, { what: `${what}, from the folder's depth`, found: found.value, expected, text: expected })
        ]
      })
    })
  )
  const configPaths = Effect.fn("ConfigSync.configPaths")(function* (dir: string): Effect.fn.Return<Plan, RepoError> {
    const entries = yield* repo.entries(dir)
    const configs = A.filter(
      entries,
      (entry) =>
        !entry.directory &&
        entry.name !== "package.json" &&
        (Str.endsWith(".json")(entry.name) || Str.endsWith(".jsonc")(entry.name))
    )
    const plans = yield* Effect.forEach(
      configs,
      Effect.fnUntraced(function* (entry): Effect.fn.Return<Plan, RepoError> {
        const at = yield* read(entry.path)
        const schema = yield* Effect.forEach(
          stringValues("$schema")(at.text),
          (found) => repairedPath(at, found, "`$schema`"),
          { concurrency: 1 }
        )
        const single = stringValues("extends")(at.text)
        const several = O.match(arrayOf("extends")(at.text), {
          onNone: () => A.empty<Found>(),
          onSome: (block) => stringsIn(block)(at.text)
        })
        const parents = yield* Effect.forEach(
          A.appendAll(single, several),
          (found) => repairedPath(at, found, "`extends`"),
          { concurrency: 1 }
        )
        return mergePlans(A.appendAll(schema, parents))
      }),
      { concurrency: 1 }
    )
    return mergePlans(plans)
  })
  const scriptPaths = Effect.fn("ConfigSync.scriptPaths")(function* (
    workspace: Workspace
  ): Effect.fn.Return<Plan, RepoError> {
    const at = yield* read(repo.join(workspace.dir, "package.json"))
    const block = objectOf("scripts")(at.text)
    if (O.isNone(block)) return nothing
    const plans = yield* Effect.forEach(
      A.flatMap(stringsIn(block.value)(at.text), (script) =>
        A.map(A.fromIterable(Str.matchAll(/(?<![\w./-])(?:\.\.\/)+[\w.@/-]+/g)(script.value)), (match) =>
          syncSpan.string.make({
            value: match[0],
            start: script.start + (match.index ?? 0),
            end: script.start + (match.index ?? 0) + match[0].length
          })
        )
      ),
      (found) => repairedPath(at, found, "a script's path"),
      { concurrency: 1 }
    )
    return mergePlans(plans)
  })
  const dirs = A.prepend(
    A.map(workspaces, (workspace) => workspace.dir),
    repo.root
  )
  const inConfigs = yield* Effect.forEach(dirs, configPaths, { concurrency: 1 })
  const inScripts = yield* Effect.forEach(workspaces, scriptPaths, { concurrency: 1 })
  const paths = mergePlans(A.appendAll(inConfigs, inScripts))

  // references: what each solution file and each project with references names.
  const tsconfigOf = Effect.fn("ConfigSync.tsconfigOf")(function* (
    absolute: string
  ): Effect.fn.Return<O.Option<{ readonly at: SyncText; readonly config: TsconfigFile }>, RepoError> {
    const at = yield* readIfThere(absolute)
    if (O.isNone(at)) return O.none<{ readonly at: SyncText; readonly config: TsconfigFile }>()
    const config = yield* decodeJsonc(TsconfigFile)(at.value.file, at.value.text)
    return O.some({ at: at.value, config })
  })
  // Whether a package's test project holds its main project with the same options (`coveredBy`).
  const mainCoveredIn = Effect.fn("ConfigSync.mainCoveredIn")(function* (
    dir: string
  ): Effect.fn.Return<boolean, RepoError> {
    const main = yield* read(repo.join(dir, "tsconfig.json"))
    const test = yield* read(repo.join(dir, testProject))
    const mainConfig = yield* decodeJsonc(TsconfigObject)(main.file, main.text)
    const testConfig = yield* decodeJsonc(TsconfigObject)(test.file, test.text)
    return coveredBy(mainConfig, testConfig)
  })
  const projectsOf = Effect.fn("ConfigSync.projectsOf")(function* (
    dir: string
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const entries = yield* repo.entries(dir)
    return A.sort(
      A.filter(
        A.map(
          A.filter(entries, (entry) => !entry.directory),
          (entry) => entry.name
        ),
        (name) => projectName.test(name) && name !== base
      ),
      Order.String
    )
  })
  const solutionOf = Effect.fn("ConfigSync.solutionOf")(function* (
    dir: string
  ): Effect.fn.Return<O.Option<{ readonly at: SyncText; readonly config: TsconfigFile }>, RepoError> {
    const main = yield* tsconfigOf(repo.join(dir, "tsconfig.json"))
    return O.filter(main, (found) => TsconfigFile.isSolution(found.config))
  })
  const referencesDrift: {
    (
      at: SyncText,
      config: TsconfigFile,
      wanted: ReadonlyArray<string>,
      keepOthers: boolean,
      what: string
    ): (dir: string) => Effect.Effect<Plan>
    (
      dir: string,
      at: SyncText,
      config: TsconfigFile,
      wanted: ReadonlyArray<string>,
      keepOthers: boolean,
      what: string
    ): Effect.Effect<Plan>
  } = dual(
    6,
    Effect.fn("ConfigSync.referencesDrift")(function* (
      dir: string,
      at: SyncText,
      config: TsconfigFile,
      wanted: ReadonlyArray<string>,
      keepOthers: boolean,
      what: string
    ): Effect.fn.Return<Plan, RepoError> {
      const block = arrayOf("references")(at.text)
      if (O.isNone(block)) return nothing
      const written = config.references.pipe(
        O.getOrElse(A.empty),
        A.map((reference) => reference.path)
      )
      const resolving = yield* Effect.filter(written, (path) => repo.exists(repo.resolve(dir, path)), {
        concurrency: 1
      })
      const target = (path: string) => repo.resolve(dir, path)
      const kept = keepOthers
        ? resolving
        : A.filter(resolving, (path) => A.some(wanted, (want) => target(want) === target(path)))
      const expected = A.appendAll(
        kept,
        A.filter(wanted, (want) => !A.some(kept, (path) => target(path) === target(want)))
      )
      if (A.join(written, "\n") === A.join(expected, "\n")) return agreed
      return blockDrift(at, block.value, {
        what,
        found: listed(written),
        expected: listed(expected),
        text: renderArray(block.value)(A.map(expected, (path) => `{ "path": ${quoted(path)} }`))
      })
    })
  )
  const solutions = yield* Effect.forEach(
    dirs,
    Effect.fnUntraced(function* (dir): Effect.fn.Return<Plan, RepoError> {
      const solution = yield* solutionOf(dir)
      if (O.isNone(solution)) return nothing
      const own = yield* projectsOf(dir)
      const beside = A.map(own, (name) => `./${name}`)
      const perPackage = yield* Effect.forEach(
        dir === repo.root ? workspaces : A.empty<Workspace>(),
        Effect.fnUntraced(function* (workspace): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
          const theirs = yield* solutionOf(workspace.dir)
          if (O.isSome(theirs)) return A.empty<string>()
          const names = yield* projectsOf(workspace.dir)
          return A.map(names, (name) => `./${folderOf(workspace)}/${name}`)
        }),
        { concurrency: 1 }
      )
      const below = A.flatten(perPackage)
      return yield* referencesDrift(
        dir,
        solution.value.at,
        solution.value.config,
        A.appendAll(beside, below),
        true,
        dir === repo.root
          ? "`references`, from the projects beside it and each package's projects other than its tsconfig.json"
          : "`references`, from the projects beside it"
      )
    }),
    { concurrency: 1 }
  )

  const turbo = yield* readIfThere(repo.join(repo.root, "turbo.json"))
  const taskNames = O.isSome(turbo)
    ? R.keys((yield* decodeJsonc(TurboFile)(turbo.value.file, turbo.value.text)).tasks)
    : []
  const modelsEnabled = A.contains(taskNames, "docs:model")
  /** Project files requiring their own compiler invocation. */
  const independentlyChecked = ({
    hasMain,
    mainCovered,
    others
  }: {
    readonly hasMain: boolean
    readonly mainCovered: boolean
    readonly others: ReadonlyArray<string>
  }): ReadonlyArray<string> =>
    A.map(A.appendAll(hasMain && !mainCovered ? ["tsconfig.json"] : [], others), (name) => `tsrs -p ${name}`)

  /** Type-check commands for the projects and ceiling held by one workspace. */
  const projectScripts = Effect.fn("ConfigSync.projectScripts")(function* (
    dir: string
  ): Effect.fn.Return<{ readonly hasMain: boolean; readonly steps: ReadonlyArray<string> }, RepoError> {
    const has = (name: string) => repo.exists(repo.join(dir, name))
    const solution = yield* solutionOf(dir)
    const hasMain = yield* has("tsconfig.json")
    const others = yield* projectsOf(dir)
    // The main project needs no program of its own when the test project holds it with the same options.
    const mainCovered =
      hasMain && O.isNone(solution) && A.contains(others, testProject) ? yield* mainCoveredIn(dir) : false
    const typeChecks = O.isSome(solution) ? ["tsrs -b"] : independentlyChecked({ hasMain, mainCovered, others })
    const hasCeiling = yield* has("strict-ceiling.json")
    const steps = A.appendAll(typeChecks, hasCeiling ? ["beep-cli quality strict strict-ceiling.json"] : [])
    return { hasMain, steps }
  })

  /** Generated type and example scripts are required only when there are check steps. */
  const generatedScripts = (steps: ReadonlyArray<string>): ReadonlyArray<readonly [string, string]> =>
    A.isReadonlyArrayEmpty(steps) ? [] : [encodedWriteTask, ["examples:write", examplesWriteScript]]

  /** Whether documentation models are generated for the package. */
  const modelScripts = (hasMain: boolean): ReadonlyArray<readonly [string, string]> =>
    hasMain && modelsEnabled ? R.toEntries(docPackageScripts) : []

  /** Scripts turbo expects for the projects and files a workspace holds. */
  const packageScripts = Effect.fn("ConfigSync.packageScripts")(function* ({
    dir,
    hasMain,
    steps
  }: {
    readonly dir: string
    readonly hasMain: boolean
    readonly steps: ReadonlyArray<string>
  }): Effect.fn.Return<ReadonlyArray<readonly [string, string]>, RepoError> {
    const has = (name: string) => repo.exists(repo.join(dir, name))
    const hasLintConfig = yield* has(".oxlintrc.json")
    const isVendored = yield* has("vendor.json")
    const linted = hasLintConfig || !isVendored
    const tested = yield* has("vitest.config.ts")
    const lintFolders = yield* Effect.filter(["src", "test"], has, { concurrency: 1 })
    return A.flatten([
      A.isReadonlyArrayEmpty(steps) ? [] : [["check", A.join(steps, " && ")] as const],
      modelScripts(hasMain),
      generatedScripts(steps),
      linted ? [["lint", `oxlint --quiet ${A.join(lintFolders, " ")}`] as const] : [],
      tested ? [["test", "vitest run"] as const] : []
    ])
  })

  /** Corrects documentation scripts that already exist with a different command. */
  const documentationScriptDrifts = ({
    at,
    block,
    enabled
  }: {
    readonly at: SyncText
    readonly block: FoundBlock
    readonly enabled: boolean
  }): ReadonlyArray<Drift> =>
    enabled
      ? A.flatMap(R.toEntries(docPackageScripts), ([name, command]) =>
          A.map(
            A.filter(stringValues(name)(at.text), (found) => inside(block)(found) && found.value !== command),
            (found) =>
              drift(at, found, {
                what: `the ${name} documentation script`,
                found: found.value,
                expected: command,
                text: command
              })
          )
        )
      : []

  /** Completes the check command with steps that are not yet written. */
  const checkScriptDrifts = ({
    at,
    block,
    steps
  }: {
    readonly at: SyncText
    readonly block: FoundBlock
    readonly steps: ReadonlyArray<string>
  }): ReadonlyArray<Drift> => {
    const written = A.findFirst(stringValues("check")(at.text), inside(block))
    const absent = O.match(written, {
      onNone: () => A.empty<string>(),
      onSome: (check) => A.filter(steps, (step) => !Str.includes(step)(check.value))
    })
    return O.match(written, {
      onNone: () => A.empty<Drift>(),
      onSome: (check) =>
        A.isReadonlyArrayEmpty(absent)
          ? A.empty<Drift>()
          : A.of(
              drift(
                at,
                { start: check.end, end: check.end },
                {
                  what: "the `check` script, from the package's projects and ceiling file",
                  found: `without ${listed(absent)}`,
                  expected: `with ${listed(absent)}`,
                  text: A.join(
                    A.map(absent, (step) => ` && ${step}`),
                    ""
                  )
                }
              )
            )
    })
  }

  // scripts: a package has the scripts turbo runs for what it holds.
  const scripts = yield* Effect.forEach(
    workspaces,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<Plan, RepoError> {
      const at = yield* read(repo.join(workspace.dir, "package.json"))
      const manifest = yield* decodeJsonc(PackageManifest)(at.file, at.text)
      const { hasMain, steps } = yield* projectScripts(workspace.dir)
      const wantedScripts = yield* packageScripts({ dir: workspace.dir, hasMain, steps })
      const own = manifest.scripts
      const missing = A.filter(wantedScripts, ([name]) => !R.has(own, name))
      const block = objectOf("scripts")(at.text)
      if (O.isNone(block)) {
        return Plan.make({
          checked: wantedScripts.length,
          problems: A.isReadonlyArrayEmpty(missing)
            ? []
            : [
                Problem.make({
                  file: at.file,
                  message: `has no "scripts", and turbo runs ${listed(A.map(missing, ([name]) => name))} in a package like it: add "scripts": {} and run \`bun run config-sync\``
                })
              ]
        })
      }
      const docEdits = documentationScriptDrifts({ at, block: block.value, enabled: hasMain && modelsEnabled })
      const empty = R.isEmptyReadonlyRecord(own)
      const added = A.map(missing, ([name, command]) => `${block.value.indent}  ${quoted(name)}: ${quoted(command)}`)
      const adding = A.isReadonlyArrayEmpty(missing)
        ? A.empty<Drift>()
        : A.of(
            drift(
              at,
              { start: block.value.start + 1, end: block.value.start + 1 },
              {
                what: "`scripts`, from what the package holds",
                found: `no ${listed(A.map(missing, ([name]) => name))}`,
                expected: listed(A.map(missing, ([name, command]) => `${name}: ${command}`)),
                text: empty ? `\n${A.join(added, ",\n")}\n${block.value.indent}` : `\n${A.join(added, ",\n")},`
              }
            )
          )
      const completing = checkScriptDrifts({ at, block: block.value, steps })
      return Plan.make({
        checked: wantedScripts.length + steps.length,
        drifts: [...adding, ...completing, ...docEdits]
      })
    }),
    { concurrency: 1 }
  )

  const docDependencies = Effect.fn("ConfigSync.docDependencies")(function* (): Effect.fn.Return<Plan, RepoError> {
    if (!modelsEnabled || O.isNone(turbo)) return nothing
    const at = turbo.value
    const producers = yield* Effect.filter(workspaces, (pkg) => repo.exists(repo.join(pkg.dir, "tsconfig.json")))
    const names = A.sort(
      A.filterMap(
        producers,
        Filter.fromPredicateOption((pkg) => pkg.manifest.name)
      ),
      Order.String
    )
    const dependencies = A.filter(taskNames, (task) => task === "doc-findings" || isDocLedgerTask(task))
    return mergePlans(
      A.map(dependencies, (task) => {
        const links = task === "doc-findings"
        const script = links ? "docs:model" : "doc-findings"
        const expected = [links ? "docs:model" : installedTask, ...A.map(names, (name) => `${name}#${script}`)]
        const location = O.flatMap(objectOf(task)(at.text), (outer) =>
          O.map(arrayOf("dependsOn")(Str.slice(outer.start, outer.end)(at.text)), (inner) =>
            placed({ start: outer.start + inner.start, end: outer.start + inner.end })(at.text)
          )
        )
        if (O.isNone(location))
          return one({
            problems: [
              Problem.make({
                file: at.file,
                message: `Add "dependsOn": [] to ${task} so config-sync can write its package dependencies`
              })
            ]
          })
        const found = A.map(stringsIn(location.value)(at.text), (entry) => entry.value)
        if (A.join(found, "\n") === A.join(expected, "\n")) return agreed
        return blockDrift(at, location.value, {
          what: `the package tasks for ${task}`,
          found: listed(found),
          expected: listed(expected),
          text: renderArray(location.value)(A.map(expected, quoted))
        })
      })
    )
  })

  // Each Turbo law needs a script in its owning package. The tier runner discovers laws from the task definitions.
  const tasksPlan = Effect.fn("ConfigSync.tasks")(function* (): Effect.fn.Return<Plan, RepoError> {
    if (O.isNone(turbo)) return nothing
    const config = yield* decodeJsonc(TurboFile)(turbo.value.file, turbo.value.text)
    const rootTasks = A.filterMap(
      R.keys(config.tasks),
      Filter.fromPredicateOption((key) => rootTaskOf(key))
    )
    const unscripted = A.map(
      A.filter(rootTasks, (name) => !R.has(rootManifest.scripts, name)),
      (name) =>
        Problem.make({
          file: "turbo.json",
          message: `defines the root task //#${name} and the root's package.json has no script "${name}": add the script, or remove the task`
        })
    )
    const ownTurbo = yield* readIfThere(repo.join(repo.root, lawPackageDir, "turbo.json"))
    const ownPackage = yield* readIfThere(repo.join(repo.root, lawPackageDir, "package.json"))
    if (O.isNone(ownTurbo) || O.isNone(ownPackage)) {
      return Plan.make({ checked: rootTasks.length, drifts: A.empty<Drift>(), problems: unscripted })
    }
    const own = yield* decodeJsonc(TurboFile)(ownTurbo.value.file, ownTurbo.value.text)
    const ownManifest = yield* decodeJsonc(PackageManifest)(ownPackage.value.file, ownPackage.value.text)
    const laws = lawsOf({ root: R.keys(config.tasks), own: R.keys(own.tasks) })
    const lawsUnscripted = A.map(
      A.filter(laws, (name) => !R.has(ownManifest.scripts, name)),
      (name) =>
        Problem.make({
          file: ownTurbo.value.file,
          message: `declares the law ${name} and ${ownPackage.value.file} has no script "${name}": add the script, or remove the task`
        })
    )
    return Plan.make({
      checked: rootTasks.length + laws.length,
      drifts: A.empty<Drift>(),
      problems: A.appendAll(unscripted, lawsUnscripted)
    })
  })

  // vendored: the formatter leaves every vendored package alone.
  const vendoredPlan = Effect.fn("ConfigSync.vendored")(function* (): Effect.fn.Return<Plan, RepoError> {
    const config = yield* readIfThere(repo.join(repo.root, ".oxfmtrc.json"))
    if (O.isNone(config)) return nothing
    const kit = yield* Effect.filter(workspaces, (workspace) => repo.exists(repo.join(workspace.dir, "vendor.json")), {
      concurrency: 1
    })
    const wanted = A.map(kit, (workspace) => `${folderOf(workspace)}/**`)
    const block = arrayOf("ignorePatterns")(config.value.text)
    const written = O.match(block, {
      onNone: () => A.empty<string>(),
      onSome: (found) => A.map(stringsIn(found)(config.value.text), (entry) => entry.value)
    })
    const missing = A.filter(wanted, (pattern) => !A.contains(written, pattern))
    // A package that stops being vendored is the repository's own code again, so the formatter reads it again.
    const ownCode = A.map(
      A.filter(workspaces, (workspace) => !A.contains(wanted, `${folderOf(workspace)}/**`)),
      (workspace) => `${folderOf(workspace)}/**`
    )
    const stale = A.filter(written, (pattern) => A.contains(ownCode, pattern))
    if (A.isReadonlyArrayEmpty(missing) && A.isReadonlyArrayEmpty(stale)) {
      return Plan.make({ checked: wanted.length })
    }
    return O.match(block, {
      onNone: () =>
        Plan.make({
          checked: wanted.length,
          problems: [
            Problem.make({
              file: config.value.file,
              message: `has no "ignorePatterns" list, and the vendored packages must not be reformatted: add ${listed(A.map(missing, quoted))}`
            })
          ]
        }),
      onSome: (found) =>
        blockDrift(config.value, found, {
          what: "`ignorePatterns`, from the packages with a vendor.json",
          found: A.join(
            A.appendAll(
              A.isReadonlyArrayEmpty(missing) ? [] : [`without ${listed(missing)}`],
              A.isReadonlyArrayEmpty(stale) ? [] : [`with ${listed(stale)}, which is no vendored package`]
            ),
            ", "
          ),
          expected: "every vendored package, and no package of the repository's own",
          text: renderArray(found)(
            A.map(
              A.appendAll(
                A.filter(written, (pattern) => !A.contains(stale, pattern)),
                missing
              ),
              quoted
            )
          )
        })
    })
  })

  const sources = yield* sourcesPlan()
  const catalogued = yield* catalogPlan()
  const pins = yield* pinsPlan()
  const tasks = yield* tasksPlan()
  const vendored = yield* vendoredPlan()
  return mergePlans(
    A.flatten<ReadonlyArray<ReadonlyArray<Plan>>>([
      [sources, catalogued, pins, coverage, paths],
      solutions,
      scripts,
      [tasks, vendored, yield* docDependencies()]
    ])
  )
})

/**
 * `config-sync`: plans, then names, writes or lists what differs, as the mode asks.
 *
 * @category programs
 */
export const configSync: {
  /**
   * Data-last. Checking a syncpack file without a source list.
   *
   * **Example** (Checking a syncpack file without a source list)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { configSync } from "./ConfigSync.task.ts"
   * import { inTree, json } from "../../../test/support/tree.ts"
   *
   * const install = Effect.die("Changing syncpack's source list should not run an install")
   * const findings = await Effect.runPromise(inTree({ ".syncpackrc.json": json({}) }, configSync(install)("Check")))
   * A.some(findings, (finding) => finding._tag === "Unrepaired" && finding.file === ".syncpackrc.json") // => true
   * ```
   */
  (
    install: Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>
  ): (mode: Mode) => Effect.Effect<ReadonlyArray<SyncFinding>, RepoError, Repo>
  /**
   * Data-first. Repairing a stale syncpack source list.
   *
   * **Example** (Repairing a stale syncpack source list)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { configSync } from "./ConfigSync.task.ts"
   * import { inTree, json } from "../../../test/support/tree.ts"
   *
   * const install = Effect.die("Changing syncpack's source list should not run an install")
   * const tree = { ".syncpackrc.json": json({ source: ["gone/package.json"] }) }
   * const findings = await Effect.runPromise(inTree(tree, configSync("Write", install)))
   * A.some(findings, (finding) => finding._tag === "Written" && finding.file === ".syncpackrc.json") // => true
   * ```
   */
  (
    mode: Mode,
    install: Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>
  ): Effect.Effect<ReadonlyArray<SyncFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("ConfigSync.configSync")(function* (
    mode: Mode,
    install: Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>
  ): Effect.fn.Return<ReadonlyArray<SyncFinding>, RepoError, Repo> {
    const plan = yield* configSyncPlan()
    const said = yield* settle(plan, { command: "config-sync", repair: "bun run config-sync", mode })
    // A package.json it wrote (a package's scripts) changes what bun.lock must say, so
    // the lockfile is brought along at once, as `deps:update` does: committed without it, the change can make CI's
    // frozen install refuse the lockfile.
    const manifests = A.some(plan.drifts, (drift) => Str.endsWith("package.json")(drift.file))
    if (mode !== "Write" || !manifests) return said
    const installed = yield* install
    return A.append<SyncFinding, SyncFinding>(
      said,
      ToolOutcome.$match(outcomeOf(installed), {
        Succeeded: () => SyncFinding.cases.Installed.make({ command: "config-sync" }),
        Failed: ({ output }) =>
          SyncFinding.cases.InstallFailed.make({ command: "config-sync", output: lastLines(output) })
      })
    )
  })
)
