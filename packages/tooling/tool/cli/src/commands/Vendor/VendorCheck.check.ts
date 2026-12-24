/**
 * Fails when a vendored file no longer matches what was copied. Every package under `packages/` with a `vendor.json`
 * (written by `vendor sync`) is checked:
 *
 * **Details**
 *
 * - each listed file exists and starts with its provenance line, naming the recorded commit and upstream path;
 * - the SHA-256 of the rest of the file equals the recorded one, and, for a file copied without rewrites or patches,
 *   the recorded upstream (source) hash too: a vendored source file is the upstream file, byte for byte, unless
 *   `vendor.json` lists a patch for it, with its reason, which this check then reports;
 * - `src/` and `test/` hold nothing that is neither listed nor one of the package's local files;
 * - `package.json`'s exports are the recorded ones.
 *
 * With a source checkout, every recorded source hash is also compared with the file at the recorded commit there,
 * which proves the record itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { JsonValue } from "@beep/schema/Wire"

import type { RepoError } from "../../Cli.errors.ts"
import { Unencodable } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { examplesFolder } from "../Docs/Examples.task.ts"
import { encodedTestFile } from "../Laws/Encoded.check.ts"
import type { VendorFile } from "./Vendor.schema.ts"
import { ExportsOnly, VendorRecord } from "./Vendor.schema.ts"

/**
 * The kit matching its record, or each way a file does not
 *
 * **Details**
 *
 * What `vendor check` finds: every file matching its record (and each file patched on purpose), or each problem and
 * their count.
 *
 * @see {@link VendorCheckFinding.Encoded} for the input alternatives including `Matched.Encoded` and `Patched.Encoded`
 * @category models
 */
export const VendorCheckFinding = S.TaggedUnion({
  Matched: {
    files: S.Int.pipe(S.annotateKey({ description: "How many vendored files were checked" })),
    packages: S.Int.pipe(S.annotateKey({ description: "In how many packages" })),
    againstSource: S.Boolean.pipe(
      S.annotateKey({ description: "Whether each source hash was also proved against a beep-effect checkout" })
    )
  },
  Patched: {
    file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })),
    patches: S.Int.pipe(S.annotateKey({ description: "How many patches it lists" })),
    commit: S.String.pipe(S.annotateKey({ description: "The beep-effect commit, shortened" }))
  },
  Missing: { file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })) },
  NoProvenance: {
    file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })),
    expected: S.String.pipe(S.annotateKey({ description: "How its first line must start" }))
  },
  Changed: {
    file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })),
    sha256: S.String.pipe(S.annotateKey({ description: "What the file hashes to now" }))
  },
  HashDiffers: { file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })) },
  PatchEqualsUpstream: { file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })) },
  PatchWithoutReason: { file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })) },
  PatchUnsaid: { file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })) },
  SourceHashWrong: {
    file: S.String.pipe(S.annotateKey({ description: "The vendored file, from the root" })),
    commit: S.String.pipe(S.annotateKey({ description: "The beep-effect commit, shortened" }))
  },
  Stray: {
    file: S.String.pipe(S.annotateKey({ description: "A file that is neither vendored nor local, from the root" }))
  },
  ExportsDiffer: { where: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root" })) },
  Failed: { problems: S.Int.pipe(S.annotateKey({ description: "How many problems were found" })) }
}).pipe(
  $I.annotate("VendorCheckFinding", { description: "The kit matching its record, or each way a file does not" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    vendorCheckSentence: schema.match({
      Matched: ({ files, packages, againstSource }) =>
        out(
          `vendor:check: ${files} vendored files in ${packages} packages match their recorded hashes` +
            (againstSource ? " and beep-effect" : "")
        ),
      Patched: ({ file, patches, commit }) =>
        out(
          `vendor:check: patched on purpose: ${file} (${patches} patch${patches === 1 ? "" : "es"}, against beep-effect ${commit})`
        ),
      Missing: ({ file }) => err(`${file}: listed in vendor.json but missing`),
      NoProvenance: ({ file, expected }) => err(`${file}: the first line is not its provenance line (${expected} …)`),
      Changed: ({ file, sha256 }) => err(`${file}: changed since it was vendored (sha256 ${sha256})`),
      HashDiffers: ({ file }) => err(`${file}: copied without rewrites, yet its hash differs from its source hash`),
      PatchEqualsUpstream: ({ file }) => err(`${file}: lists a patch, yet equals upstream`),
      PatchWithoutReason: ({ file }) => err(`${file}: a patch has no reason`),
      PatchUnsaid: ({ file }) => err(`${file}: patched, but its first line does not say so`),
      SourceHashWrong: ({ file, commit }) =>
        err(`${file}: the recorded source hash is not that of beep-effect ${commit}`),
      Stray: ({ file }) => err(`${file}: not vendored and not a local file`),
      ExportsDiffer: ({ where }) => err(`${where}/package.json: exports differ from those recorded in vendor.json`),
      Failed: ({ problems }) => err(`vendor:check failed: ${problems} problem${problems === 1 ? "" : "s"}`)
    })
  }))
)

