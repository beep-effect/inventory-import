/**
 * `deps update`: every dependency of every package moved to the newest version its registry calls `latest`, except
 * the ones held back, each with its reason.
 *
 * **Details**
 *
 * - **Every package.** The root's `package.json` and every workspace's are read, the root's `catalog` too when
 *   versions are kept there once. A dependency keeps the way it is written: an exact version stays exact, `^1.2.3`
 *   stays a caret range, `~1.2.3` a tilde range.
 * - **Held.** `.syncpackrc.json` lists the dependencies that do not move by themselves (`updateGroups` with
 *   `isIgnored`), each group's `label` being its reason. `deps:outdated` (syncpack) reads the same list, so the two
 *   agree. A held dependency is named every time the command runs, with the registry's newest, and its group with
 *   the reason and, when the label ends " To move: ...", with what moves it by hand: one run says all an update needs.
 * - **Effect moves together.** `effect` and every `@effect/*` package released with it are at one exact version.
 *   When the registry's newest version is the same for all of them they all move to it; when it is not (one was
 *   published later than the others), none of them moves, and the command says which is behind.
 * - **What cannot be compared stays.** An address (`https://...tgz`), a file, a tag or a range of several parts is
 *   not a version the registry can be asked about, and is named as skipped.
 * - **A patched dependency stops the update.** A patch applies to a specific dependency version. When a dependency
 *   the repository patches has a newer version, nothing is moved, and the command names the patches to re-make for
 *   the new version or to drop: moved along with the rest, bun would install it unpatched with one warning line.
 *   A folder of patches whose headers do not say which package they are for stops it the same way: the package it
 *   patches could be one of those that move.
 *
 * The plan is a pure function of the files' text, the held list and the registry's answers, so it is tested with no
 * network. Writing changes the files, runs `bun install`, and then `version-sync --write`, so the places a moved
 * version is repeated follow it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo, toolDisplay } from "../../Repo.service.ts"
import type { Stream } from "../../Report.schema.ts"
import { Line, err, out } from "../../Report.schema.ts"
import { syncSpan } from "../../Sync.rules.ts"
import { fits, lineAt, objectOf, stringsIn } from "../../Sync.rules.ts"
import type { Mode, SyncFinding } from "../../Sync.schema.ts"
import { Drift, Plan, SyncFinding as SyncFindingSchema, settle } from "../../Sync.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { plural } from "../../internal/reportFormatting.ts"
import { patchesFolder } from "../Patches/Patches.schema.ts"
import { headerOf, isKeptFile, readPatches } from "../Patches/PatchesRead.task.ts"
import { versionSyncPlan } from "../VersionSync/VersionSync.task.ts"

/**
 * A held group's label as its reason and, after " To move: ", what moves it by hand.
 *
 * **Example** (Keeping the manual update command with its hold reason)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { heldBecause } from "./Deps.task.ts"
 *
 * const held = heldBecause("Pinned as one set. To move: bun run beep vendor alchemy repin main")
 * held.reason
 * // => "Pinned as one set."
 * O.getOrNull(held.move)
 * // => "bun run beep vendor alchemy repin main"
 * ```
 *
 * @category converting
 */
export const heldBecause = (label: string): { readonly reason: string; readonly move: O.Option<string> } => {
  const parts = Str.split(" To move: ")(label)
  return parts.length < 2
    ? { reason: Str.trim(label), move: O.none() }
    : { reason: Str.trim(parts[0] ?? ""), move: O.some(Str.trim(A.join(A.drop(parts, 1), " To move: "))) }
}

const HoldLabel = S.String.pipe(
  S.decodeTo(
    S.Struct({ reason: S.String, move: S.Option(S.String) }),
    SchemaTransformation.transform({
      decode: heldBecause,
      encode: ({ reason, move }) =>
        O.match(move, {
          onNone: () => reason,
          onSome: (instruction) => `${reason} To move: ${instruction}`
        })
    })
  )
)

/**
 * The dependencies .syncpackrc.json holds back, each group with its reason
 *
 * **Details**
 *
 * The parts of `.syncpackrc.json` that say which dependencies are held back, and why.
 *
 * @see {@link SyncpackFile.Encoded} for the `updateGroups` field
 * @category models
 */
export class SyncpackFile extends S.Class<SyncpackFile, { readonly brand: unique symbol }>($I.id("DepsSyncpackFile"))(
  {
    updateGroups: S.Array(
      S.Struct({
        label: HoldLabel.pipe(
          S.annotateKey({ description: "Why the group is held: shown at each run" }),
          S.withDecodingDefaultKey(Effect.succeed("held in .syncpackrc.json, with no reason written"))
        ),
        dependencies: S.String.pipe(
          S.Array,
          S.annotateKey({ description: "The names it holds, `*` and `**` allowed" }),
          S.withDecodingDefaultKey(Effect.succeed([]))
        ),
        isIgnored: S.Boolean.pipe(
          S.annotateKey({ description: "true: an update never moves them" }),
          S.withDecodingDefaultKey(Effect.succeed(false))
        )
      })
    ).pipe(
      S.annotateKey({ description: "The groups an update treats differently" }),
      S.withDecodingDefaultKey(Effect.succeed([]))
    )
  },
  { description: "The dependencies .syncpackrc.json holds back, each group with its reason" }
) {
  static readonly decodeOption = S.decodeOption(SyncpackFile)
}

