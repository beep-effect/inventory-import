/**
 * What a change is, for the checks: the one list of paths that make every job run, the one table that says what a
 * document is, and the profile a job is given (goals/change-classification; Benjamin, 2026-11-29: "One shared table,
 * the same commands"). `check changed`, `check affects` and `check profile` read these and define none of their own.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

const $I = $RepoCliId.create("commands/Check/CheckProfile.schema")

/**
 * Why a path is on the always-run list: `install` is what every workspace is built or installed from, so turbo's
 * own selection of packages cannot be trusted after it changes; `rules` is what decides a skip, so a pull request
 * that changes it is never judged by its own change.
 *
 * @category schemas
 */
export const AlwaysRunKind = LiteralKit(["install", "rules"]).pipe(
  $I.annoteSchema("AlwaysRunKind", { description: "What every install reads, or what decides a skip" })
)

/**
 * The decoded value of `AlwaysRunKind`.
 *
 * @category models
 */
export type AlwaysRunKind = typeof AlwaysRunKind.Type

/** The encoded value of `AlwaysRunKind`, written out. */
export declare namespace AlwaysRunKind {
  export type Encoded = "install" | "rules"
}

const kind = AlwaysRunKind.pipe(S.annotateKey({ description: "Why a change to it runs everything" }))

/**
 * One entry of the always-run list: a file at an exact path, everything under a folder, or a file of one name in
 * any folder.
 *
 * @category schemas
 */
export const AlwaysRunPath = S.TaggedUnion({
  File: {
    path: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    kind
  },
  Folder: {
    path: S.NonEmptyString.pipe(S.annotateKey({ description: "The folder, from the root, ending with a slash" })),
    kind
  },
  Named: {
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The file's name, in whichever folder it is" })),
    kind
  }
}).pipe($I.annoteSchema("AlwaysRunPath", { description: "A path whose change runs every job" }))

/**
 * The decoded value of `AlwaysRunPath`.
 *
 * @category models
 */
export type AlwaysRunPath = typeof AlwaysRunPath.Type

