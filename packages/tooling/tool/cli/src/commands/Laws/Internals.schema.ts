/**
 * The internals law classifies each workspace file, checks it against the package’s public API rules, and reports
 * the rule and location for each violation in repository-owned code.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A rule of the public API standard that the law reads
 *
 * **Details**
 *
 * A rule the law reads, named by the check name in the internals standard, in the order the standard lists them.
 *
 * @see {@link InternalsRule.Encoded} for the input alternatives including `"no-exports"` and `"exported-internal"`
 * @category models
 */
// literal-case: typed after `laws internals --rule`, each the name of its check in the standard it reads
export const InternalsRule = LiteralKit([
  "no-exports",
  "exported-internal",
  "reachable-internal",
  "undenied-internal",
  "dead-key",
  "stray-wildcard",
  "index-key",
  "barrel",
  "reexported-internal",
  "internal-signature",
  "internal-cycle",
  "unexported-import",
  "self-import",
  "internal-name",
  "unexported-public"
]).pipe($I.annotate("InternalsRule", { description: "A rule of the public API standard that the law reads" }))

export type InternalsRule = typeof InternalsRule.Type

export declare namespace InternalsRule {
  /**
   * The encoded form accepted by the `InternalsRule` schema.
   *
   * @see {@link InternalsRule} for the schema that distinguishes the cases including `"no-exports"` and `"exported-internal"`
   * @category models
   */
  export type Encoded =
    | "no-exports"
    | "exported-internal"
    | "reachable-internal"
    | "undenied-internal"
    | "dead-key"
    | "stray-wildcard"
    | "index-key"
    | "barrel"
    | "reexported-internal"
    | "internal-signature"
    | "internal-cycle"
    | "unexported-import"
    | "self-import"
    | "internal-name"
    | "unexported-public"
}

/**
 * What a file is to its package's surface
 *
 * **Details**
 *
 * What a file under a workspace's `src/` or `test/` is to its package. A file is one of these, the first that fits:
 * a test, generated, vendored, internal, public.
 *
 * @see {@link FileClass.Encoded} for the input alternatives including `"Public"` and `"Internal"`
 * @category models
 */
export const FileClass = LiteralKit(["Public", "Internal", "Test", "Vendored", "Generated"]).pipe(
  $I.annotate("FileClass", { description: "What a file is to its package's surface" }),
  withStatics((schema) => ({
    /** The word each kind of file is printed as, on its `file` line. */
    fileClassWords: schema.match({
      Public: () => "public",
      Internal: () => "internal",
      Test: () => "test",
      Vendored: () => "vendored",
      Generated: () => "generated"
    })
  }))
)

export type FileClass = typeof FileClass.Type

export declare namespace FileClass {
  /**
   * The encoded value of `FileClass`, written out.
   *
   * @see {@link FileClass} for the schema that distinguishes the cases including `"Public"` and `"Internal"`
   * @category models
   */
  export type Encoded = "Public" | "Internal" | "Test" | "Vendored" | "Generated"
}

/**
 * One place that breaks one rule of the public API standard
 *
 * **Details**
 *
 * One place that breaks one rule.
 *
 * @see {@link Break.Encoded} for fields such as `rule` and `dir`
 * @see {@link InternalsRule} for the public API rule that was broken
 * @category models
 */
export class Break extends S.Opaque<Break, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: InternalsRule.pipe(S.annotateKey({ description: "The rule broken" })),
    dir: S.String.pipe(S.annotateKey({ description: "The workspace's folder, from the root" })),
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line, from 1" })),
    detail: S.String.pipe(S.annotateKey({ description: "What was found there: a key, a specifier, a name" })),
    vendored: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the file is vendored, so its break goes into the upstream note" })
    )
  }).pipe($I.annotate("Break", { description: "One place that breaks one rule of the public API standard" }))
) {}

export declare namespace Break {
  /**
   * The encoded value of `Break`, written out.
   *
   * @see {@link Break} for the schema that checks fields such as `rule` and `dir`
   * @category models
   */
  export interface Encoded {
    readonly rule: InternalsRule.Encoded
    readonly dir: string
    readonly file: string
    readonly line: number
    readonly detail: string
    readonly vendored: boolean
  }
}

const classCounts = {
  files: S.Int.pipe(S.annotateKey({ description: "How many files under src/ and test/" })),
  open: S.Int.pipe(S.annotateKey({ description: "How many are public" })),
  internal: S.Int.pipe(S.annotateKey({ description: "How many are internal" })),
  test: S.Int.pipe(S.annotateKey({ description: "How many are tests" })),
  vendored: S.Int.pipe(S.annotateKey({ description: "How many are vendored" })),
  generated: S.Int.pipe(S.annotateKey({ description: "How many are generated" }))
}

/**
 * What the law read, how many places break each rule, and each place
 *
 * **Details**
 *
 * What `laws internals` finds: what it read, how many places break each rule, each place, and on request one line
 * for each workspace and one for each file.
 *
 * @see {@link InternalsFinding.Encoded} for the input alternatives including `Read.Encoded` and `Tally.Encoded`
 * @see {@link FileClass} for the file categories the check distinguishes
 * @see {@link Break} for the details of a reported violation
 * @see {@link InternalsRule} for the rules the check applies
 * @category models
 */