export declare namespace SyncpackFile {
  /**
   * `SyncpackFile` on the wire.
   *
   * @see {@link SyncpackFile} for the schema that checks the `updateGroups` field
   * @category models
   */
  export interface Encoded {
    readonly updateGroups?: ReadonlyArray<{
      readonly label?: string
      readonly dependencies?: ReadonlyArray<string>
      readonly isIgnored?: boolean
    }>
  }
}

/** A dependency held back: the pattern its name fits and the reason written beside it. */
class Hold extends S.Opaque<Hold, { readonly brand: unique symbol }>()(
  S.Struct({
    pattern: S.String.pipe(S.annotateKey({ description: "The package-name pattern" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why updates hold this group" })),
    move: S.Option(S.String).pipe(S.annotateKey({ description: "How to move the held group by hand, when given" })),
    group: S.Int.pipe(S.annotateKey({ description: "The group index used to print a reason once" }))
  }).pipe($I.annotate("Hold", { description: "One dependency hold and its reason" }))
) {}

/** One place a package.json asks for a dependency. */
class Ask extends S.Opaque<Ask, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The root-relative package manifest" })),
    name: S.String.pipe(S.annotateKey({ description: "The dependency being requested" })),
    spec: syncSpan.string,
    line: S.Int.pipe(S.annotateKey({ description: "The line of the requested version" }))
  }).pipe($I.annotate("Ask", { description: "One manifest’s request for a dependency" }))
) {}

const versionNumber = S.declare(
  (value): value is number => P.isNumber(value) && value >= 0 && (Number.isInteger(value) || value === Infinity),
  {
    toCodecArbitrary: () =>
      S.link<number>()(S.Union([S.Natural, S.Finite.check(S.isGreaterThanOrEqualTo(2 ** 53)), S.Null]), {
        decode: SchemaGetter.transform((value) => (P.isNull(value) ? Infinity : value)),
        encode: SchemaGetter.forbiddenEncoding
      })
  }
).pipe($I.annotate("VersionNumber", { description: "An integer from a digit sequence, including numeric overflow" }))

const prereleasePattern = /[0-9A-Za-z.-]+/
const Prerelease = S.String.check(S.isPattern(new RegExp(`^${prereleasePattern.source}$`))).pipe(
  $I.annotate("Prerelease", {
    description: "A nonempty prerelease suffix made of ASCII letters, digits, dots and hyphens"
  })
)

/** A version's numbers, and what follows a hyphen when it is a pre-release. */
class Version extends S.Opaque<Version, { readonly brand: unique symbol }>()(
  S.Struct({
    numbers: S.Tuple([versionNumber, versionNumber, versionNumber]).pipe(
      S.annotateKey({ description: "The numeric version, including overflow as in JavaScript number conversion" })
    ),
    pre: S.Option(Prerelease).pipe(S.annotateKey({ description: "The prerelease text after the first hyphen" }))
  }).pipe(
    $I.annotate("Version", { description: "The comparable numeric and prerelease parts of a dependency version" })
  )
) {}

/**
 * A plain version (`1.2.3`, `1.2.3-beta.4`) read into its parts; anything else is none.
 *
 * @category converting
 */
export const versionOf = (text: string): O.Option<Version> => S.decodeOption(dependencyVersion.fromString)(text)

