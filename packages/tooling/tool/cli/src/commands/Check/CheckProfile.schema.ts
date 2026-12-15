/**
 * Defines the shared rules that classify changes for `check changed`, `check affects` and `check profile`.
 * The rules identify documents and always-run paths and describe which changes reach each job.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { globFits } from "../Laws/ModelInputs.check.ts"

/**
 * What every install reads, or what decides a skip
 *
 * **Details**
 *
 * Why a path is on the always-run list: `Install` is what every workspace is built or installed from, so turbo's
 * own selection of packages cannot be trusted after it changes; `Rules` is what decides a skip, so a pull request
 * that changes it is never judged by its own change.
 *
 * @category models
 */
export const AlwaysRunKind = LiteralKit(["Install", "Rules"]).pipe(
  $I.annotate("AlwaysRunKind", { description: "What every install reads, or what decides a skip" })
)

export type AlwaysRunKind = typeof AlwaysRunKind.Type

export declare namespace AlwaysRunKind {
  /**
   * The encoded value of `AlwaysRunKind`, written out.
   *
   * @category models
   */
  export type Encoded = "Install" | "Rules"
}

const kind = AlwaysRunKind.pipe(S.annotateKey({ description: "Why a change to it runs everything" }))

/**
 * A path whose change runs every job
 *
 * **Details**
 *
 * One entry of the always-run list: a file at an exact path, everything under a folder, or a file of one name in
 * any folder.
 *
 * @category models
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
}).pipe(
  $I.annotate("AlwaysRunPath", { description: "A path whose change runs every job" }),
  withStatics((schema) => ({
    /** The path an entry names, as a person reads it. */
    alwaysRunLabel: schema.match({
      File: (entry) => entry.path,
      Folder: (entry) => entry.path,
      Named: (entry) => `a ${entry.name}`
    })
  }))
)

export type AlwaysRunPath = typeof AlwaysRunPath.Type