export const InternalsFinding = S.TaggedUnion({
  Read: {
    workspaces: S.Int.pipe(S.annotateKey({ description: "How many workspaces were read" })),
    ...classCounts
  },
  Tally: {
    rule: InternalsRule.pipe(S.annotateKey({ description: "The rule" })),
    count: S.Int.pipe(S.annotateKey({ description: "How many places break it" })),
    vendored: S.Int.pipe(S.annotateKey({ description: "How many of those are in vendored files" }))
  },
  Broken: { at: Break.pipe(S.annotateKey({ description: "The place" })) },
  Workspace: {
    dir: S.String.pipe(S.annotateKey({ description: "The workspace's folder, from the root" })),
    keys: S.Int.pipe(S.annotateKey({ description: "How many export keys it has; -1 when it has no exports field" })),
    wild: S.Int.pipe(S.annotateKey({ description: "How many of its keys are pattern keys with a target" })),
    denied: S.Int.pipe(S.annotateKey({ description: "How many of its keys are null" })),
    ...classCounts
  },
  File: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    is: FileClass.pipe(S.annotateKey({ description: "What it is to its package" }))
  }
}).pipe(
  $I.annotate("InternalsFinding", {
    description: "What the law read, how many places break each rule, and each place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints. Owned breaks go to standard error and fail the check. Vendored breaks go to standard output.
     *
     * @category rendering
     */
    internalsSentence: schema.match({
      Read: (read) => out(`internals:check  read ${read.workspaces} workspaces, ${classWords(read)}`),
      Tally: ({ rule, count, vendored }) =>
        out(`internals:check  ${rule}: ${count}${vendored > 0 ? ` (${vendored} vendored)` : ""}`),
      Broken: ({ at }) =>
        (at.vendored ? out : err)(
          `${at.rule}  ${at.dir}  ${at.file}:${at.line}  ${at.detail}${at.vendored ? "  (vendored)" : ""}`
        ),
      Workspace: (workspace) =>
        out(
          `workspace  ${workspace.dir}  ${workspace.keys < 0 ? "no exports field" : `${workspace.keys} keys, ${workspace.wild} pattern, ${workspace.denied} null`}, ${classWords(workspace)}`
        ),
      File: ({ file, is }) => out(`file  ${FileClass.fileClassWords(is)}  ${file}`)
    })
  }))
)

export type InternalsFinding = typeof InternalsFinding.Type

interface ClassCountsEncoded {
  readonly files: number
  readonly open: number
  readonly internal: number
  readonly test: number
  readonly vendored: number
  readonly generated: number
}

export declare namespace InternalsFinding {
  /**
   * Narrows `InternalsFinding` to records whose `_tag` is `"Read"`. Read the decoded payload from `workspaces`.
   *
   * @category models
   */
  export type Read = Extract<InternalsFinding, { readonly _tag: "Read" }>
  /**
   * The wire representation of the `Read` case of `InternalsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The `Read` case of `InternalsFinding` in its serialized form, with `workspaces`.
     *
     * @category models
     */
    export interface Encoded extends ClassCountsEncoded {
      readonly _tag: "Read"
      readonly workspaces: number
    }
  }
  /**
   * Narrows `InternalsFinding` to records whose `_tag` is `"Tally"`.
   *
   * @category models
   */
  export type Tally = Extract<InternalsFinding, { readonly _tag: "Tally" }>
  /**
   * The wire representation of the `Tally` case of `InternalsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Tally {
    /**
     * The `Tally` case of `InternalsFinding` in its serialized form, with `rule`, `count`, `vendored`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Tally"
      readonly rule: InternalsRule.Encoded
      readonly count: number
      readonly vendored: number
    }
  }
  /**
   * Narrows `InternalsFinding` to records whose `_tag` is `"Broken"`. Read the decoded payload from `at`.
   *
   * @category models
   */
  export type Broken = Extract<InternalsFinding, { readonly _tag: "Broken" }>
  /**
   * The wire representation of the `Broken` case of `InternalsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Broken {
    /**
     * The `Broken` case of `InternalsFinding` in its serialized form, with `at`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Broken"
      readonly at: Break.Encoded
    }
  }
  /**
   * Narrows `InternalsFinding` to records whose `_tag` is `"Workspace"`.
   *
   * @category models
   */
  export type Workspace = Extract<InternalsFinding, { readonly _tag: "Workspace" }>
  /**
   * The wire representation of the `Workspace` case of `InternalsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Workspace {
    /**
     * The `Workspace` case of `InternalsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded extends ClassCountsEncoded {
      readonly _tag: "Workspace"
      readonly dir: string
      readonly keys: number
      readonly wild: number
      readonly denied: number
    }
  }
  /**
   * Narrows `InternalsFinding` to records whose `_tag` is `"File"`.
   *
   * @category models
   */
  export type File = Extract<InternalsFinding, { readonly _tag: "File" }>
  /**
   * The wire representation of the `File` case of `InternalsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace File {
    /**
     * The `File` case of `InternalsFinding` in its serialized form, with `file`, `is`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "File"
      readonly file: string
      readonly is: FileClass.Encoded
    }
  }
  /**
   * The encoded form accepted by the `InternalsFinding` schema.
   *
   * @see {@link InternalsFinding} for the schema that distinguishes the cases including `Read.Encoded` and `Tally.Encoded`
   * @category models
   */
  export type Encoded = Read.Encoded | Tally.Encoded | Broken.Encoded | Workspace.Encoded | File.Encoded
}

const classWords = (counts: ClassCountsEncoded): string =>
  `${counts.files} files: ${counts.open} public, ${counts.internal} internal, ${counts.test} test, ${counts.vendored} vendored, ${counts.generated} generated`
