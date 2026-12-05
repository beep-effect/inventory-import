/**
 * What `laws internals` says: the rules of docs/standards/internals.md it reads (PS-1 to PS-14), what a file of a
 * workspace is to its package, one break of a rule, and the lines the law prints. The law is the reader of
 * goals/public-surface: it refuses breaks in files the repository owns.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A rule of the public-surface standard that the law reads
 *
 * **Details**
 *
 * A rule the law reads, named as docs/standards/internals.md names its check, in the order the standard lists them.
 *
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
]).pipe($I.annotate("InternalsRule", { description: "A rule of the public-surface standard that the law reads" }))

/**
 * The decoded value of `InternalsRule`.
 *
 * @category models
 */
export type InternalsRule = typeof InternalsRule.Type

/** The encoded value of `InternalsRule`, written out. */
export declare namespace InternalsRule {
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
 * @category models
 */
export const FileClass = LiteralKit(["Public", "Internal", "Test", "Vendored", "Generated"]).pipe(
  $I.annotate("FileClass", { description: "What a file is to its package's surface" })
)

/**
 * The decoded value of `FileClass`.
 *
 * @category models
 */
export type FileClass = typeof FileClass.Type

export declare namespace FileClass {
  /**
   * The encoded value of `FileClass`, written out.
   *
   * @category models
   */
  export type Encoded = "Public" | "Internal" | "Test" | "Vendored" | "Generated"
}

/** The word each kind of file is printed as, on its `file` line. */
const fileClassWords: (is: FileClass) => string = FileClass.match({
  Public: () => "public",
  Internal: () => "internal",
  Test: () => "test",
  Vendored: () => "vendored",
  Generated: () => "generated"
})

/**
 * One place that breaks one rule of the public-surface standard
 *
 * **Details**
 *
 * One place that breaks one rule.
 *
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
  }).pipe($I.annotate("Break", { description: "One place that breaks one rule of the public-surface standard" }))
) {}

export declare namespace Break {
  /**
   * The encoded value of `Break`, written out.
   *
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
  })
)

/**
 * The decoded value of `InternalsFinding`.
 *
 * @category models
 */
export type InternalsFinding = typeof InternalsFinding.Type

interface ClassCountsEncoded {
  readonly files: number
  readonly open: number
  readonly internal: number
  readonly test: number
  readonly vendored: number
  readonly generated: number
}

/** The encoded value of `InternalsFinding`, written out, and each of its cases. */
export declare namespace InternalsFinding {
  export type Read = Extract<InternalsFinding, { readonly _tag: "Read" }>
  export namespace Read {
    export interface Encoded extends ClassCountsEncoded {
      readonly _tag: "Read"
      readonly workspaces: number
    }
  }
  export type Tally = Extract<InternalsFinding, { readonly _tag: "Tally" }>
  export namespace Tally {
    export interface Encoded {
      readonly _tag: "Tally"
      readonly rule: InternalsRule.Encoded
      readonly count: number
      readonly vendored: number
    }
  }
  export type Broken = Extract<InternalsFinding, { readonly _tag: "Broken" }>
  export namespace Broken {
    export interface Encoded {
      readonly _tag: "Broken"
      readonly at: Break.Encoded
    }
  }
  export type Workspace = Extract<InternalsFinding, { readonly _tag: "Workspace" }>
  export namespace Workspace {
    export interface Encoded extends ClassCountsEncoded {
      readonly _tag: "Workspace"
      readonly dir: string
      readonly keys: number
      readonly wild: number
      readonly denied: number
    }
  }
  export type File = Extract<InternalsFinding, { readonly _tag: "File" }>
  export namespace File {
    export interface Encoded {
      readonly _tag: "File"
      readonly file: string
      readonly is: FileClass.Encoded
    }
  }
  export type Encoded = Read.Encoded | Tally.Encoded | Broken.Encoded | Workspace.Encoded | File.Encoded
}

const classWords = (counts: ClassCountsEncoded): string =>
  `${counts.files} files: ${counts.open} public, ${counts.internal} internal, ${counts.test} test, ${counts.vendored} vendored, ${counts.generated} generated`

/**
 * The line each finding prints. Owned breaks go to standard error and fail the check. Vendored breaks go to standard output.
 *
 * @category formatting
 */
export const internalsSentence: (finding: InternalsFinding) => Line = InternalsFinding.match({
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
  File: ({ file, is }) => out(`file  ${fileClassWords(is)}  ${file}`)
})