export declare namespace AlwaysRunPath {
  /**
   * Narrows `AlwaysRunPath` to records whose `_tag` is `"File"`.
   *
   * @category models
   */
  export type File = Extract<AlwaysRunPath, { readonly _tag: "File" }>
  /**
   * The wire representation of the `File` case of `AlwaysRunPath` is available as `Encoded`.
   *
   * @category models
   */
  export namespace File {
    /**
     * The `File` case of `AlwaysRunPath` in its serialized form, with `path`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "File"
      readonly path: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  /**
   * Narrows `AlwaysRunPath` to records whose `_tag` is `"Folder"`.
   *
   * @category models
   */
  export type Folder = Extract<AlwaysRunPath, { readonly _tag: "Folder" }>
  /**
   * The wire representation of the `Folder` case of `AlwaysRunPath` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Folder {
    /**
     * The `Folder` case of `AlwaysRunPath` in its serialized form, with `path`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Folder"
      readonly path: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  /**
   * Narrows `AlwaysRunPath` to records whose `_tag` is `"Named"`.
   *
   * @category models
   */
  export type Named = Extract<AlwaysRunPath, { readonly _tag: "Named" }>
  /**
   * The wire representation of the `Named` case of `AlwaysRunPath` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The `Named` case of `AlwaysRunPath` in its serialized form, with `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly name: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  /**
   * The encoded form accepted by the `AlwaysRunPath` schema.
   *
   * @category models
   */
  export type Encoded = File.Encoded | Folder.Encoded | Named.Encoded
}

const file: {
  (why: AlwaysRunKind): (path: string) => AlwaysRunPath.File
  (path: string, why: AlwaysRunKind): AlwaysRunPath.File
} = dual(2, (path: string, why: AlwaysRunKind): AlwaysRunPath.File =>
  AlwaysRunPath.cases.File.make({ path, kind: why })
)
const folder: {
  (why: AlwaysRunKind): (path: string) => AlwaysRunPath.Folder
  (path: string, why: AlwaysRunKind): AlwaysRunPath.Folder
} = dual(2, (path: string, why: AlwaysRunKind): AlwaysRunPath.Folder =>
  AlwaysRunPath.cases.Folder.make({ path, kind: why })
)

/** The CLI's source folder, where the rule files are. */
const cliSource = "packages/tooling/tool/cli/src/"

/**
 * The rule files: the modules of the CLI that decide which jobs a change runs (the profile, the plan and its
 * partition table, and what they read the change, the workspaces and the turbo inputs with), and the two commands that
 * answer a workflow with them. A test of imports holds the list true: every module a rule file imports inside the CLI
 * is a rule file or is named there as one that decides nothing.
 *
 * @category constants
 */
export const ruleFiles: ReadonlyArray<string> = A.map(
  [
    "commands/Check/Check.command.ts",
    "commands/Check/CheckProfile.schema.ts",
    "commands/Check/CheckProfile.command.ts",
    "commands/Check/CheckChange.task.ts",
    "commands/Check/CiPartition.schema.ts",
    "commands/Check/CiPartitions.data.ts",
    "commands/Check/CiPlan.rules.ts",
    "commands/Check/LockReach.rules.ts",
    "commands/Ci/CiPlan.command.ts",
    "commands/Ci/CiPlan.task.ts",
    "commands/Ci/Census.schema.ts",
    "commands/Ci/Ci.schema.ts",
    "commands/Ci/Runner.service.ts",
    "commands/Laws/ModelInputs.check.ts",
    "Turbo.schema.ts",
    "Repo.service.ts",
    "Repo.schema.ts",
    "Text.schema.ts",
    "Sync.rules.ts",
    "internal/toolThreads.ts"
  ],
  (path) => `${cliSource}${path}`
)

/**
 * The always-run list, the only one. `Install`: the root manifest, the shared compiler and turbo
 * settings, turbo's global inputs (the tool pins, bun's settings, the patches bun applies to installed packages) and
 * the Alchemy packages kept as files. `Rules`: the workflows that ask for a profile, and the rule files. A
 * workspace's own manifest is on no list: it is a change to that workspace, read on the union of the base's graph and
 * the change's (`unionPackages`), so a branch that drops an edge or a script is still judged by what `main` had.
 *
 * @category constants
 */
export const alwaysRun: ReadonlyArray<AlwaysRunPath> = [
  file("package.json", "Install"),
  file("tsconfig.base.json", "Install"),
  file("turbo.json", "Install"),
  file(".bun-version", "Install"),
  file(".tool-versions", "Install"),
  file("bunfig.toml", "Install"),
  folder("vendor/", "Install"),
  folder("packages/patches/", "Install"),
  folder(".github/workflows/", "Rules"),
  ...A.map(ruleFiles, file("Rules"))
]

/**
 * The lockfile. It is on no list: a change to it reaches the workspaces whose resolved packages changed, read from the
 * lock on both sides (`LockReach`), and every job when that cannot be told.
 *
 * @category constants
 */
export const lockfile = "bun.lock"

/** The last part of a path. */
const baseName = (path: string): string => O.getOrElse(A.last(Str.split("/")(path)), () => path)

const holds: (path: string) => (entry: AlwaysRunPath) => boolean = (path) =>
  AlwaysRunPath.match({
    File: (entry) => entry.path === path,
    Folder: (entry) => Str.startsWith(entry.path)(path),
    Named: (entry) => baseName(path) === entry.name
  })

/**
 * Why a change to an entry's path runs everything, as a person reads it: every install reads it, or it decides a skip.
 *
 * @category formatting
 */
export const alwaysRunWhy = (entry: AlwaysRunPath): string =>
  AlwaysRunKind.match(entry.kind, {
    Install: () => `every install reads ${AlwaysRunPath.alwaysRunLabel(entry)}`,
    Rules: () => `a skip is decided by ${AlwaysRunPath.alwaysRunLabel(entry)}`
  })

/**
 * The first entry of the always-run list that holds a path.
 *
 * @category getters
 */
export const alwaysRunMatch = (path: string): O.Option<AlwaysRunPath> => A.findFirst(alwaysRun, holds(path))

/**
 * True when some changed file is what every install reads, the lockfile among them: turbo's own selection of packages
 * is then not enough.
 *
 * @category predicates
 */
export const installChanged = (changedFiles: ReadonlyArray<string>): boolean =>
  A.some(
    changedFiles,
    (path) =>
      path === lockfile || A.some(alwaysRun, (entry) => AlwaysRunKind.is.Install(entry.kind) && holds(path)(entry))
  )

/**
 * Which paths are documents and not code
 *
 * **Details**
 *
 * What a document is. A path is one when its extension is listed and it is under a listed folder or directly at the
 * root. Everything else is code, a path nothing here knows included; and so is a document a package task names as an
 * input, which the profile reads from every `turbo.json` when it is asked (`CheckProfile.rules.ts`).
 *
 * @category models
 */
export class DocumentsTable extends S.Opaque<DocumentsTable, { readonly brand: unique symbol }>()(
  S.Struct({
    folders: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Folders that hold documents, from the root, each ending with a slash" })
    ),
    extensions: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "File endings that are documents, each with its dot" })
    )
  }).pipe($I.annotate("DocumentsTable", { description: "Which paths are documents and not code" }))
) {}

