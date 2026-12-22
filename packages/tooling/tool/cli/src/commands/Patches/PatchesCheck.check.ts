/**
 * `patches check`: every patch to a dependency is one the repository can stand behind (Patching a dependency).
 *
 * **Details**
 *
 * - **It says what it is.** Each patch has its header, every field filled, and the test its header names exists and
 *   is no other patch's.
 * - **It is for what is installed.** `bun.lock` holds the resolution the header names. bun only warns about a patch
 *   whose package has moved on, and installs the package unpatched.
 * - **It applies.** For a package kept as a file, each patch is applied to the unpacked file, in order, with no
 *   install. For a package from a registry, `bun install` is what refuses a patch that does not apply.
 * - **bun reads it.** The file bun is given is the package's patches one after another, and the root's
 *   `patchedDependencies` names that file for that resolution, and nothing else.
 * - **It is installed.** What is in `node_modules` holds every change the patches make.
 * - **Nothing runs on an install that is behind.** Every task of the root's `turbo.json` that a package runs waits
 *   for `@inventory/patches#patches:installed`, itself or through a task it depends on, and so does a package's own task
 *   that states what it depends on. A task that does not could run on the package as it was and be replayed after the install.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { rootTaskOf } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { plural } from "../../internal/reportFormatting.ts"
import type { PatchHeader } from "./Patches.schema.ts"
import { patchHeader, patchReadGuards } from "./Patches.schema.ts"
import { PatchedManifest, notYetReported, patchKeyText, patchesFolder } from "./Patches.schema.ts"
import type { PatchFile, PatchSet, Refused } from "./PatchesRead.task.ts"
import {
  applyEach,
  builtText,
  headerOf,
  holdsPatches,
  inTempFolder,
  isKeptFile,
  readPatches,
  resolutionsOf,
  unpack
} from "./PatchesRead.task.ts"

const patch = S.String.pipe(S.annotateKey({ description: "The patch file, from the root" }))

/**
 * Every patch in order, or each way one is not
 *
 * **Details**
 *
 * What `patches check` finds: every patch in order, or each way one is not.
 *
 * @see {@link PatchesCheckFinding.Encoded} for the input alternatives including `Held.Encoded` and `BadName.Encoded`
 * @category models
 */