/** The cases of `AlwaysRunPath` and their encoded values, written out. */
export declare namespace AlwaysRunPath {
  export type File = Extract<AlwaysRunPath, { readonly _tag: "File" }>
  export namespace File {
    export interface Encoded {
      readonly _tag: "File"
      readonly path: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  export type Folder = Extract<AlwaysRunPath, { readonly _tag: "Folder" }>
  export namespace Folder {
    export interface Encoded {
      readonly _tag: "Folder"
      readonly path: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  export type Named = Extract<AlwaysRunPath, { readonly _tag: "Named" }>
  export namespace Named {
    export interface Encoded {
      readonly _tag: "Named"
      readonly name: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  export type Encoded = File.Encoded | Folder.Encoded | Named.Encoded
}

const file = (path: string, why: AlwaysRunKind) => AlwaysRunPath.cases.File.make({ path, kind: why })
const folder = (path: string, why: AlwaysRunKind) => AlwaysRunPath.cases.Folder.make({ path, kind: why })

/**
 * The always-run list, the only one. `install`: the root manifest and lockfile, the shared compiler and turbo
 * settings, turbo's global inputs (the tool pins, bun's settings, the patches bun applies to installed packages) and
 * the Alchemy packages kept as files. `rules`: every workspace's manifest (the dependency graph a skip is read
 * from), the workflows that ask for a profile, and the commands that answer.
 */
export const alwaysRun: ReadonlyArray<AlwaysRunPath> = [
  file("package.json", "install"),
  file("bun.lock", "install"),
  file("tsconfig.base.json", "install"),
  file("turbo.json", "install"),
  file(".bun-version", "install"),
  file(".tool-versions", "install"),
  file("bunfig.toml", "install"),
  folder("vendor/", "install"),
  folder("packages/patches/", "install"),
  AlwaysRunPath.cases.Named.make({ name: "package.json", kind: "rules" }),
  folder(".github/workflows/", "rules"),
  folder("packages/tooling/tool/cli/src/commands/Check/", "rules")
]

/** The last part of a path. */
const baseName = (path: string): string => O.getOrElse(A.last(Str.split("/")(path)), () => path)

const holds: (path: string) => (entry: AlwaysRunPath) => boolean = (path) =>
  AlwaysRunPath.match({
    File: (entry) => entry.path === path,
    Folder: (entry) => Str.startsWith(entry.path)(path),
    Named: (entry) => baseName(path) === entry.name
  })

/** The path an entry names, as a person reads it. */
export const alwaysRunLabel: (entry: AlwaysRunPath) => string = AlwaysRunPath.match({
  File: (entry) => entry.path,
  Folder: (entry) => entry.path,
  Named: (entry) => `a ${entry.name}`
})

/** The first entry of the always-run list that holds a path. */
export const alwaysRunMatch = (path: string): O.Option<AlwaysRunPath> => A.findFirst(alwaysRun, holds(path))

/** True when some changed file is what every install reads: turbo's own selection of packages is then not enough. */
export const installChanged = (changedFiles: ReadonlyArray<string>): boolean =>
  A.some(changedFiles, (path) =>
    A.some(alwaysRun, (entry) => AlwaysRunKind.is.install(entry.kind) && holds(path)(entry))
  )

/**
 * What a document is. A path is one when its extension is listed, it is under a listed folder or directly at the
 * root, and no package task reads it. Everything else is code, a path nothing here knows included.
 *
 * @category schemas
 */
export class DocumentsTable extends S.Opaque<DocumentsTable, { readonly brand: unique symbol }>()(
  S.Struct({
    folders: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Folders that hold documents, from the root, each ending with a slash" })
    ),
    extensions: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "File endings that are documents, each with its dot" })
    ),
    readByTasks: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Documents a package task names as an input: each is code" })
    )
  }).pipe($I.annoteSchema("DocumentsTable", { description: "Which paths are documents and not code" }))
) {}

/** The encoded value of `DocumentsTable`, written out. */
export declare namespace DocumentsTable {
  export interface Encoded {
    readonly folders: ReadonlyArray<string>
    readonly extensions: ReadonlyArray<string>
    readonly readByTasks: ReadonlyArray<string>
  }
}

/**
 * The documents table, the only one. Markdown alone: the folders also hold data the ontology's tasks read (`.yaml`,
 * `.ttl`, `.rq`, `.json`), which is code. `readByTasks` is empty until step 2 of the goal fills it from every
 * `turbo.json` and holds it with a test; no job skips on this table before then.
 */
export const documents: DocumentsTable = DocumentsTable.make({
  folders: ["docs/", "goals/", "explorations/"],
  extensions: [".md"],
  readByTasks: []
})

/** Whether a path is a document by a table. Markdown inside `packages/` or `apps/` is in no listed folder: code. */
export const isDocumentIn =
  (table: DocumentsTable) =>
  (path: string): boolean =>
    A.some(table.extensions, (extension) => Str.endsWith(extension)(path)) &&
    (!Str.includes("/")(path) || A.some(table.folders, (each) => Str.startsWith(each)(path))) &&
    !A.contains(table.readByTasks, path)

/** Whether a path is a document by the documents table. */
export const isDocument: (path: string) => boolean = isDocumentIn(documents)

/**
 * The jobs that ask for a profile: CI's, the preview deploy and the fallow audit.
 *
 * @category schemas
 */
export const ProfileJob = LiteralKit([
  "rest",
  "web",
  "slow",
  "prove",
  "verify",
  "fold",
  "reason",
  "two-reviewers",
  "preview",
  "fallow"
]).pipe($I.annoteSchema("ProfileJob", { description: "A job that runs or skips by the change's profile" }))

/**
 * The decoded value of `ProfileJob`.
 *
 * @category models
 */
export type ProfileJob = typeof ProfileJob.Type

/** The encoded value of `ProfileJob`, written out. */
export declare namespace ProfileJob {
  export type Encoded =
    | "rest"
    | "web"
    | "slow"
    | "prove"
    | "verify"
    | "fold"
    | "reason"
    | "two-reviewers"
    | "preview"
    | "fallow"
}

const files = S.Int.pipe(S.annotateKey({ description: "How many files changed" }))

/**
 * The kind of a change. `Unreadable`, `Rules` and `Unknown` each run every job: the change could not be read, it
 * touches the always-run list, or it holds a path that is neither a document nor in any workspace. `Documents` runs
 * the root laws and no package task. `Code` runs the jobs its files reach.
 *
 * @category schemas
 */
export const ChangeKind = S.TaggedUnion({
  Unreadable: {
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "What could not be read, in words" }))
  },
  Rules: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The first changed path on the always-run list" })),
    entry: S.NonEmptyString.pipe(S.annotateKey({ description: "The entry of the list that holds it" })),
    kind
  },
  Unknown: {
    file: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The first changed path that is no document and in no workspace" })
    )
  },
  Documents: { files },
  Code: { files }
}).pipe($I.annoteSchema("ChangeKind", { description: "What a change is, for the checks" }))