export declare namespace DocumentsTable {
  /**
   * The encoded value of `DocumentsTable`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly folders: ReadonlyArray<string>
    readonly extensions: ReadonlyArray<string>
  }
}

/**
 * The documents table, the only one. Markdown alone: the folders also hold data the ontology's tasks read (`.yaml`,
 * `.ttl`, `.rq`, `.json`), which is code, and `.agents/` holds the skills' scripts and settings. The root's
 * `decisions/` and the agents' guidance under `.agents/` are read by laws and by agents, and by no package task but
 * the two idiom indexes the CLI's tests name as inputs, which a task read makes code before this table is asked.
 *
 * @category constants
 */
export const documents: DocumentsTable = DocumentsTable.make({
  folders: ["docs/", "goals/", "explorations/", "decisions/", ".agents/"],
  extensions: [".md"]
})

/**
 * Whether a path is a document by a table. Markdown inside `packages/` or `apps/` is in no listed folder: code.
 *
 * @category predicates
 */
export const isDocumentIn =
  (table: DocumentsTable) =>
  (path: string): boolean =>
    A.some(table.extensions, (extension) => Str.endsWith(extension)(path)) &&
    (!Str.includes("/")(path) || A.some(table.folders, (each) => Str.startsWith(each)(path)))

/**
 * Whether a path is a document by the documents table.
 *
 * @category predicates
 */
export const isDocument: (path: string) => boolean = isDocumentIn(documents)

/**
 * A job that runs or skips by the change's profile
 *
 * **Details**
 *
 * The jobs that ask for a profile: CI's, the preview deploy and the fallow audit.
 *
 * @category models
 */
// literal-case: typed on the command line (`beep check profile <job>`, by the CI workflows)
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
]).pipe(
  $I.annotate("ProfileJob", { description: "A job that runs or skips by the change's profile" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type ProfileJob = typeof ProfileJob.Type

export declare namespace ProfileJob {
  /**
   * The encoded form accepted by the `ProfileJob` schema.
   *
   * @category models
   */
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
 * What a change is, for the checks
 *
 * **Details**
 *
 * The kind of a change. `Unreadable`, `Rules` and `Unknown` each run every job: the change could not be read, it
 * touches the always-run list or changes the lockfile in a way not told by workspace, or it holds a path that is
 * neither a document nor in any workspace. `Documents` runs
 * the root laws and no package task. `Code` runs the jobs its files reach.
 *
 * @category models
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
}).pipe(
  $I.annotate("ChangeKind", { description: "What a change is, for the checks" }),
  withStatics((schema) => ({
    /** True for the kinds that run every job whatever it is. */
    runsEverything: schema.match({
      Unreadable: () => true,
      Rules: () => true,
      Unknown: () => true,
      Documents: () => false,
      Code: () => false
    })
  }))
)

export type ChangeKind = typeof ChangeKind.Type

export declare namespace ChangeKind {
  /**
   * Narrows `ChangeKind` to records whose `_tag` is `"Unreadable"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unreadable = Extract<ChangeKind, { readonly _tag: "Unreadable" }>
  /**
   * The wire representation of the `Unreadable` case of `ChangeKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unreadable {
    /**
     * The `Unreadable` case of `ChangeKind` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unreadable"
      readonly why: string
    }
  }
  /**
   * Narrows `ChangeKind` to records whose `_tag` is `"Rules"`.
   *
   * @category models
   */
  export type Rules = Extract<ChangeKind, { readonly _tag: "Rules" }>
  /**
   * The wire representation of the `Rules` case of `ChangeKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rules {
    /**
     * The `Rules` case of `ChangeKind` in its serialized form, with `file`, `entry`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Rules"
      readonly file: string
      readonly entry: string
      readonly kind: AlwaysRunKind.Encoded
    }
  }
  /**
   * Narrows `ChangeKind` to records whose `_tag` is `"Unknown"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Unknown = Extract<ChangeKind, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `ChangeKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `ChangeKind` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly file: string
    }
  }
  /**
   * Narrows `ChangeKind` to records whose `_tag` is `"Documents"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Documents = Extract<ChangeKind, { readonly _tag: "Documents" }>
  /**
   * The wire representation of the `Documents` case of `ChangeKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Documents {
    /**
     * The `Documents` case of `ChangeKind` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Documents"
      readonly files: number
    }
  }
  /**
   * Narrows `ChangeKind` to records whose `_tag` is `"Code"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Code = Extract<ChangeKind, { readonly _tag: "Code" }>
  /**
   * The wire representation of the `Code` case of `ChangeKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Code {
    /**
     * The `Code` case of `ChangeKind` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Code"
      readonly files: number
    }
  }
  /**
   * The encoded form accepted by the `ChangeKind` schema.
   *
   * @category models
   */
  export type Encoded = Unreadable.Encoded | Rules.Encoded | Unknown.Encoded | Documents.Encoded | Code.Encoded
}

/**
 * A change's kind and what one job does about it
 *
 * **Details**
 *
 * The answer a job is given: what the change is, whether the job's own work runs, and the sentence it prints. A job
 * skips only on `run` false, which only a change that was read and understood can give.
 *
 * @category models
 */
export class ChangeProfile extends S.Opaque<ChangeProfile, { readonly brand: unique symbol }>()(
  S.Struct({
    job: ProfileJob.pipe(S.annotateKey({ description: "The job that asked" })),
    change: ChangeKind.pipe(S.annotateKey({ description: "What the change is" })),
    run: S.Boolean.pipe(S.annotateKey({ description: "Whether the job's own work runs" })),
    sentence: S.String.pipe(S.annotateKey({ description: "What the job prints before it runs or skips" }))
  }).pipe($I.annotate("ChangeProfile", { description: "A change's kind and what one job does about it" }))
) {
  static readonly decodeOption = S.decodeOption(ChangeProfile)
  static readonly decodeUnknownOption = S.decodeUnknownOption(ChangeProfile)
  static readonly encodeEffect = S.encodeEffect(ChangeProfile)
}

export declare namespace ChangeProfile {
  /**
   * The encoded value of `ChangeProfile`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly job: ProfileJob.Encoded
    readonly change: ChangeKind.Encoded
    readonly run: boolean
    readonly sentence: string
  }
}

/**
 * A workspace's folder, scripts and dependency edges
 *
 * **Details**
 *
 * One workspace as the profile reads it.
 *
 * @category models
 */
export class ProfilePackage extends S.Opaque<ProfilePackage, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The workspace's package name" })),
    dir: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Its folder, from the repository's root, no slash at the end" })
    ),
    dependencies: S.Array(S.String).pipe(
      S.annotateKey({ description: "Runtime, development and peer dependency names" })
    ),
    scripts: S.Array(S.String).pipe(S.annotateKey({ description: "The names of its scripts" }))
  }).pipe($I.annotate("ProfilePackage", { description: "A workspace's folder, scripts and dependency edges" }))
) {
  static readonly is = S.is(ProfilePackage)
}