const versionPattern = new RegExp(String.raw`^(\d+)\.(\d+)\.(\d+)(?:-(${prereleasePattern.source}))?$`)
const VersionText = S.String.check(S.isPattern(versionPattern))
const RegistryVersion = S.Trim.pipe(
  S.decodeTo(VersionText),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const plainDigits = new Intl.NumberFormat("en-US", { useGrouping: false, maximumFractionDigits: 0 })
const DependencyVersion = VersionText.pipe(
  S.decodeTo(
    Version,
    SchemaTransformation.transform({
      decode: (text) => {
        const match = versionPattern.exec(text)
        const numbers: readonly [number, number, number] = [Number(match?.[1]), Number(match?.[2]), Number(match?.[3])]
        return {
          numbers,
          pre: O.fromUndefinedOr(match?.[4])
        }
      },
      encode: ({ numbers, pre }) =>
        `${A.join(
          A.map(numbers, (number) => (number === Infinity ? Str.repeat(309)("9") : plainDigits.format(number))),
          "."
        )}${pre.pipe(
          O.map((suffix) => `-${suffix}`),
          O.getOrElse(() => "")
        )}`
    })
  ),
  $I.annotate("DependencyVersion", {
    description: "A version string split into its numeric parts and optional pre-release suffix."
  })
)

/**
 * Dependency version codecs for comparable parts and the text accepted in manifests.
 *
 * @category constants
 */
export const dependencyVersion = { parts: Version, fromString: DependencyVersion }

/** An identifier of a pre-release that is all digits. */
const NumericIdentifier = S.String.check(S.isPattern(/^\d+$/)).pipe(
  $I.annotate("NumericIdentifier", { description: "A pre-release identifier that is all digits" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** One identifier of a pre-release, read once: a number when it is all digits, its text otherwise. */
type Identifier = Data.TaggedEnum<{
  readonly Numeric: { readonly value: number }
  readonly Text: { readonly text: string }
}>
const Identifier = Data.taggedEnum<Identifier>()

/** A pre-release's identifiers, in order: `beta.4` is the text `beta`, then the number 4. */
const identifiersOf = (pre: string): ReadonlyArray<Identifier> =>
  A.map(Str.split(".")(pre), (part) =>
    NumericIdentifier.is(part) ? Identifier.Numeric({ value: Number(part) }) : Identifier.Text({ text: part })
  )

/** Numbers by their value, before any text; texts by their characters. */
const byIdentifier = Order.make<Identifier>((a, b) =>
  Identifier.$match(a, {
    Numeric: ({ value }) =>
      Identifier.$match(b, { Numeric: (other) => Order.Number(value, other.value), Text: () => -1 as const }),
    Text: ({ text }) =>
      Identifier.$match(b, { Numeric: () => 1 as const, Text: (other) => Order.String(text, other.text) })
  })
)
const byIdentifiers = A.makeOrder(byIdentifier)
const byPre = Order.make<O.Option<string>>((a, b) =>
  O.isNone(a) ? (O.isNone(b) ? 0 : 1) : O.isNone(b) ? -1 : byIdentifiers(identifiersOf(a.value), identifiersOf(b.value))
)

/** Versions in the order they are released: by their numbers, and a pre-release before the version it leads to. */
const byRelease: Order.Order<Version> = Order.combine(
  Order.mapInput(Order.Tuple([Order.Number, Order.Number, Order.Number]), (version: Version) => version.numbers),
  Order.mapInput(byPre, (version: Version) => version.pre)
)

/**
 * Whether a version was released after another.
 *
 * **Example** (Comparing patch versions numerically)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { newerThan, versionOf } from "./Deps.task.ts"
 *
 * const current = O.getOrThrow(versionOf("4.1.9"))
 * const candidate = O.getOrThrow(versionOf("4.1.10"))
 * newerThan(current)(candidate)
 * // => true
 * newerThan(candidate)(current)
 * // => false
 * ```
 *
 * @category predicates
 */
export const newerThan =
  (current: Version) =>
  (candidate: Version): boolean =>
    Order.isGreaterThan(byRelease)(candidate, current)

/** What leads a dependency's version: `^`, `~`, or nothing for an exact one. */
// literal-case: the range marks of a semver version, as npm writes them
const Lead = LiteralKit(["^", "~", ""])
type Lead = typeof Lead.Type

/**
 * How a dependency is written: what leads its version (`^`, `~`, or nothing for an exact one) and the version.
 * A workspace or catalog reference, an address, a tag and a range of several parts are none.
 *
 * @category converting
 */
export const writtenAs = (spec: string): O.Option<{ readonly lead: Lead; readonly version: Version }> => {
  const lead: Lead = Str.startsWith("^")(spec) ? "^" : Str.startsWith("~")(spec) ? "~" : ""
  return O.map(versionOf(Str.slice(lead.length)(spec)), (version) => ({ lead, version }))
}

/**
 * What a dependency's spec is, read once: a workspace or catalog reference, which the registry is never asked about;
 * a version with what leads it; or anything else (an address, a file, a tag, a range of several parts).
 */
type DependencySpec = Data.TaggedEnum<{
  readonly Reference: {}
  readonly Versioned: { readonly lead: Lead; readonly version: Version }
  readonly Uncomparable: {}
}>
const DependencySpec = Data.taggedEnum<DependencySpec>()

/** A dependency's spec read into what it is. */
const specOf = (spec: string): DependencySpec =>
  Str.startsWith("workspace:")(spec) || Str.startsWith("catalog:")(spec)
    ? DependencySpec.Reference()
    : O.match(writtenAs(spec), {
        onNone: () => DependencySpec.Uncomparable(),
        onSome: ({ lead, version }) => DependencySpec.Versioned({ lead, version })
      })

/** A spec's lead and version, when it is written as a version. */
const versionedOf = (spec: string): O.Option<{ readonly lead: Lead; readonly version: Version }> =>
  DependencySpec.$match(specOf(spec), {
    Reference: () => O.none(),
    Versioned: ({ lead, version }) => O.some({ lead, version }),
    Uncomparable: () => O.none()
  })

const dependency = S.String.pipe(S.annotateKey({ description: "The dependency's name" }))
const count = S.Int.pipe(S.annotateKey({ description: "In how many package.json files it is written" }))

/**
 * A dependency that moves, is held, is skipped, or waits
 *
 * **Details**
 *
 * What `deps update` says: a summary of the run; a dependency that moves, is held, or cannot be compared; patches that
 * stop the run; whether the install ran or failed; a line version-sync printed; or a family that cannot
 * move together.
 *
 * @see {@link DepsFinding.Encoded} for the input alternatives including `Summary.Encoded` and `Held.Encoded`
 * @category models
 */
export const DepsFinding = S.TaggedUnion({
  Summary: {
    packages: S.Int.pipe(S.annotateKey({ description: "How many package.json files were read" })),
    dependencies: S.Int.pipe(S.annotateKey({ description: "How many different dependencies they ask for" })),
    moving: S.Int.pipe(S.annotateKey({ description: "How many have a newer version" })),
    held: S.Int.pipe(S.annotateKey({ description: "How many are held back" })),
    skipped: S.Int.pipe(S.annotateKey({ description: "How many cannot be compared with the registry" })),
    written: S.Boolean.pipe(S.annotateKey({ description: "Whether the files were changed" }))
  },
  Held: {
    name: dependency,
    spec: S.String.pipe(S.annotateKey({ description: "How it is written today" })),
    latest: S.String.pipe(S.annotateKey({ description: "The registry's newest, if asked" }), S.OptionFromOptionalKey)
  },
  HeldBecause: { reason: S.String.pipe(S.annotateKey({ description: "Why the dependencies above are held" })) },
  HeldMoves: { how: S.String.pipe(S.annotateKey({ description: "What moves them by hand" })) },
  Skipped: {
    name: dependency,
    spec: S.String.pipe(S.annotateKey({ description: "How it is written today" })),
    why: S.String.pipe(S.annotateKey({ description: "Why the registry cannot be asked about it" }))
  },
  Together: {
    family: S.String.pipe(S.annotateKey({ description: "The packages that move together" })),
    versions: S.Array(S.String).pipe(S.annotateKey({ description: "Each package with the registry's newest" }))
  },
  Move: {
    name: dependency,
    from: S.String.pipe(S.annotateKey({ description: "How it was written" })),
    to: S.String.pipe(S.annotateKey({ description: "How it is written now" })),
    files: count,
    written: S.Boolean.pipe(S.annotateKey({ description: "Whether the files were changed" }))
  },
  Patched: {
    name: dependency,
    to: S.String.pipe(S.annotateKey({ description: "How it would be written after the move" })),
    appliesTo: S.String.pipe(S.annotateKey({ description: "The version its patches were made for" })),
    folder: S.String.pipe(S.annotateKey({ description: "The folder of its patches, from the root" }))
  },
  PatchesUnread: {
    folder: S.String.pipe(S.annotateKey({ description: "The folder of patches whose headers cannot be read" }))
  },
  Installed: {},
  InstallFailed: {
    files: S.Int.pipe(S.annotateKey({ description: "How many written files were put back" })),
    output: S.String.pipe(S.annotateKey({ description: "What bun said, its last lines" }))
  },
  Synced: {
    line: Line.pipe(S.annotateKey({ description: "A line version-sync printed after the move" }))
  }
}).pipe(
  $I.annotate("DepsFinding", { description: "A dependency that moves, is held, is skipped, or waits" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    depsSentence: schema.match({
      Summary: ({ packages, dependencies, moving, held, skipped, written }) =>
        out(
          `deps:update  ${plural(packages, "package.json", "package.json files")}, ${plural(dependencies, "dependency", "dependencies")}: ${moving} ${
            written ? "moved" : "to move"
          }, ${held} held, ${skipped} not compared${written ? "" : " (nothing written)"}`
        ),
      Held: ({ name, spec, latest }) =>
        out(
          `  held  ${name} ${spec}${O.match(latest, { onNone: () => "", onSome: (newest) => ` (newest ${newest})` })}`
        ),
      HeldBecause: ({ reason }) => out(`        why: ${reason}`),
      HeldMoves: ({ how }) => out(`        to move: ${how}`),
      Skipped: ({ name, spec, why }) => out(`  skip  ${name} ${spec}: ${why}`),
      Together: ({ family, versions }) =>
        out(
          `  wait  ${family} are not at one newest version (${A.join(versions, ", ")}): none of them moves until they are`
        ),
      Move: ({ name, from, to, files, written }) =>
        out(
          `  ${written ? "moved" : "move "}  ${name} ${from} -> ${to} (${plural(files, "package.json", "package.json files")})`
        ),
      Patched: ({ name, to, appliesTo, folder }) =>
        err(
          `deps:update STOP  ${name} would move to ${to}, and ${folder} holds patches made for ${appliesTo}. Nothing was moved: bun would install ${name} unpatched. Re-make each patch for the new version or drop it (docs/patches.md, "When a patched dependency moves"), then run \`bun run beep deps update\` again`
        ),
      PatchesUnread: ({ folder }) =>
        err(
          `deps:update STOP  ${folder}: its patches do not say which package and version they are for (a header with a field missing or empty, or two that disagree), so a dependency they patch could move and be installed unpatched. Nothing was moved. Run \`bun run beep patches check\`, finish the headers, then run \`bun run beep deps update\` again`
        ),
      Installed: () => out("deps:update  bun install ran: bun.lock and node_modules follow the new versions"),
      InstallFailed: ({ files, output }) =>
        err(
          `deps:update FAIL  bun install did not finish, so the ${files} files written (the package.json files, what version-sync brought along, bun.lock) are put back as they were. node_modules may be half installed: \`bun install\` puts it back. Fix what bun said, then run \`bun run beep deps update\` again. bun said:\n${output}`
        ),
      Synced: ({ line }) => line
    })
  }))
)

export type DepsFinding = typeof DepsFinding.Type
export declare namespace DepsFinding {
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Summary"`.
   *
   * @category models
   */
  export type Summary = Extract<DepsFinding, { readonly _tag: "Summary" }>
  /**
   * The wire representation of the `Summary` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Summary {
    /**
     * The `Summary` case of `DepsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Summary"
      readonly packages: number
      readonly dependencies: number
      readonly moving: number
      readonly held: number
      readonly skipped: number
      readonly written: boolean
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<DepsFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `DepsFinding` in its serialized form, with `name`, `spec`, `latest`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly name: string
      readonly spec: string
      readonly latest?: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"HeldBecause"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type HeldBecause = Extract<DepsFinding, { readonly _tag: "HeldBecause" }>
  /**
   * The wire representation of the `HeldBecause` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HeldBecause {
    /**
     * The `HeldBecause` case of `DepsFinding` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HeldBecause"
      readonly reason: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"HeldMoves"`. Read the decoded payload from `how`.
   *
   * @category models
   */
  export type HeldMoves = Extract<DepsFinding, { readonly _tag: "HeldMoves" }>
  /**
   * The wire representation of the `HeldMoves` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HeldMoves {
    /**
     * The `HeldMoves` case of `DepsFinding` in its serialized form, with `how`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HeldMoves"
      readonly how: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Skipped"`.
   *
   * @category models
   */
  export type Skipped = Extract<DepsFinding, { readonly _tag: "Skipped" }>
  /**
   * The wire representation of the `Skipped` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Skipped {
    /**
     * The `Skipped` case of `DepsFinding` in its serialized form, with `name`, `spec`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Skipped"
      readonly name: string
      readonly spec: string
      readonly why: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Together"`.
   *
   * @category models
   */
  export type Together = Extract<DepsFinding, { readonly _tag: "Together" }>
  /**
   * The wire representation of the `Together` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Together {
    /**
     * The `Together` case of `DepsFinding` in its serialized form, with `family`, `versions`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Together"
      readonly family: string
      readonly versions: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Move"`.
   *
   * @category models
   */
  export type Move = Extract<DepsFinding, { readonly _tag: "Move" }>
  /**
   * The wire representation of the `Move` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Move {
    /**
     * The `Move` case of `DepsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Move"
      readonly name: string
      readonly from: string
      readonly to: string
      readonly files: number
      readonly written: boolean
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Patched"`.
   *
   * @category models
   */
  export type Patched = Extract<DepsFinding, { readonly _tag: "Patched" }>
  /**
   * The wire representation of the `Patched` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Patched {
    /**
     * The `Patched` case of `DepsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Patched"
      readonly name: string
      readonly to: string
      readonly appliesTo: string
      readonly folder: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"PatchesUnread"`. Read the decoded payload from `folder`.
   *
   * @category models
   */
  export type PatchesUnread = Extract<DepsFinding, { readonly _tag: "PatchesUnread" }>
  /**
   * The wire representation of the `PatchesUnread` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PatchesUnread {
    /**
     * The `PatchesUnread` case of `DepsFinding` in its serialized form, with `folder`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PatchesUnread"
      readonly folder: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Installed"`.
   *
   * @category models
   */
  export type Installed = Extract<DepsFinding, { readonly _tag: "Installed" }>
  /**
   * The wire representation of the `Installed` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Installed {
    /**
     * The `Installed` case of `DepsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Installed"
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"InstallFailed"`.
   *
   * @category models
   */
  export type InstallFailed = Extract<DepsFinding, { readonly _tag: "InstallFailed" }>
  /**
   * The wire representation of the `InstallFailed` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InstallFailed {
    /**
     * The `InstallFailed` case of `DepsFinding` in its serialized form, with `files`, `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InstallFailed"
      readonly files: number
      readonly output: string
    }
  }
  /**
   * Narrows `DepsFinding` to records whose `_tag` is `"Synced"`.
   *
   * @category models
   */
  export type Synced = Extract<DepsFinding, { readonly _tag: "Synced" }>
  /**
   * The wire representation of the `Synced` case of `DepsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Synced {
    /**
     * The `Synced` case of `DepsFinding` in its serialized form, with `line`, `to`, `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Synced"
      readonly line: { readonly to: Stream; readonly text: string }
    }
  }
  /**
   * The encoded form accepted by the `DepsFinding` schema.
   *
   * @see {@link DepsFinding} for the schema that distinguishes the cases including `Summary.Encoded` and `Held.Encoded`
   * @category models
   */
  export type Encoded =
    | Summary.Encoded
    | Held.Encoded
    | HeldBecause.Encoded
    | HeldMoves.Encoded
    | Skipped.Encoded
    | Together.Encoded
    | Move.Encoded
    | Patched.Encoded
    | PatchesUnread.Encoded
    | Installed.Encoded
    | InstallFailed.Encoded
    | Synced.Encoded
}

/** A dependency the repository patches: the version its patches were made for, and where they are. */
class PatchedDependency extends S.Opaque<PatchedDependency, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The package patched by the repository" })),
    appliesTo: S.String.pipe(S.annotateKey({ description: "The version the patch applies to" })),
    folder: S.String.pipe(S.annotateKey({ description: "The folder holding the patches" }))
  }).pipe($I.annotate("PatchedDependency", { description: "A dependency with a patch that holds its version" }))
) {}

