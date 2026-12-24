/**
 * The four lockfile formats this package parses and the mapping between a format and its lockfile filenames.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The lockfile formats this package parses: bun's `bun.lock` (JSONC), npm's `package-lock.json` (JSON), pnpm's `pnpm-lock.yaml` and yarn Berry's `yarn.lock` (both YAML).
 *
 * **Details**
 *
 * The literal names the lockfile format, not the package manager that happens to write it — this package models
 * lockfiles. Yarn support is Berry only; classic (v1) `yarn.lock` is not YAML and fails `Lockfile.parse` with a typed
 * `LockfileParseError`.
 *
 * The format literal says nothing about which versions of that format are supported: pnpm `lockfileVersion` 9+ and npm
 * `lockfileVersion` 3+ parse, and older ones fail typed.
 *
 * **Example** (Validate a format name)
 *
 * ```ts
 * import { LockfileFormat } from "@beep/lockfiles/LockfileFormat"
 *
 * LockfileFormat.is("pnpm") // => true
 * ```
 *
 * @see {@link LockfileFormat.Encoded} for the input alternatives including `"bun"` and `"npm"`
 * @category models
 */
// literal-case: package manager CLI and lockfile format names
export const LockfileFormat = LiteralKit(["bun", "npm", "pnpm", "yarn"]).pipe(
  $I.annotate("LockfileFormat", {
    description:
      "The lockfile formats this package parses: bun's `bun.lock` (JSONC), npm's `package-lock.json` (JSON), pnpm's `pnpm-lock.yaml` and yarn Berry's `yarn.lock` (both YAML)."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

export type LockfileFormat = typeof LockfileFormat.Type

export declare namespace LockfileFormat {
  /**
   * `LockfileFormat` as it is encoded.
   *
   * @see {@link LockfileFormat} for the schema that distinguishes the cases including `"bun"` and `"npm"`
   * @category models
   */
  export type Encoded = "bun" | "npm" | "pnpm" | "yarn"
}

const FILENAMES: R.ReadonlyRecord<LockfileFormat, readonly [primary: string, ...alternates: ReadonlyArray<string>]> = {
  bun: ["bun.lock", "bun.lockb"],
  npm: ["package-lock.json", "npm-shrinkwrap.json"],
  pnpm: ["pnpm-lock.yaml"],
  yarn: ["yarn.lock"]
}

/**
 * The conventional lockfile filename for a format: `"bun.lock"`, `"package-lock.json"`, `"pnpm-lock.yaml"` or
 * `"yarn.lock"`.
 *
 * **Details**
 *
 * Returns the primary name only — the first element of {@link filenamesFor}, which detection that must also see the
 * genuine alternates should use.
 *
 * **Example** (Find the conventional npm filename)
 *
 * ```ts
 * import { filenameFor } from "@beep/lockfiles/LockfileFormat"
 *
 * filenameFor("npm") // => "package-lock.json"
 * ```
 *
 * @category getters
 */
export const filenameFor = (format: LockfileFormat): string => FILENAMES[format][0]

/**
 * Every filename a format is genuinely written under, primary first.
 *
 * **Details**
 *
 * Real detection needs more than the conventional name: npm honours `npm-shrinkwrap.json` (and prefers it over
 * `package-lock.json` when both exist — the ordering here is conventional-name-first, not npm's own precedence), and
 * bun has shipped two formats, the current text `bun.lock` and the older binary `bun.lockb`. pnpm and yarn each have
 * exactly one.
 *
 * Only genuine lockfile spellings appear here. Files that merely influence what an install resolves to —
 * `pnpm-workspace.yaml`, `.pnpmfile.cjs`, yarn's PnP artifacts — are a consumer's cache policy, not alternates of the
 * lockfile.
 *
 * Two deliberate asymmetries with the rest of this module: `bun.lockb` is a detection alternate but not a parse target
 * (`Lockfile.parse` takes text; the binary format fails typed), and {@link fromFilename} keeps answering for the
 * primary names only.
 *
 * **Example** (Include binary bun detection)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { filenamesFor } from "@beep/lockfiles/LockfileFormat"
 *
 * A.join(filenamesFor("bun"), ", ") // => "bun.lock, bun.lockb"
 * ```
 *
 * @category getters
 */
export const filenamesFor = (format: LockfileFormat): readonly [string, ...ReadonlyArray<string>] => FILENAMES[format]

/**
 * The format a lockfile filename identifies, if any.
 *
 * **Details**
 *
 * Matches exact conventional filenames only (`"bun.lock"`, `"package-lock.json"`, `"pnpm-lock.yaml"`, `"yarn.lock"`) —
 * paths, other spellings and the {@link filenamesFor} alternates return `Option.none()`.
 *
 * **Example** (Reject alternate filenames)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { fromFilename } from "@beep/lockfiles/LockfileFormat"
 *
 * O.isNone(fromFilename("npm-shrinkwrap.json")) // => true
 * ```
 *
 * @category converting
 */
export const fromFilename = (name: string): O.Option<LockfileFormat> => {
  for (const format of LockfileFormat.literals) {
    if (FILENAMES[format][0] === name) return O.some(format)
  }
  return O.none()
}

/**
 * Why a lockfile stream could not yield a single lockfile document.
 *
 * **Example** (Validate a framing failure reason)
 *
 * ```ts
 * import { FramingReason } from "@beep/lockfiles/LockfileFormat"
 *
 * FramingReason.is("NoImporters") // => true
 * ```
 *
 * @see {@link FramingReason.Encoded} for the input alternatives including `"NoLockfileDocument"` and `"NoImporters"`
 * @category models
 */
export const FramingReason = LiteralKit(["NoLockfileDocument", "NoImporters", "UnexpectedDocuments"]).pipe(
  $I.annotate("FramingReason", {
    description: "Why a lockfile stream could not yield a single lockfile document."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

export type FramingReason = typeof FramingReason.Type

export declare namespace FramingReason {
  /**
   * `FramingReason` as it is encoded.
   *
   * @see {@link FramingReason} for the schema that distinguishes the cases including `"NoLockfileDocument"` and `"NoImporters"`
   * @category models
   */
  export type Encoded = "NoLockfileDocument" | "NoImporters" | "UnexpectedDocuments"
}