export declare namespace ProfilePackage {
  /**
   * The encoded value of `ProfilePackage`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly dir: string
    readonly dependencies: ReadonlyArray<string>
    readonly scripts: ReadonlyArray<string>
  }
}

/**
 * An input a task reads from outside its workspace
 *
 * **Details**
 *
 * A file outside a workspace's own folder that one of its tasks names as an input (`$TURBO_ROOT$/…` in a
 * `turbo.json`): a change to it is a change to that workspace. `Every` is an input the root's `turbo.json` gives a
 * task of every workspace.
 *
 * @category models
 */
export const TaskRead = S.TaggedUnion({
  One: {
    reader: S.NonEmptyString.pipe(S.annotateKey({ description: "The workspace whose task reads it" })),
    glob: S.NonEmptyString.pipe(S.annotateKey({ description: "The files, as a glob from the repository's root" }))
  },
  Every: {
    glob: S.NonEmptyString.pipe(S.annotateKey({ description: "The files, as a glob from the repository's root" }))
  }
}).pipe($I.annotate("TaskRead", { description: "An input a task reads from outside its workspace" }))

export type TaskRead = typeof TaskRead.Type

export declare namespace TaskRead {
  /**
   * Narrows `TaskRead` to records whose `_tag` is `"One"`.
   *
   * @category models
   */
  export type One = Extract<TaskRead, { readonly _tag: "One" }>
  /**
   * The wire representation of the `One` case of `TaskRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace One {
    /**
     * The `One` case of `TaskRead` in its serialized form, with `reader`, `glob`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "One"
      readonly reader: string
      readonly glob: string
    }
  }
  /**
   * Narrows `TaskRead` to records whose `_tag` is `"Every"`. Read the decoded payload from `glob`.
   *
   * @category models
   */
  export type Every = Extract<TaskRead, { readonly _tag: "Every" }>
  /**
   * The wire representation of the `Every` case of `TaskRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Every {
    /**
     * The `Every` case of `TaskRead` in its serialized form, with `glob`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Every"
      readonly glob: string
    }
  }
  /**
   * The encoded form accepted by the `TaskRead` schema.
   *
   * @category models
   */
  export type Encoded = One.Encoded | Every.Encoded
}

/**
 * What a change to the lockfile reaches
 *
 * **Details**
 *
 * `bun.lock` read on both sides of a change. `Workspaces` names the workspaces whose resolved packages changed (each
 * one's own entry, or a package its dependencies reach, peers and optional ones included); the workspace graph then
 * widens them to their dependants. `Everything` says why it cannot be told by workspace: a side does not read, a
 * section the root manifest writes changed, or the change reaches the root's own tools. `NotRead` is a profile asked
 * without the lock read, and runs every job when the lockfile changed.
 *
 * @category models
 */
export const LockReach = S.TaggedUnion({
  NotRead: {},
  Workspaces: {
    names: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The workspaces whose resolved packages changed, by package name" })
    )
  },
  Everything: {
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the change cannot be told by workspace, in words" }))
  }
}).pipe($I.annotate("LockReach", { description: "What a change to the lockfile reaches" }))

export type LockReach = typeof LockReach.Type

export declare namespace LockReach {
  /**
   * Narrows `LockReach` to records whose `_tag` is `"NotRead"`.
   *
   * @category models
   */
  export type NotRead = Extract<LockReach, { readonly _tag: "NotRead" }>
  /**
   * The wire representation of the `NotRead` case of `LockReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotRead {
    /**
     * The `NotRead` case of `LockReach` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotRead"
    }
  }
  /**
   * Narrows `LockReach` to records whose `_tag` is `"Workspaces"`. Read the decoded payload from `names`.
   *
   * @category models
   */
  export type Workspaces = Extract<LockReach, { readonly _tag: "Workspaces" }>
  /**
   * The wire representation of the `Workspaces` case of `LockReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Workspaces {
    /**
     * The `Workspaces` case of `LockReach` in its serialized form, with `names`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Workspaces"
      readonly names: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `LockReach` to records whose `_tag` is `"Everything"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Everything = Extract<LockReach, { readonly _tag: "Everything" }>
  /**
   * The wire representation of the `Everything` case of `LockReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Everything {
    /**
     * The `Everything` case of `LockReach` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Everything"
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `LockReach` schema.
   *
   * @category models
   */
  export type Encoded = NotRead.Encoded | Workspaces.Encoded | Everything.Encoded
}

/** The lock's reach a profile is given when nobody read it: every job runs when the lockfile changed. */
const lockField = LockReach.pipe(
  S.annotateKey({ description: "What a change to bun.lock reaches; not read unless the lockfile changed" }),
  S.withConstructorDefault(Effect.succeed(LockReach.cases.NotRead.make({})))
)