/** What the plan is made from, with no file or network left to read. */
class DepsInput extends S.Opaque<DepsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    asks: S.Array(Ask).pipe(S.annotateKey({ description: "The versions requested in manifests" })),
    holds: S.Array(Hold).pipe(S.annotateKey({ description: "The groups the repository holds back" })),
    patched: S.Array(PatchedDependency).pipe(
      S.annotateKey({ description: "The patched dependencies, empty when omitted" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    unread: S.Array(S.String).pipe(
      S.annotateKey({ description: "Patch folders lacking a usable header" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    latest: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "Newest version by dependency name" })),
    written: S.Boolean.pipe(S.annotateKey({ description: "Whether selected moves will be written" }))
  }).pipe($I.annotate("DepsInput", { description: "The inputs to the dependency update planner" }))
) {}

/** What `deps update` planned: what it says, and each place to rewrite. */
class DepsPlan extends S.Opaque<DepsPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    findings: S.Array(DepsFinding).pipe(S.annotateKey({ description: "The findings in their display order" })),
    drifts: S.Array(Drift).pipe(S.annotateKey({ description: "The text edits for the selected moves" }))
  }).pipe($I.annotate("DepsPlan", { description: "The dependency update findings and edits" }))
) {}

/**
 * One dependency hold and its reason
 *
 * @category models
 */