export const PatchesCheckFinding = S.TaggedUnion({
  Held: {
    patches: S.Int.pipe(S.annotateKey({ description: "How many patches were checked" })),
    packages: S.Int.pipe(S.annotateKey({ description: "To how many packages" }))
  },
  BadName: { patch },
  NoHeader: { patch },
  MissingField: { patch, field: S.String.pipe(S.annotateKey({ description: "The field that is missing or empty" })) },
  NoDiff: { patch },
  UpstreamUnclear: {
    patch,
    upstream: S.String.pipe(S.annotateKey({ description: "What the header says under Upstream" }))
  },
  NoTest: { patch, test: S.String.pipe(S.annotateKey({ description: "The test the header names, from the root" })) },
  SharedTest: {
    patch,
    test: S.String.pipe(S.annotateKey({ description: "The test the header names, from the root" })),
    first: S.String.pipe(S.annotateKey({ description: "The patch that names the same test before it" }))
  },
  Mixed: { folder: S.String.pipe(S.annotateKey({ description: "The package's folder of patches, from the root" })) },
  BuiltDiffers: {
    built: S.String.pipe(S.annotateKey({ description: "The file bun reads, from the root" })),
    folder: S.String.pipe(S.annotateKey({ description: "The folder its patches are in, from the root" }))
  },
  NotRegistered: {
    key: S.String.pipe(S.annotateKey({ description: "`name@resolution`, as patchedDependencies must name it" })),
    built: S.String.pipe(S.annotateKey({ description: "The file bun reads, from the root" }))
  },
  Unexpected: {
    key: S.String.pipe(S.annotateKey({ description: "A key of patchedDependencies" })),
    path: S.String.pipe(S.annotateKey({ description: "The file it names" }))
  },
  StrayBuilt: { built: S.String.pipe(S.annotateKey({ description: "A patch file beside the folders" })) },
  NotInstalledVersion: {
    folder: S.String.pipe(S.annotateKey({ description: "The package's folder of patches, from the root" })),
    name: S.String.pipe(S.annotateKey({ description: "The package" })),
    appliesTo: S.String.pipe(S.annotateKey({ description: "The resolution its patches name" })),
    holds: S.Array(S.String).pipe(S.annotateKey({ description: "The resolutions bun.lock holds for it" }))
  },
  DoesNotApply: {
    patch,
    to: S.String.pipe(S.annotateKey({ description: "The kept file it was applied to" })),
    said: S.String.pipe(S.annotateKey({ description: "What git said" }))
  },
  NotInPlace: {
    name: S.String.pipe(S.annotateKey({ description: "The package" })),
    built: S.String.pipe(S.annotateKey({ description: "The file bun reads, from the root" }))
  },
  NotWaiting: {
    file: S.String.pipe(S.annotateKey({ description: "The turbo.json, from the root" })),
    task: S.String.pipe(S.annotateKey({ description: "The task that does not wait for the install to be read" }))
  },
  Failed: { problems: S.Int.pipe(S.annotateKey({ description: "How many problems were found" })) }
}).pipe(
  $I.annotate("PatchesCheckFinding", { description: "Every patch in order, or each way one is not" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    patchesCheckSentence: schema.match({
      Held: ({ patches, packages }) =>
        out(
          patches === 0
            ? "patches:check OK  no dependency is patched"
            : `patches:check OK  ${plural(patches, "patch", "patches")} to ${plural(packages, "package", "packages")}: each has its header and its test, applies to what bun.lock holds, and is installed`
        ),
      BadName: ({ patch: file }) =>
        err(
          `${file}: a patch is named by two digits and a few words (01-what-it-fixes.patch): the digits order a package's patches`
        ),
      NoHeader: ({ patch: file }) =>
        err(
          `${file}: has no header. Above its first "diff --git" write Package, Applies-to, Upstream, Why, Remove-when and Test, a line each (docs/patches.md)`
        ),
      MissingField: ({ patch: file, field }) => err(`${file}: its header has no "${field}:" (docs/patches.md)`),
      NoDiff: ({ patch: file }) => err(`${file}: changes no file: it has no "diff --git" line`),
      UpstreamUnclear: ({ patch: file, upstream }) =>
        err(
          `${file}: Upstream is "${upstream}". Write the address of the issue or pull request (https://…), or "${notYetReported}"`
        ),
      NoTest: ({ patch: file, test }) =>
        err(`${file}: its header names the test ${test}, which is not there. A patch has a test that fails without it`),
      SharedTest: ({ patch: file, test, first }) =>
        err(
          `${file}: its header names the test ${test}, which is ${first}'s. A patch has a test of its own: what fails without one patch shows nothing about another`
        ),
      Mixed: ({ folder }) =>
        err(
          `${folder}: its patches name more than one package or resolution. A folder holds the patches of one package at one resolution`
        ),
      BuiltDiffers: ({ built, folder }) =>
        err(
          `${built}: is not the patches of ${folder} one after another, so bun applies something else. Run \`bun run beep patches build\`, then \`bun install\``
        ),
      NotRegistered: ({ key, built }) =>
        err(
          `package.json: patchedDependencies does not give "${key}" the file "${built}", so bun does not apply it. Add that line, then run \`bun install\``
        ),
      Unexpected: ({ key, path }) =>
        err(
          `package.json: patchedDependencies gives "${key}" the file "${path}", and no folder under ${patchesFolder} holds patches for that. Remove the line, or give the patch its folder and header`
        ),
      StrayBuilt: ({ built }) =>
        err(
          `${built}: no folder of that name holds its patches. Remove it, or move its diff into a folder as one patch`
        ),
      NotInstalledVersion: ({ folder, name, appliesTo, holds }) =>
        err(
          `${folder}: its patches apply to ${name}@${appliesTo}, and bun.lock holds ${
            A.isReadonlyArrayEmpty(holds) ? "no such package" : A.join(holds, ", ")
          }: a patch for a version that is no longer installed. Re-make each patch for what is installed, or drop it`
        ),
      DoesNotApply: ({ patch: file, to, said }) =>
        err(
          `${file}: no longer applies to ${to} (${said}). Re-make the patch, or drop it if the library fixed the defect`
        ),
      NotInPlace: ({ name, built }) =>
        err(
          `node_modules/${name}: does not hold what ${built} writes, so the package runs unpatched. Run \`bun install\``
        ),
      NotWaiting: ({ file, task }) =>
        err(
          `${file}: the task "${task}" does not wait for ${installedTask}, so it can run on an install that is behind the patches and be replayed after \`bun install\` as if it had run with them. Add "${installedTask}" to its dependsOn, or to a task it depends on`
        ),
      Failed: ({ problems }) => err(`patches:check failed: ${plural(problems, "problem", "problems")}`)
    })
  }))
)