/**
 * Which workspaces a job exercises
 *
 * **Details**
 *
 * What a job's own work is made of. `RootLaws` is `rest`'s: every code change runs it, and a change of documents
 * only runs its root laws. `EveryCodeChange` runs on every code change and skips documents. `Reaches` names its
 * subjects: the workspaces it names and every workspace that has one of the scripts it runs, and it runs when a
 * change reaches one.
 *
 * A job's rule.
 *
 * @category models
 */
export const JobRule = S.TaggedUnion({
  RootLaws: {},
  EveryCodeChange: {},
  Reaches: {
    subjects: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The workspaces the job names" })),
    scripts: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The turbo tasks the job runs in every workspace that has them" })
    )
  }
}).pipe($I.annotate("JobRule", { description: "Which workspaces a job exercises" }))

export type JobRule = typeof JobRule.Type

export declare namespace JobRule {
  /**
   * Narrows `JobRule` to records whose `_tag` is `"RootLaws"`.
   *
   * @category models
   */
  export type RootLaws = Extract<JobRule, { readonly _tag: "RootLaws" }>
  /**
   * The wire representation of the `RootLaws` case of `JobRule` is available as `Encoded`.
   *
   * @category models
   */
  export namespace RootLaws {
    /**
     * The `RootLaws` case of `JobRule` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RootLaws"
    }
  }
  /**
   * Narrows `JobRule` to records whose `_tag` is `"EveryCodeChange"`.
   *
   * @category models
   */
  export type EveryCodeChange = Extract<JobRule, { readonly _tag: "EveryCodeChange" }>
  /**
   * The wire representation of the `EveryCodeChange` case of `JobRule` is available as `Encoded`.
   *
   * @category models
   */
  export namespace EveryCodeChange {
    /**
     * The `EveryCodeChange` case of `JobRule` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "EveryCodeChange"
    }
  }
  /**
   * Narrows `JobRule` to records whose `_tag` is `"Reaches"`.
   *
   * @category models
   */
  export type Reaches = Extract<JobRule, { readonly _tag: "Reaches" }>
  /**
   * The wire representation of the `Reaches` case of `JobRule` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Reaches {
    /**
     * The `Reaches` case of `JobRule` in its serialized form, with `subjects`, `scripts`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reaches"
      readonly subjects: ReadonlyArray<string>
      readonly scripts: ReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `JobRule` schema.
   *
   * @category models
   */
  export type Encoded = RootLaws.Encoded | EveryCodeChange.Encoded | Reaches.Encoded
}

const named = (...subjects: ReadonlyArray<string>) => JobRule.cases.Reaches.make({ subjects, scripts: [] })
const running = (...scripts: ReadonlyArray<string>) => JobRule.cases.Reaches.make({ subjects: [], scripts })

/**
 * Each job's rule, the only table of them. `rest` and the fallow audit read every package. The others are what
 * their job in the workflow runs: one package's tasks, the workspaces that have a script, or the packages a journey
 * or a deploy goes through. A job added to a workflow is added here, or the type-check fails on the missing key.
 *
 * @category constants
 */
export const jobs: Readonly<Record<ProfileJob, JobRule>> = {
  rest: JobRule.cases.RootLaws.make({}),
  fallow: JobRule.cases.EveryCodeChange.make({}),
  web: named("@inventory/catalog-web"),
  slow: running("test:slow", "test:live"),
  prove: running("prove"),
  verify: running("verify"),
  fold: running("fold", "mutants:sample"),
  reason: running("reason"),
  "two-reviewers": named(
    "@inventory/app",
    "@inventory/review",
    "@inventory/catalog-web",
    "@inventory/catalog-host",
    "@inventory/catalog-domain",
    "@inventory/catalog-contract",
    "@inventory/access-web",
    "@inventory/access-host",
    "@inventory/access-domain",
    "@inventory/access-contract"
  ),
  preview: named("@inventory/app", "@inventory/model-app", "@beep/infra")
}

/** A change as the profile reads it: the fields a job's input and a change read once share. */
const changeFields = {
  base: S.NonEmptyString.pipe(S.annotateKey({ description: "The commit the change is compared with" })),
  packages: S.Array(ProfilePackage).pipe(
    S.annotateKey({ description: "Every workspace of the change and of the base, as one graph" })
  ),
  taskReads: S.Array(TaskRead).pipe(
    S.annotateKey({ description: "Every input a task reads from outside its workspace" })
  ),
  changedFiles: S.Array(S.String).pipe(
    S.annotateKey({ description: "Paths changed since the base, from the repository's root" })
  ),
  lock: lockField
}

/**
 * A change and the job that asks about it
 *
 * **Details**
 *
 * Everything the profile needs, read from git, the manifests and every `turbo.json`.
 *
 * @category models
 */
export class ProfileInput extends S.Opaque<ProfileInput, { readonly brand: unique symbol }>()(
  S.Struct({
    job: ProfileJob.pipe(S.annotateKey({ description: "The job that asks" })),
    ...changeFields
  }).pipe($I.annotate("ProfileInput", { description: "A change and the job that asks about it" }))
) {}

export declare namespace ProfileInput {
  /**
   * The encoded value of `ProfileInput`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly job: ProfileJob.Encoded
    readonly base: string
    readonly packages: ReadonlyArray<ProfilePackage.Encoded>
    readonly taskReads: ReadonlyArray<TaskRead.Encoded>
    readonly changedFiles: ReadonlyArray<string>
    readonly lock: LockReach.Encoded
  }
}

/** What placing a path and walking the graph need of a workspace. */
interface Placeable {
  readonly name: string
  readonly dir: string
  readonly dependencies: ReadonlyArray<string>
}

/**
 * The workspace a path is in: the one whose folder is the longest that holds it, so a nested one is not its parent.
 *
 * @category getters
 */
export const ownerOf =
  <P extends Placeable>(packages: ReadonlyArray<P>) =>
  (path: string): O.Option<P> =>
    A.head(
      A.sort(
        A.filter(packages, (pkg) => Str.startsWith(`${pkg.dir}/`)(path)),
        Order.mapInput(Order.Number, (pkg: P) => -pkg.dir.length)
      )
    )

/**
 * Every workspace a path is in at the longest folder that holds it: one, but two on a union of graphs where a folder
 * was renamed or a name moved, and a change to the path is a change to each.
 */
const ownersOf =
  <P extends Placeable>(packages: ReadonlyArray<P>) =>
  (path: string): ReadonlyArray<P> =>
    O.match(ownerOf(packages)(path), {
      onNone: () => A.empty<P>(),
      onSome: (owner) => A.filter(packages, (pkg) => pkg.dir === owner.dir)
    })

/**
 * The workspaces of two graphs as one: the change's and the base's. A workspace of the same name and folder on both
 * sides is one, with the dependencies and scripts of both; one on a side only, or moved, is kept as each side has it.
 * A branch that removes an edge or a script, or a workspace, is placed and reached as `main` had it too.
 *
 * @category combinators
 */
export const unionPackages: {
  /**
   * Data-last: the base's workspaces first, for a pipe from the change's.
   *
   * **Example** (Keeping a workspace the branch deleted)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ProfilePackage, unionPackages } from "./CheckProfile.schema.ts"
   *
   * const gone = ProfilePackage.make({ name: "@x/gone", dir: "packages/gone", dependencies: [], scripts: [] })
   * pipe([], unionPackages([gone]))
   * // => [gone]
   * ```
   */
  (base: ReadonlyArray<ProfilePackage>): (head: ReadonlyArray<ProfilePackage>) => ReadonlyArray<ProfilePackage>
  /**
   * Data-first: the change's workspaces, then the base's.
   *
   * **Example** (Keeping an edge the branch removed)
   *
   * ```ts
   * import { ProfilePackage, unionPackages } from "./CheckProfile.schema.ts"
   *
   * const head = ProfilePackage.make({ name: "@x/a", dir: "packages/a", dependencies: [], scripts: [] })
   * const base = ProfilePackage.make({ name: "@x/a", dir: "packages/a", dependencies: ["@x/b"], scripts: [] })
   * unionPackages([head], [base])[0]?.dependencies
   * // => ["@x/b"]
   * ```
   */
  (head: ReadonlyArray<ProfilePackage>, base: ReadonlyArray<ProfilePackage>): ReadonlyArray<ProfilePackage>
} = dual(
  2,
  (head: ReadonlyArray<ProfilePackage>, base: ReadonlyArray<ProfilePackage>): ReadonlyArray<ProfilePackage> => {
    const same = (one: ProfilePackage) => (other: ProfilePackage) => one.name === other.name && one.dir === other.dir
    const merged = A.map(head, (pkg) =>
      O.match(A.findFirst(base, same(pkg)), {
        onNone: () => pkg,
        onSome: (old) =>
          ProfilePackage.make({
            name: pkg.name,
            dir: pkg.dir,
            dependencies: A.dedupe([...pkg.dependencies, ...old.dependencies]),
            scripts: A.dedupe([...pkg.scripts, ...old.scripts])
          })
      })
    )
    return [...merged, ...A.filter(base, (old) => !A.some(head, (pkg) => same(pkg)(old)))]
  }
)

/**
 * The named workspaces and every workspace they depend on, at any depth, in the order they are reached.
 *
 * @category getters
 */
export const reachedFrom =
  (packages: ReadonlyArray<Placeable>) =>
  (from: ReadonlyArray<string>): ReadonlyArray<string> => {
    const names = A.map(packages, (pkg: Placeable) => pkg.name)
    const next = A.dedupe([
      ...from,
      ...A.flatMap(
        A.filter(packages, (pkg: Placeable) => A.contains(from, pkg.name)),
        (pkg: Placeable): ReadonlyArray<string> =>
          A.filter(pkg.dependencies, (dependency) => A.contains(names, dependency))
      )
    ])
    return next.length === from.length ? from : reachedFrom(packages)(next)
  }

/** What one changed path is: a document, an unknown path, or code with the workspaces a change to it changes. */
const Placed = S.TaggedUnion({
  Document: { path: S.String },
  Unknown: { path: S.String },
  Code: { path: S.String, everyone: S.Boolean, touches: S.Array(S.String) }
})
type Placed = typeof Placed.Type

const place =
  (input: ProfileInput) =>
  (path: string): Placed => {
    if (path === lockfile && LockReach.guards.Workspaces(input.lock))
      return Placed.cases.Code.make({ path, everyone: false, touches: input.lock.names })
    const reads = A.filter(input.taskReads, (read) => globFits(read.glob)(path))
    const readers = A.map(A.filter(reads, TaskRead.guards.One), (read) => read.reader)
    const everyone = A.some(reads, TaskRead.guards.Every)
    const owned = A.map(ownersOf(input.packages)(path), (pkg) => pkg.name)
    const touches = A.dedupe([...owned, ...readers])
    if (everyone || A.isReadonlyArrayNonEmpty(touches)) return Placed.cases.Code.make({ path, everyone, touches })
    return isDocument(path) ? Placed.cases.Document.make({ path }) : Placed.cases.Unknown.make({ path })
  }

/**
 * Why a change to the lockfile runs every job, or none when it reaches workspaces the profile knows: the lock was not
 * read, it cannot be told by workspace, or it reaches a workspace no manifest here names.
 */
const lockfileRuns = (input: ProfileInput): O.Option<string> => {
  if (!A.contains(input.changedFiles, lockfile)) return O.none()
  const names = A.map(input.packages, (pkg) => pkg.name)
  return LockReach.match(input.lock, {
    NotRead: () => O.some("what it reaches was not read"),
    Everything: ({ why }) => O.some(why),
    Workspaces: ({ names: reached }) =>
      O.map(
        A.head(A.filter(reached, (name) => !A.contains(names, name))),
        (stray) => `it reaches ${stray}, which no workspace here is named`
      )
  })
}

/**
 * The first changed path on the always-run list, or else the lockfile when what it reaches cannot be told, with why
 * that runs every job.
 */
const runsEverything = (input: ProfileInput): O.Option<{ readonly rule: ChangeKind.Rules; readonly why: string }> =>
  O.orElse(
    A.findFirst(input.changedFiles, (path) =>
      O.map(alwaysRunMatch(path), (entry) => ({
        rule: ChangeKind.cases.Rules.make({ file: path, entry: AlwaysRunPath.alwaysRunLabel(entry), kind: entry.kind }),
        why: alwaysRunWhy(entry)
      }))
    ),
    () =>
      O.map(lockfileRuns(input), (why) => ({
        rule: ChangeKind.cases.Rules.make({ file: lockfile, entry: lockfile, kind: "Install" }),
        why
      }))
  )

/** "1 changed file", "2 changed files". */
const changed = (count: number): string => `${count} changed file${count === 1 ? "" : "s"}`

type PlacedProfileInput = {
  readonly input: ProfileInput
  readonly placed: ReadonlyArray<Placed>
  readonly since: string
  readonly answer: {
    (run: boolean, sentence: string): (change: ChangeKind) => ChangeProfile
    (change: ChangeKind, run: boolean, sentence: string): ChangeProfile
  }
}

/** Decides a job’s profile after every changed file has been placed. */
const placedProfile = ({ input, placed, since, answer }: PlacedProfileInput): ChangeProfile => {
  const count = placed.length
  const documentsSaid =
    count === 1 ? `the 1 changed file ${since} is a document` : `all ${changed(count)} ${since} are documents`
  if (A.every(placed, Placed.guards.Document))
    return JobRule.guards.RootLaws(jobs[input.job])
      ? answer(ChangeKind.cases.Documents.make({ files: count }), true, `runs the root laws only: ${documentsSaid}.`)
      : answer(ChangeKind.cases.Documents.make({ files: count }), false, `skips: ${documentsSaid}.`)
  return codeProfile({ input, placed, since, answer })
}

/** Decides whether code changes reach the job. */
const codeProfile = ({ input, placed, since, answer }: PlacedProfileInput): ChangeProfile => {
  const count = placed.length
  const code = ChangeKind.cases.Code.make({ files: count })
  const rule = jobs[input.job]
  if (!JobRule.guards.Reaches(rule))
    return answer(
      code,
      true,
      `runs: ${changed(count)} ${since} ${count === 1 ? "holds" : "hold"} code, and every code change runs it.`
    )
  const names = A.map(input.packages, (pkg) => pkg.name)
  const unknownSubjects = A.filter(rule.subjects, (subject) => !A.contains(names, subject))
  if (A.isReadonlyArrayNonEmpty(unknownSubjects))
    return answer(
      code,
      true,
      `runs: no workspace is named ${A.join(unknownSubjects, ", ")}, so what reaches the job cannot be told; name the subjects again.`
    )
  const subjects = A.dedupe([
    ...rule.subjects,
    ...A.map(
      A.filter(input.packages, (pkg) => A.some(rule.scripts, (script) => A.contains(pkg.scripts, script))),
      (pkg) => pkg.name
    )
  ])
  const reached = reachedFrom(input.packages)(subjects)
  const reaching = A.filter(
    A.filter(placed, Placed.guards.Code),
    (one) => one.everyone || A.some(one.touches, (name) => A.contains(reached, name))
  )
  return O.match(A.head(reaching), {
    onNone: () =>
      answer(
        code,
        false,
        `skips: none of ${changed(count)} ${since} is in the ${reached.length} workspaces it reaches, nor read by a task of one.`
      ),
    onSome: (first) =>
      answer(
        code,
        true,
        `runs: ${reaching.length} of ${changed(count)} ${since} reach it, first ${first.path} (${
          first.everyone ? "a task of every workspace reads it" : A.join(first.touches, ", ")
        }).`
      )
  })
}

/**
 * The profile of a change for one job. The always-run list first, then an unknown path, each of which runs every
 * job; then documents only, which runs `rest` alone, for the root laws; then code, which runs a job when a changed
 * file is in a workspace the job's subjects reach, or is read by a task of one. No changed file at all cannot be
 * told from a diff that was not read, and runs everything.
 *
 * @category converting
 */
export const changeProfile = (input: ProfileInput): ChangeProfile => {
  const since = `since ${Str.slice(0, 8)(input.base)}`
  const answer: {
    (run: boolean, sentence: string): (change: ChangeKind) => ChangeProfile
    (change: ChangeKind, run: boolean, sentence: string): ChangeProfile
  } = dual(3, (change: ChangeKind, run: boolean, sentence: string) =>
    ChangeProfile.make({ job: input.job, change, run, sentence })
  )
  if (!A.isReadonlyArrayNonEmpty(input.changedFiles))
    return answer(
      ChangeKind.cases.Unreadable.make({ why: `no file changed ${since}` }),
      true,
      `runs: no file changed ${since}, which cannot be told from a change that was not read.`
    )
  const listed = runsEverything(input)
  if (O.isSome(listed)) {
    const { rule, why } = listed.value
    return answer(rule, true, `runs: ${rule.file} changed ${since}, and ${why}.`)
  }
  const placed = A.map(input.changedFiles, place(input))
  const unknown = A.findFirst(placed, Placed.guards.Unknown)
  if (O.isSome(unknown))
    return answer(
      ChangeKind.cases.Unknown.make({ file: unknown.value.path }),
      true,
      `runs: ${unknown.value.path} changed ${since}; it is no document, in no workspace and no task's named input, so what it reaches cannot be told.`
    )
  return placedProfile({ input, placed, since, answer })
}

/**
 * The profile when the change could not be read: every job runs, and says why.
 *
 * @category constructors
 */
export const unreadableProfile = (options: { readonly job: ProfileJob; readonly why: string }): ChangeProfile =>
  ChangeProfile.make({
    job: options.job,
    change: ChangeKind.cases.Unreadable.make({ why: options.why }),
    run: true,
    sentence: `runs: ${options.why}, so the change could not be read.`
  })

/**
 * True when the change is documents only: `rest` then runs the root laws and no package task.
 *
 * @category predicates
 */
export const documentsOnly = (profile: ChangeProfile): boolean => ChangeKind.guards.Documents(profile.change)

/**
 * True when the profile skips its job's work: the job does not run, or it is `rest` on documents only, which then runs
 * the root laws and no package task.
 *
 * @category predicates
 */
export const skipsWork = (profile: ChangeProfile): boolean =>
  !profile.run || (ProfileJob.is.rest(profile.job) && documentsOnly(profile))

/**
 * A change as git and the manifests gave it, or why it could not be read
 *
 * **Details**
 *
 * What every job's profile is read from, once for a whole run: `Read` holds the base, the workspaces, the inputs
 * tasks read from outside their own and the changed paths; `Unread` says which part could not be read, and runs
 * every job.
 *
 * @category models
 */
export const ChangeRead = S.TaggedUnion({
  Read: changeFields,
  Unread: {
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "What could not be read, in words" }))
  }
}).pipe(
  $I.annotate("ChangeRead", { description: "A change as git and the manifests gave it, or why it could not be read" })
)