export type { Hold }

/**
 * One manifest’s request for a dependency
 *
 * @category models
 */
export type { Ask }

/**
 * The comparable numeric and prerelease parts of a dependency version
 *
 * @category models
 */
export type { Version }

/**
 * A dependency with a patch that holds its version
 *
 * @category models
 */
export type { PatchedDependency }

/**
 * The inputs to the dependency update planner
 *
 * @category models
 */
export type { DepsInput }

/**
 * The dependency update findings and edits
 *
 * @category models
 */
export type { DepsPlan }

const holdOf = (holds: ReadonlyArray<Hold>) => (name: string) => A.findFirst(holds, (hold) => fits(hold.pattern)(name))
const apart = ["@effect/tsgo", "@effect/language-service"]

/**
 * Whether a dependency is released with `effect` at the same version.
 *
 * @category predicates
 */
export const movesWithEffect = (name: string): boolean =>
  name === "effect" || (Str.startsWith("@effect/")(name) && !A.contains(apart, name))

/**
 * The dependencies the registry has to be asked about: every one written as a version, the held ones too, so a
 * held dependency is shown with how far behind it is.
 *
 * @category getters
 */
export const toAsk = (asks: ReadonlyArray<Ask>): ReadonlyArray<string> =>
  A.sort(
    A.dedupe(
      A.map(
        A.filter(asks, (ask) => DependencySpec.$is("Versioned")(specOf(ask.spec.value))),
        (ask) => ask.name
      )
    ),
    Order.String
  )