/**
 * The decoded value of `ChangeKind`.
 *
 * @category models
 */
export type ChangeKind = typeof ChangeKind.Type

/** The cases of `ChangeKind` and their encoded values, written out. */
export declare namespace ChangeKind {
  export type Unreadable = Extract<ChangeKind, { readonly _tag: "Unreadable" }>
  export namespace Unreadable {
    export interface Encoded {
      readonly _tag: "Unreadable"
      readonly why: string
    }
  }
  export type Rules = Extract<ChangeKind, { readonly _tag: "Rules" }>
  export namespace Rules {
    export interface Encoded {
      readonly _tag: "Rules"
      readonly file: string
      readonly entry: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  export type Unknown = Extract<ChangeKind, { readonly _tag: "Unknown" }>
  export namespace Unknown {
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly file: string
    }
  }
  export type Documents = Extract<ChangeKind, { readonly _tag: "Documents" }>
  export namespace Documents {
    export interface Encoded {
      readonly _tag: "Documents"
      readonly files: number
    }
  }
  export type Code = Extract<ChangeKind, { readonly _tag: "Code" }>
  export namespace Code {
    export interface Encoded {
      readonly _tag: "Code"
      readonly files: number
    }
  }
  export type Encoded = Unreadable.Encoded | Rules.Encoded | Unknown.Encoded | Documents.Encoded | Code.Encoded
}

/** True for the kinds that run every job whatever it is. */
export const runsEverything: (change: ChangeKind) => boolean = ChangeKind.match({
  Unreadable: () => true,
  Rules: () => true,
  Unknown: () => true,
  Documents: () => false,
  Code: () => false
})

/**
 * The answer a job is given: what the change is, whether the job's own work runs, and the sentence it prints. A job
 * skips only on `run` false, which only a change that was read and understood can give.
 *
 * @category schemas
 */
export class ChangeProfile extends S.Opaque<ChangeProfile, { readonly brand: unique symbol }>()(
  S.Struct({
    job: ProfileJob.pipe(S.annotateKey({ description: "The job that asked" })),
    change: ChangeKind.pipe(S.annotateKey({ description: "What the change is" })),
    run: S.Boolean.pipe(S.annotateKey({ description: "Whether the job's own work runs" })),
    sentence: S.String.pipe(S.annotateKey({ description: "What the job prints before it runs or skips" }))
  }).pipe($I.annoteSchema("ChangeProfile", { description: "A change's kind and what one job does about it" }))
) {}

/** The encoded value of `ChangeProfile`, written out. */
export declare namespace ChangeProfile {
  export interface Encoded {
    readonly job: ProfileJob.Encoded
    readonly change: ChangeKind.Encoded
    readonly run: boolean
    readonly sentence: string
  }
}