export type VendorCheckFinding = typeof VendorCheckFinding.Type
export declare namespace VendorCheckFinding {
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"Matched"`.
   *
   * @category models
   */
  export type Matched = Extract<VendorCheckFinding, { readonly _tag: "Matched" }>
  /**
   * The wire representation of the `Matched` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Matched {
    /**
     * The `Matched` case of `VendorCheckFinding` in its serialized form, with `files`, `packages`, `againstSource`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Matched"
      readonly files: number
      readonly packages: number
      readonly againstSource: boolean
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"Patched"`.
   *
   * @category models
   */
  export type Patched = Extract<VendorCheckFinding, { readonly _tag: "Patched" }>
  /**
   * The wire representation of the `Patched` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Patched {
    /**
     * The `Patched` case of `VendorCheckFinding` in its serialized form, with `file`, `patches`, `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Patched"
      readonly file: string
      readonly patches: number
      readonly commit: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"Missing"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Missing = Extract<VendorCheckFinding, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `VendorCheckFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"NoProvenance"`.
   *
   * @category models
   */
  export type NoProvenance = Extract<VendorCheckFinding, { readonly _tag: "NoProvenance" }>
  /**
   * The wire representation of the `NoProvenance` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoProvenance {
    /**
     * The `NoProvenance` case of `VendorCheckFinding` in its serialized form, with `file`, `expected`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoProvenance"
      readonly file: string
      readonly expected: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"Changed"`.
   *
   * @category models
   */
  export type Changed = Extract<VendorCheckFinding, { readonly _tag: "Changed" }>
  /**
   * The wire representation of the `Changed` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Changed {
    /**
     * The `Changed` case of `VendorCheckFinding` in its serialized form, with `file`, `sha256`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Changed"
      readonly file: string
      readonly sha256: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"HashDiffers"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type HashDiffers = Extract<VendorCheckFinding, { readonly _tag: "HashDiffers" }>
  /**
   * The wire representation of the `HashDiffers` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HashDiffers {
    /**
     * The `HashDiffers` case of `VendorCheckFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HashDiffers"
      readonly file: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"PatchEqualsUpstream"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type PatchEqualsUpstream = Extract<VendorCheckFinding, { readonly _tag: "PatchEqualsUpstream" }>
  /**
   * The wire representation of the `PatchEqualsUpstream` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PatchEqualsUpstream {
    /**
     * The `PatchEqualsUpstream` case of `VendorCheckFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PatchEqualsUpstream"
      readonly file: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"PatchWithoutReason"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type PatchWithoutReason = Extract<VendorCheckFinding, { readonly _tag: "PatchWithoutReason" }>
  /**
   * The wire representation of the `PatchWithoutReason` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PatchWithoutReason {
    /**
     * The `PatchWithoutReason` case of `VendorCheckFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PatchWithoutReason"
      readonly file: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"PatchUnsaid"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type PatchUnsaid = Extract<VendorCheckFinding, { readonly _tag: "PatchUnsaid" }>
  /**
   * The wire representation of the `PatchUnsaid` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PatchUnsaid {
    /**
     * The `PatchUnsaid` case of `VendorCheckFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PatchUnsaid"
      readonly file: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"SourceHashWrong"`.
   *
   * @category models
   */
  export type SourceHashWrong = Extract<VendorCheckFinding, { readonly _tag: "SourceHashWrong" }>
  /**
   * The wire representation of the `SourceHashWrong` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SourceHashWrong {
    /**
     * The `SourceHashWrong` case of `VendorCheckFinding` in its serialized form, with `file`, `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SourceHashWrong"
      readonly file: string
      readonly commit: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"Stray"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Stray = Extract<VendorCheckFinding, { readonly _tag: "Stray" }>
  /**
   * The wire representation of the `Stray` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stray {
    /**
     * The `Stray` case of `VendorCheckFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stray"
      readonly file: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"ExportsDiffer"`. Read the decoded payload from `where`.
   *
   * @category models
   */
  export type ExportsDiffer = Extract<VendorCheckFinding, { readonly _tag: "ExportsDiffer" }>
  /**
   * The wire representation of the `ExportsDiffer` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ExportsDiffer {
    /**
     * The `ExportsDiffer` case of `VendorCheckFinding` in its serialized form, with `where`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ExportsDiffer"
      readonly where: string
    }
  }
  /**
   * Narrows `VendorCheckFinding` to records whose `_tag` is `"Failed"`. Read the decoded payload from `problems`.
   *
   * @category models
   */
  export type Failed = Extract<VendorCheckFinding, { readonly _tag: "Failed" }>
  /**
   * The wire representation of the `Failed` case of `VendorCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The `Failed` case of `VendorCheckFinding` in its serialized form, with `problems`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly problems: number
    }
  }
  /**
   * The encoded form accepted by the `VendorCheckFinding` schema.
   *
   * @see {@link VendorCheckFinding} for the schema that distinguishes the cases including `Matched.Encoded` and `Patched.Encoded`
   * @category models
   */
  export type Encoded =
    | Matched.Encoded
    | Patched.Encoded
    | Missing.Encoded
    | NoProvenance.Encoded
    | Changed.Encoded
    | HashDiffers.Encoded
    | PatchEqualsUpstream.Encoded
    | PatchWithoutReason.Encoded
    | PatchUnsaid.Encoded
    | SourceHashWrong.Encoded
    | Stray.Encoded
    | ExportsDiffer.Encoded
    | Failed.Encoded
}