/**
 * What one dependency came to: held by the held list, skipped (with why), or compared with the registry's newest
 * version, with the uses that move to it.
 */
type Judgement = Data.TaggedEnum<{
  readonly Held: { readonly name: string; readonly hold: Hold; readonly said: DepsFinding }
  readonly Skipped: { readonly name: string; readonly said: DepsFinding }
  readonly Compared: {
    readonly name: string
    readonly moves: ReadonlyArray<{ readonly ask: Ask; readonly to: string }>
    readonly newest: string
  }
}>
const Judgement = Data.taggedEnum<Judgement>()

/**
 * What moves and what does not, from the files' text, the held list and the registry's answers.
 *
 * @category constructors
 */
export const depsPlan = (request: Parameters<typeof DepsInput.make>[0]): DepsPlan => {
  const input = DepsInput.make(request)
  const asks = A.filter(input.asks, (ask) => !DependencySpec.$is("Reference")(specOf(ask.spec.value)))
  const byName = A.sort(
    R.toEntries(A.groupBy(asks, (ask) => ask.name)),
    Order.mapInput(Order.String, (entry: readonly [string, ReadonlyArray<Ask>]) => entry[0])
  )
  const judged = A.map(byName, ([name, uses]): Judgement => {
    const specs = A.dedupe(A.map(uses, (use) => use.spec.value))
    const spec = A.join(specs, ", ")
    const hold = holdOf(input.holds)(name)
    if (O.isSome(hold)) {
      return Judgement.Held({
        name,
        hold: hold.value,
        said: DepsFinding.cases.Held.make({ name, spec, latest: R.get(input.latest, name) })
      })
    }
    const newest = O.flatMap(R.get(input.latest, name), (text) =>
      O.map(versionOf(text), (version) => ({ text, version }))
    )
    const comparable = A.filterMap(
      uses,
      Filter.fromPredicateOption((ask) => O.map(versionedOf(ask.spec.value), (now) => ({ ask, now })))
    )
    if (A.isReadonlyArrayEmpty(comparable)) {
      return Judgement.Skipped({
        name,
        said: DepsFinding.cases.Skipped.make({
          name,
          spec,
          why: "not written as a version the registry can be asked about"
        })
      })
    }
    if (O.isNone(newest)) {
      return Judgement.Skipped({
        name,
        said: DepsFinding.cases.Skipped.make({ name, spec, why: "the registry named no newest version for it" })
      })
    }
    const moves = A.flatMap(comparable, ({ ask, now }) =>
      newerThan(now.version)(newest.value.version) ? [{ ask, to: `${now.lead}${newest.value.text}` }] : []
    )
    return Judgement.Compared({ name, moves, newest: newest.value.text })
  })
  const compared = A.filter(judged, Judgement.$is("Compared"))
  const heldOnes = A.filter(judged, Judgement.$is("Held"))

  // Effect and the packages released with it move to one version, or not at all.
  const family = A.filter(compared, (one) => movesWithEffect(one.name))
  const newestOfFamily = A.dedupe(A.map(family, (one) => one.newest))
  const split = newestOfFamily.length > 1
  const waiting: ReadonlyArray<DepsFinding> = split
    ? [
        DepsFinding.cases.Together.make({
          family: "effect and the @effect/* packages released with it",
          versions: A.map(family, (one) => `${one.name} ${one.newest}`)
        })
      ]
    : []
  const moving = A.flatMap(compared, (one) => (split && movesWithEffect(one.name) ? [] : one.moves))
  // A patch is made for one version: a patched dependency that would move stops every move, so the lockfile is
  // never made from a tree in which bun leaves a patch out.
  const stops = A.flatMap(input.patched, (patched) =>
    O.match(
      A.findFirst(moving, (move) => move.ask.name === patched.name),
      {
        onNone: () => A.empty<DepsFinding>(),
        onSome: (move) => [
          DepsFinding.cases.Patched.make({
            name: patched.name,
            to: move.to,
            appliesTo: patched.appliesTo,
            folder: patched.folder
          })
        ]
      }
    )
  )
  // Patches that do not say what they are for could be for anything that moves.
  const unread = A.isReadonlyArrayNonEmpty(moving)
    ? A.map(input.unread, (folder) => DepsFinding.cases.PatchesUnread.make({ folder }))
    : []
  const stopped = A.isReadonlyArrayNonEmpty(stops) || A.isReadonlyArrayNonEmpty(unread)
  const written = input.written && !stopped

  const moves = R.collect(
    A.groupBy(moving, (move) => `${move.ask.name}\n${move.ask.spec.value}\n${move.to}`),
    (_, same): DepsFinding => {
      const first = A.headNonEmpty(same)
      return DepsFinding.cases.Move.make({
        name: first.ask.name,
        from: first.ask.spec.value,
        to: first.to,
        files: A.dedupe(A.map(same, (move) => move.ask.file)).length,
        written
      })
    }
  )
  // A group's dependencies together, then once why they are held and what moves them.
  const heldGroups = A.sort(
    R.toEntries(A.groupBy(heldOnes, (one) => String(one.hold.group))),
    Order.mapInput(Order.Number, (entry: readonly [string, unknown]) => Number(entry[0]))
  )
  const heldSaid = A.flatMap(heldGroups, ([, members]) => {
    const first = A.headNonEmpty(members).hold
    return A.flatten<ReadonlyArray<ReadonlyArray<DepsFinding>>>([
      A.map(members, (member) => member.said),
      [DepsFinding.cases.HeldBecause.make({ reason: first.reason })],
      O.match(first.move, { onNone: () => [], onSome: (how) => [DepsFinding.cases.HeldMoves.make({ how })] })
    ])
  })
  const said = A.appendAll(
    heldSaid,
    A.map(A.filter(judged, Judgement.$is("Skipped")), (one) => one.said)
  )
  const summary = DepsFinding.cases.Summary.make({
    packages: A.dedupe(A.map(input.asks, (ask) => ask.file)).length,
    dependencies: byName.length,
    moving: A.dedupe(A.map(moving, (move) => move.ask.name)).length,
    held: A.filter(said, DepsFinding.guards.Held).length,
    skipped: A.filter(said, DepsFinding.guards.Skipped).length,
    written
  })
  return DepsPlan.make({
    findings: A.flatten<ReadonlyArray<ReadonlyArray<DepsFinding>>>([[summary], said, waiting, moves, stops, unread]),
    drifts: A.map(stopped ? [] : moving, ({ ask, to }) =>
      Drift.make({
        file: ask.file,
        line: ask.line,
        what: `\`${ask.name}\`, from the registry's newest`,
        found: ask.spec.value,
        expected: to,
        start: ask.spec.start,
        end: ask.spec.end,
        text: to
      })
    )
  })
}