export type ChangeRead = typeof ChangeRead.Type

export declare namespace ChangeRead {
  /**
   * Narrows `ChangeRead` to records whose `_tag` is `"Read"`.
   *
   * @category models
   */
  export type Read = Extract<ChangeRead, { readonly _tag: "Read" }>
  /**
   * The wire representation of the `Read` case of `ChangeRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The `Read` case of `ChangeRead` in its serialized form, with `base`, `packages`, `taskReads`, `changedFiles`,
     * `lock`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly base: string
      readonly packages: ReadonlyArray<ProfilePackage.Encoded>
      readonly taskReads: ReadonlyArray<TaskRead.Encoded>
      readonly changedFiles: ReadonlyArray<string>
      readonly lock: LockReach.Encoded
    }
  }
  /**
   * Narrows `ChangeRead` to records whose `_tag` is `"Unread"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unread = Extract<ChangeRead, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `ChangeRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `ChangeRead` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `ChangeRead` schema.
   *
   * @category models
   */
  export type Encoded = Read.Encoded | Unread.Encoded
}

/**
 * The profile of a change that was read, or of one that was not, for one job: the same answer `check profile` gives
 * the job, from a change read once.
 *
 * @category converting
 */
export const profileOfRead =
  (job: ProfileJob) =>
  (read: ChangeRead): ChangeProfile =>
    ChangeRead.match({
      Read: ({ base, packages, taskReads, changedFiles, lock }) =>
        changeProfile(ProfileInput.make({ job, base, packages, taskReads, changedFiles, lock })),
      Unread: ({ why }) => unreadableProfile({ job, why })
    })(read)