const decoder = new TextDecoder()

interface Checked {
  readonly problems: ReadonlyArray<VendorCheckFinding>
  readonly patched: ReadonlyArray<VendorCheckFinding>
  readonly counted: number
}

const nothing: Checked = { problems: [], patched: [], counted: 0 }
const patchHashProblems = ({
  entry,
  patches,
  first,
  name
}: {
  readonly entry: VendorFile
  readonly patches: NonNullable<VendorFile["patches"]>
  readonly first: string
  readonly name: string
}): ReadonlyArray<VendorCheckFinding> => {
  const cases = VendorCheckFinding.cases
  return [
    ...(entry.sha256 === entry.sourceSha256 ? [cases.PatchEqualsUpstream.make({ file: name })] : []),
    ...(!A.every(patches, (patch) => O.isSome(patch.reason)) ? [cases.PatchWithoutReason.make({ file: name })] : []),
    ...(!Str.includes("Patched on purpose")(first) ? [cases.PatchUnsaid.make({ file: name })] : [])
  ]
}

/** A hash difference is unexplained without a rewrite or patch. */
const unexplainedHashDifference = (entry: VendorFile): boolean =>
  A.isReadonlyArrayEmpty(entry.rewrites) &&
  A.isReadonlyArrayEmpty(entry.patches ?? []) &&
  entry.sha256 !== entry.sourceSha256

const checkHashes = ({
  actual,
  commit,
  entry,
  first,
  name,
  upstreamHash
}: {
  readonly actual: string
  readonly commit: string
  readonly entry: VendorFile
  readonly first: string
  readonly name: string
  readonly upstreamHash: O.Option<string>
}): Checked => {
  const patches = entry.patches ?? []
  const hasPatches = A.isReadonlyArrayNonEmpty(patches)
  const one = (finding: VendorCheckFinding) => A.of(finding)
  const none = A.empty<VendorCheckFinding>()
  const problems = A.flatten([
    actual !== entry.sha256 ? one(VendorCheckFinding.cases.Changed.make({ file: name, sha256: actual })) : none,
    unexplainedHashDifference(entry) ? one(VendorCheckFinding.cases.HashDiffers.make({ file: name })) : none,
    hasPatches ? patchHashProblems({ entry, patches, first, name }) : none,
    O.exists(upstreamHash, (hash) => hash !== entry.sourceSha256)
      ? one(VendorCheckFinding.cases.SourceHashWrong.make({ file: name, commit }))
      : none
  ])
  const patched = hasPatches
    ? one(VendorCheckFinding.cases.Patched.make({ file: name, patches: patches.length, commit }))
    : none
  return { problems, patched, counted: 1 } satisfies Checked
}

const problem = (finding: VendorCheckFinding): Checked => ({ problems: [finding], patched: [], counted: 0 })
const merge = (all: ReadonlyArray<Checked>): Checked => ({
  problems: A.flatMap(all, (one) => one.problems),
  patched: A.flatMap(all, (one) => one.patched),
  counted: Num.sumAll(Iterable.map(all, (one) => one.counted))
})

/**
 * Checks every vendored package; `source` is a beep-effect checkout to prove the recorded source hashes against.
 *
 * @category programs
 */