// literal-case: package.json's own field names
const blocks = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies", "catalog"] as const

/**
 * Every place a `package.json` asks for a dependency, from its text.
 *
 * @category getters
 */
export const asksIn =
  (file: string) =>
  (text: string): ReadonlyArray<Ask> =>
    A.flatMap(blocks, (block) =>
      O.match(objectOf(block)(text), {
        onNone: () => A.empty<Ask>(),
        onSome: (found) => {
          const strings = stringsIn(found)(text)
          // Inside a block of names and versions the strings alternate: a name, then how it is written.
          return A.flatMap(A.chunksOf(strings, 2), (pair) => {
            const name = pair[0]
            const spec = pair[1]
            return name === undefined || spec === undefined
              ? []
              : [Ask.make({ file, name: name.value, spec, line: lineAt(text)(spec.start) })]
          })
        }
      })
    )

/**
 * What `deps update` needs from the package manager: the registry's newest version of a dependency (none when it has
 * no such package), and an install that brings the lockfile and `node_modules` to what the files now say. A test
 * gives its own, so it asks no registry and installs nothing.
 *
 * @category models
 */
export interface PackageManager {
  readonly newest: (name: string) => Effect.Effect<O.Option<string>, RepoError, Repo>
  readonly install: Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>
}

/**
 * bun: `bun info <name> version` asks the registry it is configured for, `bun install` installs.
 *
 * @category programs
 */
export const bun: PackageManager = {
  newest: Effect.fn("Deps.bun.newest")(function* (name: string): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
    const repo = yield* Repo
    const answer = yield* repo.run("bun", ["info", name, "version"])
    return answer.code === 0 ? RegistryVersion.decodeOption(answer.stdout) : O.none<string>()
  }),
  install: Effect.gen(function* () {
    const repo = yield* Repo
    const answer = yield* repo.run("bun", ["install"])
    return toolDisplay(answer)
  })
}

/**
 * `deps update`: reads every package.json and the held list, asks the registry, and in `"Write"` mode rewrites the
 * versions, brings the places that repeat a version along, then installs once; a failed install puts every file back.
 *
 * @category programs
 */