export type PatchesCheckFinding = typeof PatchesCheckFinding.Type

export declare namespace PatchesCheckFinding {
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<PatchesCheckFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `PatchesCheckFinding` in its serialized form, with `patches`, `packages`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly patches: number
      readonly packages: number
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"BadName"`. Read the decoded payload from `patch`.
   *
   * @category models
   */
  export type BadName = Extract<PatchesCheckFinding, { readonly _tag: "BadName" }>
  /**
   * The wire representation of the `BadName` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BadName {
    /**
     * The `BadName` case of `PatchesCheckFinding` in its serialized form, with `patch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BadName"
      readonly patch: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NoHeader"`. Read the decoded payload from `patch`.
   *
   * @category models
   */
  export type NoHeader = Extract<PatchesCheckFinding, { readonly _tag: "NoHeader" }>
  /**
   * The wire representation of the `NoHeader` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoHeader {
    /**
     * The `NoHeader` case of `PatchesCheckFinding` in its serialized form, with `patch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoHeader"
      readonly patch: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"MissingField"`.
   *
   * @category models
   */
  export type MissingField = Extract<PatchesCheckFinding, { readonly _tag: "MissingField" }>
  /**
   * The wire representation of the `MissingField` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MissingField {
    /**
     * The `MissingField` case of `PatchesCheckFinding` in its serialized form, with `patch`, `field`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MissingField"
      readonly patch: string
      readonly field: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NoDiff"`. Read the decoded payload from `patch`.
   *
   * @category models
   */
  export type NoDiff = Extract<PatchesCheckFinding, { readonly _tag: "NoDiff" }>
  /**
   * The wire representation of the `NoDiff` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoDiff {
    /**
     * The `NoDiff` case of `PatchesCheckFinding` in its serialized form, with `patch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoDiff"
      readonly patch: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"UpstreamUnclear"`.
   *
   * @category models
   */
  export type UpstreamUnclear = Extract<PatchesCheckFinding, { readonly _tag: "UpstreamUnclear" }>
  /**
   * The wire representation of the `UpstreamUnclear` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UpstreamUnclear {
    /**
     * The `UpstreamUnclear` case of `PatchesCheckFinding` in its serialized form, with `patch`, `upstream`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UpstreamUnclear"
      readonly patch: string
      readonly upstream: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NoTest"`.
   *
   * @category models
   */
  export type NoTest = Extract<PatchesCheckFinding, { readonly _tag: "NoTest" }>
  /**
   * The wire representation of the `NoTest` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoTest {
    /**
     * The `NoTest` case of `PatchesCheckFinding` in its serialized form, with `patch`, `test`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoTest"
      readonly patch: string
      readonly test: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"SharedTest"`.
   *
   * @category models
   */
  export type SharedTest = Extract<PatchesCheckFinding, { readonly _tag: "SharedTest" }>
  /**
   * The wire representation of the `SharedTest` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SharedTest {
    /**
     * The `SharedTest` case of `PatchesCheckFinding` in its serialized form, with `patch`, `test`, `first`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SharedTest"
      readonly patch: string
      readonly test: string
      readonly first: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"Mixed"`. Read the decoded payload from `folder`.
   *
   * @category models
   */
  export type Mixed = Extract<PatchesCheckFinding, { readonly _tag: "Mixed" }>
  /**
   * The wire representation of the `Mixed` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Mixed {
    /**
     * The `Mixed` case of `PatchesCheckFinding` in its serialized form, with `folder`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Mixed"
      readonly folder: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"BuiltDiffers"`.
   *
   * @category models
   */
  export type BuiltDiffers = Extract<PatchesCheckFinding, { readonly _tag: "BuiltDiffers" }>
  /**
   * The wire representation of the `BuiltDiffers` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BuiltDiffers {
    /**
     * The `BuiltDiffers` case of `PatchesCheckFinding` in its serialized form, with `built`, `folder`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BuiltDiffers"
      readonly built: string
      readonly folder: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NotRegistered"`.
   *
   * @category models
   */
  export type NotRegistered = Extract<PatchesCheckFinding, { readonly _tag: "NotRegistered" }>
  /**
   * The wire representation of the `NotRegistered` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotRegistered {
    /**
     * The `NotRegistered` case of `PatchesCheckFinding` in its serialized form, with `key`, `built`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotRegistered"
      readonly key: string
      readonly built: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"Unexpected"`.
   *
   * @category models
   */
  export type Unexpected = Extract<PatchesCheckFinding, { readonly _tag: "Unexpected" }>
  /**
   * The wire representation of the `Unexpected` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unexpected {
    /**
     * The `Unexpected` case of `PatchesCheckFinding` in its serialized form, with `key`, `path`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unexpected"
      readonly key: string
      readonly path: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"StrayBuilt"`. Read the decoded payload from `built`.
   *
   * @category models
   */
  export type StrayBuilt = Extract<PatchesCheckFinding, { readonly _tag: "StrayBuilt" }>
  /**
   * The wire representation of the `StrayBuilt` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StrayBuilt {
    /**
     * The `StrayBuilt` case of `PatchesCheckFinding` in its serialized form, with `built`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StrayBuilt"
      readonly built: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NotInstalledVersion"`.
   *
   * @category models
   */
  export type NotInstalledVersion = Extract<PatchesCheckFinding, { readonly _tag: "NotInstalledVersion" }>
  /**
   * The wire representation of the `NotInstalledVersion` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotInstalledVersion {
    /**
     * The `NotInstalledVersion` case of `PatchesCheckFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotInstalledVersion"
      readonly folder: string
      readonly name: string
      readonly appliesTo: string
      readonly holds: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"DoesNotApply"`.
   *
   * @category models
   */
  export type DoesNotApply = Extract<PatchesCheckFinding, { readonly _tag: "DoesNotApply" }>
  /**
   * The wire representation of the `DoesNotApply` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DoesNotApply {
    /**
     * The `DoesNotApply` case of `PatchesCheckFinding` in its serialized form, with `patch`, `to`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DoesNotApply"
      readonly patch: string
      readonly to: string
      readonly said: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NotInPlace"`.
   *
   * @category models
   */
  export type NotInPlace = Extract<PatchesCheckFinding, { readonly _tag: "NotInPlace" }>
  /**
   * The wire representation of the `NotInPlace` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotInPlace {
    /**
     * The `NotInPlace` case of `PatchesCheckFinding` in its serialized form, with `name`, `built`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotInPlace"
      readonly name: string
      readonly built: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"NotWaiting"`.
   *
   * @category models
   */
  export type NotWaiting = Extract<PatchesCheckFinding, { readonly _tag: "NotWaiting" }>
  /**
   * The wire representation of the `NotWaiting` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotWaiting {
    /**
     * The `NotWaiting` case of `PatchesCheckFinding` in its serialized form, with `file`, `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotWaiting"
      readonly file: string
      readonly task: string
    }
  }
  /**
   * Narrows `PatchesCheckFinding` to records whose `_tag` is `"Failed"`. Read the decoded payload from `problems`.
   *
   * @category models
   */
  export type Failed = Extract<PatchesCheckFinding, { readonly _tag: "Failed" }>
  /**
   * The wire representation of the `Failed` case of `PatchesCheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The `Failed` case of `PatchesCheckFinding` in its serialized form, with `problems`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly problems: number
    }
  }
  /**
   * The encoded form accepted by the `PatchesCheckFinding` schema.
   *
   * @see {@link PatchesCheckFinding} for the schema that distinguishes the cases including `Held.Encoded` and `BadName.Encoded`
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | BadName.Encoded
    | NoHeader.Encoded
    | MissingField.Encoded
    | NoDiff.Encoded
    | UpstreamUnclear.Encoded
    | NoTest.Encoded
    | SharedTest.Encoded
    | Mixed.Encoded
    | BuiltDiffers.Encoded
    | NotRegistered.Encoded
    | Unexpected.Encoded
    | StrayBuilt.Encoded
    | NotInstalledVersion.Encoded
    | DoesNotApply.Encoded
    | NotInPlace.Encoded
    | NotWaiting.Encoded
    | Failed.Encoded
}

/**
 * The task every run of code waits for: what is installed holds what the patches write (`patches installed`). It is
 * the patches folder's task, not the tooling package's with the laws: turbo puts a package's own `turbo.json` into
 * each of its tasks' hashes, and so into every task that waits for it, and the tooling package's changes with every
 * law.
 *
 * @category constants
 */
export const installedTask = "@inventory/patches#patches:installed"

/** A patch's file name: two digits and a few words, `01-what-it-fixes.patch`. */
const PatchFileName = S.String.check(S.isPattern(/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.patch$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
// An address a person can open: a host, and a path on it. `https://` alone, or a host with nothing after it, names
// no issue and no pull request.
const address = /^https:\/\/[^\s/]+\.[^\s/]+\/\S+$/
/** What `Upstream` may say: not reported yet, or the address of the issue or pull request. */
// literal-case: the Upstream value people write in a patch file's header
const UpstreamSaid = S.Union([S.Literal(notYetReported), S.String.check(S.isPattern(address))]).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
const one = (finding: PatchesCheckFinding) => A.of(finding)
const none = A.empty<PatchesCheckFinding>()
const { cases } = PatchesCheckFinding

/** What a patch file says of itself: its name, its header and its test. */
const ofItself = Effect.fn("PatchesCheck.ofItself")(function* (
  file: PatchFile
): Effect.fn.Return<ReadonlyArray<PatchesCheckFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const test = O.map(patchHeader(file.read), (header) => `${patchesFolder}/${header.test}`)
  const testThere = yield* O.match(test, {
    onNone: () => Effect.succeed(true),
    onSome: (path) => repo.exists(repo.join(repo.root, path))
  })
  return A.flatten([
    PatchFileName.is(file.name) ? none : one(cases.BadName.make({ patch: file.file })),
    patchReadGuards.Absent(file.read)
      ? one(cases.NoHeader.make({ patch: file.file }))
      : patchReadGuards.Incomplete(file.read)
        ? A.map(file.read.missing, (field) => cases.MissingField.make({ patch: file.file, field }))
        : none,
    A.isReadonlyArrayEmpty(file.read.touched) ? one(cases.NoDiff.make({ patch: file.file })) : none,
    O.match(patchHeader(file.read), {
      onNone: () => none,
      onSome: (header) =>
        UpstreamSaid.is(header.upstream)
          ? none
          : one(cases.UpstreamUnclear.make({ patch: file.file, upstream: header.upstream }))
    }),
    O.match(test, {
      onNone: () => none,
      onSome: (path) => (testThere ? none : one(cases.NoTest.make({ patch: file.file, test: path })))
    })
  ])
})

/** The parts of a `turbo.json` that say which task waits for which. */
class TurboTasks extends S.Class<TurboTasks, { readonly brand: unique symbol }>($I.id("TurboTasks"))(
  {
    tasks: S.Record(
      S.String,
      S.Struct({
        dependsOn: S.Array(S.String).pipe(
          S.annotateKey({ description: "The tasks this one waits for: `name`, `^name`, `package#name` or `//#name`" }),
          S.OptionFromOptionalKey
        )
      })
    ).pipe(
      S.annotateKey({ description: "The tasks, a root task as //#name" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  },
  { description: "Which task of a turbo.json waits for which" }
) {}

/**
 * Whether a task waits for the install to be read: it names the root task, or a task it waits for does. A task is
 * looked up in the root's `turbo.json` by the name it is waited for under, without the `^` of "in the packages
 * this one depends on".
 *
 * **Example** (Following test prerequisites through a transit task)
 *
 * ```ts
 * import { waits } from "./PatchesCheck.check.ts"
 *
 * waits({ transit: ["^transit", "@inventory/patches#patches:installed"], test: ["transit"], prove: [] })(["transit"]) // => true
 * ```
 *
 * @category predicates
 */
export const waits =
  (root: R.ReadonlyRecord<string, ReadonlyArray<string>>) =>
  (dependsOn: ReadonlyArray<string>): boolean => {
    const reach: {
      (seen: ReadonlyArray<string>): (names: ReadonlyArray<string>) => boolean
      (names: ReadonlyArray<string>, seen: ReadonlyArray<string>): boolean
    } = dual(2, (names: ReadonlyArray<string>, seen: ReadonlyArray<string>): boolean =>
      A.some(names, (written) => {
        const name = Str.replace(/^\^/, "")(written)
        if (name === installedTask) return true
        if (A.contains(seen, name)) return false
        return reach(
          O.getOrElse(R.get(root, name), () => A.empty<string>()),
          A.append(seen, name)
        )
      })
    )
    return reach(dependsOn, A.empty())
  }

/**
 * Every task a package runs that does not wait for the install to be read: in the root's `turbo.json` each task
 * that is not a root task, and in a package's own `turbo.json` each task that states what it waits for, which
 * replaces what the root says for it. With no `turbo.json` at the root there is nothing to hold.
 */
const notWaiting = Effect.fn("PatchesCheck.notWaiting")(function* (): Effect.fn.Return<
  ReadonlyArray<PatchesCheckFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const rootFile = repo.join(repo.root, "turbo.json")
  if (!(yield* repo.exists(rootFile))) return none
  const read = Effect.fnUntraced(function* (
    absolute: string
  ): Effect.fn.Return<Record<string, ReadonlyArray<string>>, RepoError> {
    const text = yield* repo.text(absolute)
    const config = yield* decodeJsonc(TurboTasks)(repo.relative(absolute, repo.root), text)
    return R.map(config.tasks, (task) => O.getOrElse(task.dependsOn, A.empty<string>))
  })
  const root = yield* read(rootFile)
  const reaches = waits(root)
  const ofRoot = A.flatMap(R.toEntries(root), ([task, dependsOn]) =>
    O.isSome(rootTaskOf(task)) || reaches(dependsOn) ? none : one(cases.NotWaiting.make({ file: "turbo.json", task }))
  )
  const workspaces = yield* repo.workspaces
  const perPackage = yield* Effect.forEach(
    workspaces,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<ReadonlyArray<PatchesCheckFinding>, RepoError> {
      const absolute = repo.join(workspace.dir, "turbo.json")
      if (!(yield* repo.exists(absolute))) return none
      const text = yield* repo.text(absolute)
      const file = repo.relative(absolute, repo.root)
      const config = yield* decodeJsonc(TurboTasks)(file, text)
      // A name with no `#` that this file declares and the root does not is this package's own task, as turbo reads it
      // (the patches folder's own tasks may wait for its `patches:installed` so).
      const named = O.match(workspace.manifest.name, {
        onNone: () => (name: string) => name,
        onSome:
          (own) =>
          (name: string): string =>
            Str.includes("#")(name) || Str.startsWith("^")(name) || R.has(root, name) || !R.has(config.tasks, name)
              ? name
              : `${own}#${name}`
      })
      return A.flatMap(R.toEntries(config.tasks), ([task, stated]) =>
        O.isNone(stated.dependsOn) || reaches(A.map(stated.dependsOn.value, named))
          ? none
          : one(cases.NotWaiting.make({ file, task }))
      )
    }),
    { concurrency: 1 }
  )
  return A.appendAll(ofRoot, A.flatten(perPackage))
})

/** A set whose patches share one header, with what the root registers and the lock it holds. */
interface SetWiring {
  readonly set: PatchSet
  readonly header: PatchHeader
  readonly registered: R.ReadonlyRecord<string, string>
  readonly lock: string
}

/** Whether a set's built file is current, registered under its key, and its version installed. */
const wiredFindings = Effect.fnUntraced(function* ({
  header,
  lock,
  registered,
  set
}: SetWiring): Effect.fn.Return<ReadonlyArray<PatchesCheckFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const folder = `${patchesFolder}/${set.name}`
  const key = patchKeyText(header)
  const builtFile = repo.join(repo.root, set.built)
  const builtNow = (yield* repo.exists(builtFile)) ? yield* repo.text(builtFile) : ""
  const holds = resolutionsOf(header.package)(lock)
  return A.flatten([
    builtNow === builtText(set) ? none : one(cases.BuiltDiffers.make({ built: set.built, folder })),
    R.some(registered, (path, name) => name === key && path === set.built)
      ? none
      : one(cases.NotRegistered.make({ key, built: set.built })),
    A.contains(holds, header.appliesTo)
      ? none
      : one(cases.NotInstalledVersion.make({ folder, name: header.package, appliesTo: header.appliesTo, holds }))
  ])
})

/** Whether a wired set's patches apply to the kept file they name, and are in place in what is installed. */
const appliedFindings = Effect.fnUntraced(function* ({
  header,
  set
}: Pick<SetWiring, "set" | "header">): Effect.fn.Return<ReadonlyArray<PatchesCheckFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const kept = isKeptFile(header.appliesTo) && (yield* repo.exists(repo.join(repo.root, header.appliesTo)))
  const refused = kept
    ? yield* inTempFolder(
        Effect.fnUntraced(function* (dir): Effect.fn.Return<O.Option<Refused>, RepoError, Repo> {
          yield* unpack(header.appliesTo, dir)
          return yield* applyEach(set, dir)
        })
      )
    : O.none()
  if (O.isSome(refused)) {
    return one(
      cases.DoesNotApply.make({ patch: refused.value.patch.file, to: header.appliesTo, said: refused.value.said })
    )
  }
  const inPlace = yield* holdsPatches(header.package, set.built)
  return inPlace ? none : one(cases.NotInPlace.make({ name: header.package, built: set.built }))
})

/**
 * Checks every patch under the patches workspace against the root's `package.json`, `bun.lock`, the kept files and
 * what is installed.
 *
 * @category programs
 */
export const patchesCheck = Effect.fn("PatchesCheck.patchesCheck")(function* (): Effect.fn.Return<
  A.NonEmptyReadonlyArray<PatchesCheckFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const { sets, builtFiles } = yield* readPatches()
  const manifest = yield* repo.json(PatchedManifest)(repo.join(repo.root, "package.json"))
  const registered = manifest.patchedDependencies
  const lockFile = repo.join(repo.root, "bun.lock")
  const lock = (yield* repo.exists(lockFile)) ? yield* repo.text(lockFile) : ""

  const checkSet = Effect.fnUntraced(function* (
    set: PatchSet
  ): Effect.fn.Return<ReadonlyArray<PatchesCheckFinding>, RepoError, Repo> {
    const perPatch = yield* Effect.forEach(set.patches, ofItself, { concurrency: 1 })
    const themselves = A.flatten(perPatch)
    if (A.isReadonlyArrayNonEmpty(themselves)) return themselves
    const shared = headerOf(set)
    if (O.isNone(shared)) return one(cases.Mixed.make({ folder: `${patchesFolder}/${set.name}` }))
    const header = shared.value
    const wired = yield* wiredFindings({ set, header, registered, lock })
    if (A.isReadonlyArrayNonEmpty(wired)) return wired
    return yield* appliedFindings({ set, header })
  })
  const perSet = yield* Effect.forEach(sets, checkSet, { concurrency: 1 })

  const expected = A.map(sets, (set) => ({
    built: set.built,
    key: O.map(headerOf(set), patchKeyText)
  }))
  const strays = A.map(
    A.filter(builtFiles, (built) => !A.some(sets, (set) => set.built === built)),
    (built) => cases.StrayBuilt.make({ built })
  )
  // A line whose file is a package's, under another key, is the old resolution's: bun warns and applies nothing.
  // A package whose patches do not say what they apply to has that said above, and its line is left alone.
  const unexpected = A.map(
    A.filter(
      R.toEntries(registered),
      ([key, path]) => !A.some(expected, (set) => set.built === path && (O.isNone(set.key) || O.contains(set.key, key)))
    ),
    ([key, path]) => cases.Unexpected.make({ key, path })
  )
  // A test is one patch's: the first to name it keeps it, and each later one is told whose it is.
  const naming = A.flatMap(sets, (set) =>
    A.filterMap(
      set.patches,
      Filter.fromPredicateOption((file) =>
        O.map(patchHeader(file.read), (header) => ({ patch: file.file, test: `${patchesFolder}/${header.test}` }))
      )
    )
  )
  const shared = A.filterMap(naming, (one, index) =>
    A.findFirst(A.take(naming, index), (earlier) => earlier.test === one.test).pipe(
      O.map((earlier) => cases.SharedTest.make({ patch: one.patch, test: one.test, first: earlier.patch })),
      Result.fromOption(() => undefined)
    )
  )
  const waiting = yield* notWaiting()
  const problems = A.flatten([A.flatten(perSet), shared, strays, unexpected, waiting])
  if (A.isReadonlyArrayNonEmpty(problems)) {
    return A.append<PatchesCheckFinding, PatchesCheckFinding>(
      problems,
      cases.Failed.make({ problems: problems.length })
    )
  }
  return one(
    cases.Held.make({
      patches: A.reduce(sets, 0, (sum, set) => sum + set.patches.length),
      packages: sets.length
    })
  )
})