export const vendorCheck = Effect.fn("VendorCheck.vendorCheck")(function* (
  source: O.Option<string>
): Effect.fn.Return<ReadonlyArray<VendorCheckFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const manifestsUnder: (dir: string) => Effect.Effect<ReadonlyArray<string>, RepoError> = Effect.fn(
    "VendorCheck.manifestsUnder"
  )(function* (dir: string): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const entries = yield* repo.entries(dir)
    const nested = yield* Effect.forEach(
      A.filter(entries, (entry) => entry.name !== "node_modules" && !Str.startsWith(".")(entry.name)),
      (entry) =>
        entry.directory
          ? manifestsUnder(entry.path)
          : Effect.succeed(entry.name === "vendor.json" ? A.of(entry.path) : A.empty<string>()),
      { concurrency: 1 }
    )
    return A.flatten(nested)
  })
  const manifests = yield* manifestsUnder(repo.join(repo.root, "packages"))

  const perPackage = yield* Effect.forEach(
    manifests,
    Effect.fnUntraced(function* (manifestPath): Effect.fn.Return<Checked, RepoError> {
      const dir = repo.dirname(manifestPath)
      const where = repo.relative(dir, repo.root)
      const manifest = yield* repo.json(VendorRecord)(manifestPath)
      const commit = Str.slice(0, 12)(manifest.source.commit)
      const upstreamDir = manifest.source.path
      const listed = A.appendAll(
        A.map(manifest.files, (file) => file.path),
        manifest.local
      )

      const checkFile = Effect.fnUntraced(function* (entry: VendorFile): Effect.fn.Return<Checked, RepoError> {
        const name = `${where}/${entry.path}`
        const file = repo.join(dir, entry.path)
        if (!(yield* repo.exists(file))) return problem(VendorCheckFinding.cases.Missing.make({ file: name }))
        const content = yield* repo.bytes(file)
        const newline = content.indexOf(0x0a)
        const first = decoder.decode(content.subarray(0, newline))
        const expectedFirst = `// Vendored from beep-effect ${commit}:${upstreamDir}/${entry.path} `
        if (newline === -1 || !Str.startsWith(expectedFirst)(first)) {
          return problem(VendorCheckFinding.cases.NoProvenance.make({ file: name, expected: Str.trim(expectedFirst) }))
        }
        const actual = yield* repo.sha256(content.subarray(newline + 1))
        const upstreamHash = yield* O.match(source, {
          onNone: () => Effect.succeedNone,
          onSome: (checkout) =>
            repo.run("git", ["-C", checkout, "show", `${manifest.source.commit}:${upstreamDir}/${entry.path}`]).pipe(
              Effect.flatMap((answer) => repo.sha256(answer.bytes)),
              Effect.asSome
            )
        })
        return checkHashes({ actual, commit, entry, first, name, upstreamHash })
      })
      const files = yield* Effect.forEach(manifest.files, checkFile, { concurrency: 1 })

      const strays = yield* Effect.forEach(
        ["src", "test"],
        (sub) =>
          repo.files(repo.join(dir, sub)).pipe(
            Effect.map((found) =>
              A.flatMap(found, (file) => {
                const inside = repo.relative(file, dir)
                return inside === encodedTestFile ||
                  Str.startsWith(inside, `${examplesFolder}/`) ||
                  A.contains(listed, inside)
                  ? A.empty<VendorCheckFinding>()
                  : A.of<VendorCheckFinding>(VendorCheckFinding.cases.Stray.make({ file: `${where}/${inside}` }))
              })
            )
          ),
        { concurrency: 1 }
      )

      const own = yield* repo.json(ExportsOnly)(repo.join(dir, "package.json"))
      // Compared as written, since key order matters; a package.json with no exports key differs from any record.
      const ownExports = yield* own.exports.pipe(
        O.map(JsonValue.FromJson.encodeEffect),
        Effect.transposeOption,
        Effect.catchTag("SchemaError", () =>
          Effect.die(Unencodable.make({ message: "the package's own exports did not encode" }))
        )
      )
      const recorded = yield* JsonValue.FromJson.encodeEffect(manifest.exports).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Unencodable.make({ message: "the exports vendor.json records did not encode" }))
        )
      )
      const exportsDiffer = O.contains(ownExports, recorded)
        ? nothing
        : problem(VendorCheckFinding.cases.ExportsDiffer.make({ where }))
      return merge([
        ...files,
        { problems: A.flatten(strays), patched: A.empty<VendorCheckFinding>(), counted: 0 },
        exportsDiffer
      ])
    }),
    { concurrency: 1 }
  )
  const all = merge(perPackage)
  if (A.isReadonlyArrayNonEmpty(all.problems)) {
    return A.append<VendorCheckFinding, VendorCheckFinding>(
      all.problems,
      VendorCheckFinding.cases.Failed.make({ problems: all.problems.length })
    )
  }
  return A.prepend<VendorCheckFinding, VendorCheckFinding>(
    all.patched,
    VendorCheckFinding.cases.Matched.make({
      files: all.counted,
      packages: manifests.length,
      againstSource: O.isSome(source)
    })
  )
})