export const depsUpdate: {
  /**
   * Data-last. Reporting an unreachable registry.
   *
   * **Example** (Reporting an unreachable registry)
   *
   * ```ts
   * import { depsUpdate } from "./Deps.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const packages = { newest: () => Effect.succeedNone, install: Effect.succeed({ code: 0, output: "" }) }
   *
   * const manifest = '{"name":"root","workspaces":[],"dependencies":{"sample":"1.0.0"}}'
   * const failure = await Effect.runPromise(inTree({"package.json": manifest}, Effect.flip(depsUpdate(packages)("Check"))))
   * failure._tag // => "RepoError"
   * ```
   */
  (packages: PackageManager): (mode: Mode) => Effect.Effect<ReadonlyArray<DepsFinding>, RepoError, Repo>
  /**
   * Data-first. Summarizing an empty dependency set.
   *
   * **Example** (Summarizing an empty dependency set)
   *
   * ```ts
   * import { depsUpdate } from "./Deps.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const packages = { newest: () => Effect.succeedNone, install: Effect.succeed({ code: 0, output: "" }) }
   *
   * const findings = await Effect.runPromise(inTree({}, depsUpdate("Check", packages)))
   * findings[0]?._tag // => "Summary"
   * ```
   */
  (mode: Mode, packages: PackageManager): Effect.Effect<ReadonlyArray<DepsFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Deps.depsUpdate")(function* (
    mode: Mode,
    packages: PackageManager
  ): Effect.fn.Return<ReadonlyArray<DepsFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const workspaces = yield* repo.workspaces
    const files = A.prepend(
      A.map(workspaces, (workspace) => repo.join(workspace.dir, "package.json")),
      repo.join(repo.root, "package.json")
    )
    const perFile = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (absolute): Effect.fn.Return<ReadonlyArray<Ask>, RepoError> {
        const text = yield* repo.text(absolute)
        return asksIn(repo.relative(absolute, repo.root))(text)
      }),
      { concurrency: 1 }
    )
    const asks = A.flatten(perFile)

    const configFile = repo.join(repo.root, ".syncpackrc.json")
    const hasConfig = yield* repo.exists(configFile)
    const configText = hasConfig ? yield* repo.text(configFile) : "{}"
    const config = yield* decodeJsonc(SyncpackFile)(".syncpackrc.json", configText)
    const holds = A.flatMap(config.updateGroups, (group, index) =>
      group.isIgnored === true
        ? A.map(group.dependencies ?? [], (pattern) =>
            Hold.make({
              pattern,
              ...group.label,
              group: index
            })
          )
        : []
    )

    const names = toAsk(asks)
    const answers = yield* Effect.forEach(
      names,
      (name) => Effect.map(packages.newest(name), (newest) => O.map(newest, (version) => [name, version] as const)),
      { concurrency: 8 }
    )
    const known = A.getSomes(answers)
    if (A.isReadonlyArrayNonEmpty(names) && A.isReadonlyArrayEmpty(known)) {
      return yield* RepoError.make({
        path: "bun info",
        message: `deps:update could not learn the newest version of any of the ${names.length} dependencies it asked about: \`bun info <name> version\` answered for none. Is the registry reachable? Nothing was written`
      })
    }
    const patches = yield* readPatches()
    const patched = A.flatMap(patches.sets, (set) =>
      O.match(headerOf(set), {
        onNone: () => A.empty<PatchedDependency>(),
        onSome: (header) =>
          isKeptFile(header.appliesTo)
            ? []
            : [{ name: header.package, appliesTo: header.appliesTo, folder: `${patchesFolder}/${set.name}` }]
      })
    )
    const unread = A.flatMap(patches.sets, (set) => (O.isNone(headerOf(set)) ? [`${patchesFolder}/${set.name}`] : []))
    const plan = depsPlan({ asks, holds, patched, unread, latest: R.fromEntries(known), written: mode === "Write" })
    if (mode !== "Write" || A.isReadonlyArrayEmpty(plan.drifts)) return plan.findings

    // Every file is written before the one install, so the lockfile is made from what the files finally say: the
    // moves, then what version-sync brings along (the scratchpad, the documents, the pins in code). What each held
    // before its first write is kept, absent too, and if anything after the first write does not finish (an install
    // that fails or cannot start, a version-sync that fails, an interruption) all of it goes back, the lockfile too: a
    // second run then finds the same moves, not a tree half moved.
    const kept = MutableHashMap.empty<string, O.Option<string>>()
    const keep = Effect.fn("Deps.keep")(function* (file: string): Effect.fn.Return<void, RepoError> {
      const absolute = repo.join(repo.root, file)
      if (MutableHashMap.has(kept, absolute)) return
      if (!(yield* repo.exists(absolute))) {
        MutableHashMap.set(kept, absolute, O.none())
        return
      }
      const text = yield* repo.text(absolute)
      MutableHashMap.set(kept, absolute, O.some(text))
    })
    // Read when it runs: by then `kept` holds every file written.
    const putBack = Effect.suspend(() =>
      kept.pipe(
        A.fromIterable,
        Effect.forEach(
          ([absolute, before]) =>
            O.match(before, { onNone: () => repo.remove(absolute), onSome: (text) => repo.write(absolute, text) }),
          { concurrency: 1, discard: true }
        )
      )
    )
    const moved = Effect.gen(function* () {
      yield* keep("bun.lock")
      yield* Effect.forEach(plan.drifts, (drift) => keep(drift.file), { concurrency: 1, discard: true })
      yield* settle(Plan.make({ checked: asks.length, drifts: plan.drifts, problems: [] }), {
        command: "deps:update",
        repair: "bun run beep deps update",
        mode
      })
      const following = yield* versionSyncPlan()
      yield* Effect.forEach(following.drifts, (drift) => keep(drift.file), { concurrency: 1, discard: true })
      const synced = yield* settle(following, {
        command: "version-sync",
        repair: "bun run version-sync -- --write",
        mode: "Write"
      })
      const install = yield* packages.install
      return { synced, install }
    }).pipe(Effect.onExit((exit) => (Exit.isSuccess(exit) && exit.value.install.code === 0 ? Effect.void : putBack)))
    const { synced, install } = yield* moved
    if (install.code !== 0) {
      const lines = Str.split("\n")(install.output)
      return A.append<DepsFinding, DepsFinding>(
        plan.findings,
        DepsFinding.cases.InstallFailed.make({
          files: MutableHashMap.size(kept),
          output: A.join(A.takeRight(lines, 12), "\n")
        })
      )
    }
    return A.flatten<ReadonlyArray<ReadonlyArray<DepsFinding>>>([
      plan.findings,
      A.map(synced, (finding: SyncFinding) =>
        DepsFinding.cases.Synced.make({ line: SyncFindingSchema.syncSentence(finding) })
      ),
      [DepsFinding.cases.Installed.make({})]
    ])
  })
)
