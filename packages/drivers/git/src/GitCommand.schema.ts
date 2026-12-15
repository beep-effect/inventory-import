/**
 * Pure `git` argv constructors: each builds a spawnable command plus the redacted argv a diagnostic may keep, and
 * runs nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { getSomesStruct } from "@beep/utils/Option"

import type { NoteWrite, NotesCommit } from "./GitModels.schema.ts"
import { $I } from "./internal/identity.ts"

const StandardCommandSchema = S.declare(
  (u: unknown): u is ChildProcess.StandardCommand => ChildProcess.isCommand(u) && ChildProcess.isStandardCommand(u)
).pipe($I.annotate("StandardCommand", { description: "A single spawnable (non-piped) child-process command." }))

/**
 * A pure `git` invocation: the spawnable command plus the diagnostic argv it may keep.
 *
 * **Details**
 *
 * `command.args` holds the raw argv git receives; `redactedArgs` is the same argv with every sensitive positional
 * masked: a config value becomes `<redacted>`, and a URL's userinfo (an `https://user:token@host/...` credential)
 * becomes `<redacted>@`. The constructor is the one place that knows which positionals are sensitive, so the mask
 * lives here; an error keeps only `redactedArgs`. Without a sensitive positional the two argvs are equal.
 *
 * **Example** (Read the redacted argv)
 *
 * ```ts
 * import { GitCommand } from "@beep/git/GitCommand"
 *
 * GitCommand.remoteAdd("origin", "https://user:token@example.com/r.git").redactedArgs
 * // => ["remote", "add", "origin", "https://<redacted>@example.com/r.git"]
 * ```
 *
 * @category models
 */
export class GitInvocation extends S.Opaque<GitInvocation, { readonly brand: unique symbol }>()(
  S.Struct({
    command: StandardCommandSchema.pipe(
      S.annotateKey({ description: "The spawnable command without a working directory, carrying the raw argv." })
    ),
    redactedArgs: S.Array(S.String).pipe(
      S.annotateKey({ description: "The argv with sensitive positionals masked: the only argv a diagnostic keeps." })
    )
  }).pipe(
    $I.annotate("GitInvocation", {
      description: "A pure `git` invocation: the spawnable command plus the diagnostic argv it may keep."
    })
  )
) {}

export declare namespace GitInvocation {
  /**
   * {@link GitInvocation} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly command: ChildProcess.StandardCommand
    readonly redactedArgs: ReadonlyArray<string>
  }
}

/**
 * Which git question answers the current branch name.
 *
 * **Details**
 *
 * `abbrev-ref` asks `git rev-parse --abbrev-ref HEAD`, which answers `HEAD` on a detached head; `show-current` asks
 * `git branch --show-current`, which answers nothing there.
 *
 * **Example** (Recognize a mode)
 *
 * ```ts
 * import { CurrentBranchMode } from "@beep/git/GitCommand"
 *
 * CurrentBranchMode.is("show-current")
 * // => true
 * ```
 *
 * @category models
 */
// literal-case: the git flags the two modes run, `--abbrev-ref` and `--show-current`
export const CurrentBranchMode = LiteralKit(["abbrev-ref", "show-current"]).pipe(
  $I.annotate("CurrentBranchMode", { description: "Which git question answers the current branch name." })
)

export type CurrentBranchMode = typeof CurrentBranchMode.Type

export declare namespace CurrentBranchMode {
  /**
   * {@link CurrentBranchMode} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "abbrev-ref" | "show-current"
}

/**
 * Which Git configuration file a read is scoped to.
 *
 * **Example** (Recognize a scope)
 *
 * ```ts
 * import { GitConfigScope } from "@beep/git/GitCommand"
 *
 * GitConfigScope.is("global")
 * // => true
 * ```
 *
 * @category models
 */
// literal-case: git's `--local`, `--global`, `--system` and `--worktree` flags, spelled as git spells them
export const GitConfigScope = LiteralKit(["local", "global", "system", "worktree"]).pipe(
  $I.annotate("GitConfigScope", { description: "Which Git configuration file a read is scoped to." })
)

export type GitConfigScope = typeof GitConfigScope.Type

export declare namespace GitConfigScope {
  /**
   * {@link GitConfigScope} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "local" | "global" | "system" | "worktree"
}

/**
 * How `git status` reports untracked paths.
 *
 * **Example** (Recognize a setting)
 *
 * ```ts
 * import { StatusUntrackedFiles } from "@beep/git/GitCommand"
 *
 * StatusUntrackedFiles.is("normal")
 * // => true
 * ```
 *
 * @category models
 */
// literal-case: the values of git's `--untracked-files=` option
export const StatusUntrackedFiles = LiteralKit(["all", "normal", "no"]).pipe(
  $I.annotate("StatusUntrackedFiles", { description: "How `git status` reports untracked paths." })
)

export type StatusUntrackedFiles = typeof StatusUntrackedFiles.Type

export declare namespace StatusUntrackedFiles {
  /**
   * {@link StatusUntrackedFiles} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "all" | "normal" | "no"
}

/**
 * Which submodule changes `git status` or a `git diff` path list ignores.
 *
 * **Example** (Recognize a setting)
 *
 * ```ts
 * import { StatusIgnoreSubmodules } from "@beep/git/GitCommand"
 *
 * StatusIgnoreSubmodules.is("dirty")
 * // => true
 * ```
 *
 * @category models
 */
// literal-case: the values of git's `--ignore-submodules=` option
export const StatusIgnoreSubmodules = LiteralKit(["none", "untracked", "dirty", "all"]).pipe(
  $I.annotate("StatusIgnoreSubmodules", {
    description: "Which submodule changes `git status` or a `git diff` path list ignores."
  })
)

export type StatusIgnoreSubmodules = typeof StatusIgnoreSubmodules.Type

export declare namespace StatusIgnoreSubmodules {
  /**
   * {@link StatusIgnoreSubmodules} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "none" | "untracked" | "dirty" | "all"
}

/**
 * How far `git reset` moves the index and the working tree.
 *
 * **Example** (Recognize a mode)
 *
 * ```ts
 * import { GitResetMode } from "@beep/git/GitCommand"
 *
 * GitResetMode.is("hard")
 * // => true
 * ```
 *
 * @category models
 */
// literal-case: git's `--soft`, `--mixed` and `--hard` flags, spelled as git spells them
export const GitResetMode = LiteralKit(["soft", "mixed", "hard"]).pipe(
  $I.annotate("GitResetMode", { description: "How far `git reset` moves the index and the working tree." })
)

export type GitResetMode = typeof GitResetMode.Type

export declare namespace GitResetMode {
  /**
   * {@link GitResetMode} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "soft" | "mixed" | "hard"
}

/**
 * The path filters a `git diff` path list shares.
 *
 * @category models
 */
export interface GitDiffListOptions {
  readonly diffFilter?: string | undefined
  readonly noRenames?: boolean | undefined
  readonly pathspec?: ReadonlyArray<string> | undefined
}

/**
 * What `GitCommand.changedFiles` compares `base` with, and how.
 *
 * @category models
 */
export interface GitChangedFilesOptions extends GitDiffListOptions {
  readonly head: string
  readonly relative?: boolean | undefined
  readonly twoDot?: boolean | undefined
  readonly ignoreSubmodules?: StatusIgnoreSubmodules | undefined
}

/**
 * How `GitCommand.stagedChanges` and `GitCommand.unstagedChanges` list paths.
 *
 * @category models
 */
export interface GitWorkingDiffOptions extends GitDiffListOptions {
  readonly relative?: boolean | undefined
  readonly head?: string | undefined
}

/**
 * How `GitCommand.untrackedFiles` lists paths.
 *
 * @category models
 */
export interface GitUntrackedFilesOptions {
  readonly relative?: boolean | undefined
  readonly pathspec?: ReadonlyArray<string> | undefined
}

/**
 * How `GitCommand.lsTree` lists a tree.
 *
 * @category models
 */
export interface GitLsTreeOptions {
  readonly pathspec?: ReadonlyArray<string> | undefined
  readonly fullTree?: boolean | undefined
}

/**
 * How `GitCommand.revParse` resolves a ref: peeled to a commit, and quiet on a miss.
 *
 * @category models
 */
export interface GitRevParseOptions {
  readonly peel?: "commit" | undefined
  readonly quiet?: boolean | undefined
}

/**
 * How `GitCommand.checkout` checks a ref out.
 *
 * @category models
 */
export interface GitCheckoutOptions {
  readonly detach?: boolean | undefined
}

/**
 * What `GitCommand.fetch` fetches from a remote, and how.
 *
 * @category models
 */
export interface GitFetchOptions {
  readonly ref?: string | undefined
  readonly depth?: number | undefined
  readonly tag?: boolean | undefined
  readonly unshallow?: boolean | undefined
  readonly prune?: boolean | undefined
  readonly noTags?: boolean | undefined
  readonly noWriteFetchHead?: boolean | undefined
}

/**
 * How `GitCommand.submoduleUpdate` updates submodules.
 *
 * @category models
 */
export interface GitSubmoduleUpdateOptions {
  readonly init?: boolean | undefined
  readonly depth?: number | undefined
  readonly paths?: ReadonlyArray<string> | undefined
  readonly checkout?: boolean | undefined
  readonly remote?: boolean | undefined
  readonly fetch?: false | undefined
  readonly recursive?: boolean | undefined
  readonly force?: boolean | undefined
}

/**
 * Where `GitCommand.submoduleAdd` puts a submodule, and how deep it clones.
 *
 * @category models
 */
export interface GitSubmoduleAddOptions {
  readonly path: string
  readonly depth?: number | undefined
}

/**
 * The value `GitCommand.configSet` writes, and where.
 *
 * @category models
 */
export interface GitConfigSetOptions {
  readonly value: string
  readonly file?: string | undefined
  readonly add?: boolean | undefined
}

/**
 * Whether `GitCommand.add` adds ignored paths.
 *
 * @category models
 */
export interface GitAddOptions {
  readonly force?: boolean | undefined
}

/**
 * How far `GitCommand.reset` resets, and to which ref.
 *
 * @category models
 */
export interface GitResetOptions {
  readonly mode?: GitResetMode | undefined
  readonly ref?: string | undefined
}

/**
 * What `GitCommand.clean` removes.
 *
 * @category models
 */
export interface GitCleanOptions {
  readonly directories?: boolean | undefined
  readonly ignored?: boolean | undefined
  readonly paths?: ReadonlyArray<string> | undefined
}

/**
 * Where `GitCommand.restore` restores paths from, and which copies.
 *
 * @category models
 */
export interface GitRestoreOptions {
  readonly source?: string | undefined
  readonly staged?: boolean | undefined
  readonly worktree?: boolean | undefined
}

/**
 * Where `GitCommand.branchCreate` starts a branch, and whether it checks it out or moves an existing one.
 *
 * @category models
 */
export interface GitBranchCreateOptions {
  readonly startPoint?: string | undefined
  readonly checkout?: boolean | undefined
  readonly force?: boolean | undefined
}

/**
 * Whether a removal or deletion forces past git's safety check.
 *
 * @category models
 */
export interface GitForceOptions {
  readonly force?: boolean | undefined
}

/**
 * What `GitCommand.nameStatus` compares `base` with, and how.
 *
 * @category models
 */
export interface GitNameStatusOptions {
  readonly head?: string | undefined
  readonly relative?: boolean | undefined
  readonly findRenames?: number | undefined
  readonly noRenames?: boolean | undefined
  readonly diffFilter?: string | undefined
  readonly pathspec?: ReadonlyArray<string> | undefined
  readonly twoDot?: boolean | undefined
}

/**
 * What `Git.log` walks and reads: which paths and revisions, how many commits, and what each entry carries.
 *
 * **Details**
 *
 * Every flag starts false and every list empty, so `LogOptions.make({})` is `git log` over `HEAD` with each commit's
 * changed paths. `paths` scopes the walk behind `--`; `follow` tracks one path across renames and is refused for any
 * other count of paths. `limit` caps the commits (`--max-count`); `revisions` replaces `HEAD` as the walk's start, each
 * one refused when git would read it as an option. `nameStatus` reads each path with its status letter and the old path
 * of a rename or copy; `omitPaths` reads none, and the two are refused together. `diffFilter` keeps the named status
 * letters, `findRenames` sets the rename similarity (1 to 100) and `noRenames` turns rename detection off; the last two
 * are refused together. `firstParentDiffMerges` diffs a merge against its first parent; `noWalk` reads only the
 * given revisions, in their order; `noMerges`, `reverse` and `since` filter and order the walk. `quotePath: false`
 * keeps non-ASCII paths unquoted; `includeBody` reads each message's body too.
 *
 * **Example** (Read the last five commits)
 *
 * ```ts
 * import { LogOptions } from "@beep/git/GitCommand"
 *
 * LogOptions.make({ limit: 5 }).follow
 * // => false
 * ```
 *
 * @category models
 */
export class LogOptions extends S.Opaque<LogOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    paths: S.Array(S.String).pipe(
      S.annotateKey({ description: "The paths the walk is scoped to, passed behind `--`." }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    follow: S.Boolean.pipe(
      S.annotateKey({ description: "Whether to follow the one path in `paths` across renames." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    limit: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The most commits to read, a whole number from zero." })
    ),
    firstParentDiffMerges: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a merge's changes are read against its first parent." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    nameStatus: S.Boolean.pipe(
      S.annotateKey({ description: "Whether each changed path is read with its status letter." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    diffFilter: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The status letters a change must have to be read, lower case excluding." })
    ),
    findRenames: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The rename similarity threshold, a whole percent from 1 to 100." })
    ),
    noRenames: S.Boolean.pipe(
      S.annotateKey({ description: "Whether rename detection is turned off." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    noWalk: S.Boolean.pipe(
      S.annotateKey({ description: "Whether only the given revisions are read, in their order." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    quotePath: S.optionalKey(S.Literal(false)).pipe(
      S.annotateKey({ description: "False keeps non-ASCII paths unquoted (`core.quotePath=false`)." })
    ),
    revisions: S.Array(S.String).pipe(
      S.annotateKey({ description: "The revisions the walk starts from, instead of `HEAD`." }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    noMerges: S.Boolean.pipe(
      S.annotateKey({ description: "Whether merge commits are left out." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    reverse: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the oldest commit is read first." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    since: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The date before which commits are left out, as `--since` reads it." })
    ),
    omitPaths: S.Boolean.pipe(
      S.annotateKey({ description: "Whether each commit is read without its changed paths." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    includeBody: S.Boolean.pipe(
      S.annotateKey({ description: "Whether each commit's message body is read too." }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("LogOptions", {
      description:
        "What `Git.log` walks and reads: which paths and revisions, how many commits, and what each entry carries."
    })
  )
) {}

export declare namespace LogOptions {
  /**
   * {@link LogOptions} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly paths: ReadonlyArray<string>
    readonly follow: boolean
    readonly limit?: number
    readonly firstParentDiffMerges: boolean
    readonly nameStatus: boolean
    readonly diffFilter?: string
    readonly findRenames?: number
    readonly noRenames: boolean
    readonly noWalk: boolean
    readonly quotePath?: false
    readonly revisions: ReadonlyArray<string>
    readonly noMerges: boolean
    readonly reverse: boolean
    readonly since?: string
    readonly omitPaths: boolean
    readonly includeBody: boolean
  }
}

/**
 * What `Git.diffPatch` compares and how the patch is written.
 *
 * **Details**
 *
 * With no field set the patch is the working tree against the index. `base` compares against a ref, and `head` with it
 * compares two refs; a `head` without a `base` is refused. `cached` compares the index instead of the working tree.
 * `noIndex` compares two files outside the index and takes no `base`, `head`, `cached` or `pathspec`. `binary` writes
 * binary changes as a patch git can apply, `unified` sets the lines of context, and `findRenames` (1 to 100) and
 * `noRenames` set rename detection and are refused together. `pathspec` scopes the patch behind `--`.
 *
 * **Example** (Compare against main)
 *
 * ```ts
 * import { DiffPatchOptions } from "@beep/git/GitCommand"
 *
 * DiffPatchOptions.make({ base: "main" }).cached
 * // => false
 * ```
 *
 * @category models
 */
export class DiffPatchOptions extends S.Opaque<DiffPatchOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    base: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The ref the patch compares against." })),
    head: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The ref compared with `base`, instead of the working tree or the index." })
    ),
    cached: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the index is compared instead of the working tree." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    noIndex: S.optionalKey(S.Tuple([S.String, S.String])).pipe(
      S.annotateKey({ description: "Two files compared outside the index (`git diff --no-index`)." })
    ),
    binary: S.Boolean.pipe(
      S.annotateKey({ description: "Whether binary changes are written as a patch git can apply." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    unified: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The lines of context around each change, a whole number from zero." })
    ),
    noRenames: S.Boolean.pipe(
      S.annotateKey({ description: "Whether rename detection is turned off." }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    findRenames: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The rename similarity threshold, a whole percent from 1 to 100." })
    ),
    pathspec: S.Array(S.String).pipe(
      S.annotateKey({ description: "The paths the patch is scoped to, passed behind `--`." }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe(
    $I.annotate("DiffPatchOptions", { description: "What `Git.diffPatch` compares and how the patch is written." })
  )
) {}

export declare namespace DiffPatchOptions {
  /**
   * {@link DiffPatchOptions} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly base?: string
    readonly head?: string
    readonly cached: boolean
    readonly noIndex?: readonly [string, string]
    readonly binary: boolean
    readonly unified?: number
    readonly noRenames: boolean
    readonly findRenames?: number
    readonly pathspec: ReadonlyArray<string>
  }
}

/**
 * Which configuration file a `git config` read is scoped to.
 *
 * @category models
 */
export interface GitConfigScopeOptions {
  readonly scope?: GitConfigScope | undefined
}

/**
 * Which remote `GitCommand.remoteUrl` asks for, and whether for its push url.
 *
 * @category models
 */
export interface GitRemoteUrlOptions {
  readonly remote?: string | undefined
  readonly push?: boolean | undefined
}

/**
 * How `GitCommand.status` reports the working tree.
 *
 * @category models
 */
export interface GitStatusOptions {
  readonly ignoreSubmodules?: StatusIgnoreSubmodules | undefined
  readonly noOptionalLocks?: boolean | undefined
  readonly noRenames?: boolean | undefined
  readonly pathspec?: ReadonlyArray<string> | undefined
  readonly untrackedFiles?: StatusUntrackedFiles | undefined
}

/**
 * Which submodules a submodule command visits, and whether it recurses into nested ones.
 *
 * @category models
 */
export interface GitSubmodulePathsOptions {
  readonly paths?: ReadonlyArray<string> | undefined
  readonly recursive?: boolean | undefined
}

/**
 * Whether `GitCommand.submoduleDeinit` deinitializes every submodule, and whether it forces.
 *
 * @category models
 */
export interface GitSubmoduleDeinitOptions {
  readonly all?: boolean | undefined
  readonly force?: boolean | undefined
}

/**
 * The branch `GitCommand.submoduleSetBranch` records; absent, the remote's default branch.
 *
 * @category models
 */
export interface GitSubmoduleSetBranchOptions {
  readonly branch?: string | undefined
}

/**
 * How `GitCommand.submoduleForeach` runs its command.
 *
 * @category models
 */
export interface GitSubmoduleForeachOptions {
  readonly recursive?: boolean | undefined
  readonly quiet?: boolean | undefined
}

/**
 * Which refs `GitCommand.lsRemote` lists.
 *
 * @category models
 */
export interface GitLsRemoteOptions {
  readonly heads?: boolean | undefined
  readonly tags?: boolean | undefined
  readonly patterns?: ReadonlyArray<string> | undefined
}

/**
 * What `GitCommand.stashPush` stashes, and under which message.
 *
 * @category models
 */
export interface GitStashPushOptions {
  readonly message?: string | undefined
  readonly includeUntracked?: boolean | undefined
  readonly paths?: ReadonlyArray<string> | undefined
  readonly keepIndex?: boolean | undefined
}

/**
 * Which branches `GitCommand.branchList` lists.
 *
 * @category models
 */
export interface GitBranchListOptions {
  readonly remotes?: boolean | undefined
  readonly all?: boolean | undefined
  readonly contains?: string | undefined
}

/**
 * Where `GitCommand.tagCreate` puts a tag, and whether it is annotated or moves an existing one.
 *
 * @category models
 */
export interface GitTagCreateOptions {
  readonly ref?: string | undefined
  readonly message?: string | undefined
  readonly force?: boolean | undefined
}

/**
 * How many commits `GitCommand.revList` lists, and whether it follows only first parents.
 *
 * @category models
 */
export interface GitRevListOptions {
  readonly limit?: number | undefined
  readonly firstParent?: boolean | undefined
}

/**
 * Whether a commit walk follows only first parents.
 *
 * @category models
 */
export interface GitFirstParentOptions {
  readonly firstParent?: boolean | undefined
}

/**
 * A ref `GitCommand.updateRef` creates at an object, or deletes when it holds an expected object.
 *
 * @category models
 */
export type GitUpdateRefChange = { readonly create: string } | { readonly delete: string }

/**
 * How `GitCommand.commit` records a commit.
 *
 * @category models
 */
export interface GitCommitOptions {
  readonly all?: boolean | undefined
  readonly allowEmpty?: boolean | undefined
  readonly amend?: boolean | undefined
  readonly author?: string | undefined
  readonly only?: boolean | undefined
  readonly noVerify?: boolean | undefined
  readonly noGpgSign?: boolean | undefined
}

/**
 * What `GitCommand.push` pushes, and how.
 *
 * @category models
 */
export interface GitPushOptions {
  readonly refspec?: string | undefined
  readonly force?: boolean | undefined
  readonly forceWithLease?: boolean | undefined
  readonly tags?: boolean | undefined
  readonly setUpstream?: boolean | undefined
}

/**
 * What `GitCommand.pull` pulls, and how it joins it.
 *
 * @category models
 */
export interface GitPullOptions {
  readonly ref?: string | undefined
  readonly rebase?: boolean | undefined
  readonly ffOnly?: boolean | undefined
}

/**
 * Which file `GitCommand.configList` reads, or which scope.
 *
 * @category models
 */
export interface GitConfigListOptions {
  readonly file?: string | undefined
  readonly scope?: GitConfigScope | undefined
}

/**
 * Which configuration file a `git config` command reads or writes; absent, git's own choice.
 *
 * @category models
 */
export interface GitConfigFileOptions {
  readonly file?: string | undefined
}

/**
 * Which configuration file `GitCommand.configUnset` edits, whether every value goes, and which value.
 *
 * @category models
 */
export interface GitConfigUnsetOptions {
  readonly file?: string | undefined
  readonly all?: boolean | undefined
  readonly value?: string | undefined
}

/**
 * The new name `GitCommand.configRenameSection` gives a section, and the file it edits.
 *
 * @category models
 */
export interface GitConfigRenameSectionOptions {
  readonly newName: string
  readonly file?: string | undefined
}

/**
 * How `GitCommand.rm` removes paths.
 *
 * @category models
 */
export interface GitRmOptions {
  readonly cached?: boolean | undefined
  readonly recursive?: boolean | undefined
  readonly force?: boolean | undefined
}

/**
 * Where `GitCommand.mv` moves a path, and whether it overwrites.
 *
 * @category models
 */
export interface GitMvOptions {
  readonly destination: string
  readonly force?: boolean | undefined
}

/**
 * Whether `GitCommand.checkIgnore` ignores the index.
 *
 * @category models
 */
export interface GitCheckIgnoreOptions {
  readonly noIndex?: boolean | undefined
}

/**
 * What `GitCommand.worktreeAdd` checks out in the new worktree, and how.
 *
 * @category models
 */
export interface GitWorktreeAddOptions {
  readonly ref?: string | undefined
  readonly detach?: boolean | undefined
  readonly force?: boolean | undefined
  readonly newBranch?: string | undefined
}

/**
 * Why `GitCommand.worktreeLock` locks a worktree.
 *
 * @category models
 */
export interface GitWorktreeLockOptions {
  readonly reason?: string | undefined
}

// A constructor of one subject and optional settings, data-first or in a pipe.
interface WithOptions<Subject, Options> {
  (subject: Subject, options?: Options): GitInvocation
  (options?: Options): (subject: Subject) => GitInvocation
}

// A constructor of one subject and settings that carry a required value, data-first or in a pipe.
interface WithRequired<Subject, Options> {
  (subject: Subject, options: Options): GitInvocation
  (options: Options): (subject: Subject) => GitInvocation
}

const REDACTED = "<redacted>"

const GitArgRedaction = LiteralKit(["Value", "Url"]).pipe(
  $I.annotate("GitArgRedaction", { description: "The mask applied to a sensitive Git argv segment." })
)

type GitArgRedaction = typeof GitArgRedaction.Type

class SensitiveGitArg extends S.Opaque<SensitiveGitArg, { readonly brand: unique symbol }>()(
  S.Struct({
    redact: GitArgRedaction.pipe(S.annotateKey({ description: "The redaction policy for this segment." })),
    value: S.String.pipe(S.annotateKey({ description: "The raw argv segment passed to Git." }))
  }).pipe($I.annotate("SensitiveGitArg", { description: "A sensitive Git argv segment and how to mask it." }))
) {}

type GitArg = string | SensitiveGitArg

const secretValue = (value: string): GitArg => SensitiveGitArg.make({ redact: "Value", value })

const secretUrl = (value: string): GitArg => SensitiveGitArg.make({ redact: "Url", value })

const redactUrlUserinfo = (value: string): string =>
  Str.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/]*@/i, `$1${REDACTED}@`)(value)

const masks: { readonly [Redaction in GitArgRedaction]: (value: string) => string } = {
  Value: () => REDACTED,
  Url: redactUrlUserinfo
}

const rawArg = (arg: GitArg): string => (P.isString(arg) ? arg : arg.value)

const redactedArg = (arg: GitArg): string => (P.isString(arg) ? arg : masks[arg.redact](arg.value))

const stdinStream = (input: string): Stream.Stream<Uint8Array> => Stream.make(new TextEncoder().encode(input))

const git: {
  (args: ReadonlyArray<GitArg>, stdin?: string): GitInvocation
  (stdin?: string): (args: ReadonlyArray<GitArg>) => GitInvocation
} = dual(
  (args) => A.isArray(args[0]),
  (args: ReadonlyArray<GitArg>, stdin?: string): GitInvocation =>
    GitInvocation.make({
      command: ChildProcess.make("git", A.map(args, rawArg), {
        extendEnv: true,
        ...getSomesStruct({ stdin: O.map(O.fromUndefinedOr(stdin), stdinStream) })
      }),
      redactedArgs: A.map(args, redactedArg)
    })
)

// The flags a settings record switches on, in the order of the table.
const switches =
  <Options>(table: ReadonlyArray<readonly [keyof Options, string]>) =>
  (options: Options | undefined): ReadonlyArray<string> =>
    A.flatMap(table, ([key, flag]) => (P.isNotUndefined(options) && options[key] === true ? [flag] : []))

const ifPresent: {
  <A>(render: (value: A) => ReadonlyArray<string>): (value: A | undefined) => ReadonlyArray<string>
  <A>(value: A | undefined, render: (value: A) => ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, <A>(value: A | undefined, render: (value: A) => ReadonlyArray<string>): ReadonlyArray<string> =>
  A.flatMap(A.fromOption(O.fromUndefinedOr(value)), render)
)

// The items of a list the caller may leave out; absent, none.
const listArgs = (items: ReadonlyArray<string> | undefined): ReadonlyArray<string> =>
  ifPresent(items, (present) => present)

const pathspecArgs = (pathspec: ReadonlyArray<string> | undefined): ReadonlyArray<string> =>
  pipe(
    O.fromUndefinedOr(pathspec),
    O.filter(A.isReadonlyArrayNonEmpty),
    O.match({ onNone: () => [], onSome: (paths) => ["--", ...paths] })
  )

const fileArgs = (file: string | undefined): ReadonlyArray<string> => ifPresent(file, (path) => ["-f", path])

const scopeArgs = (scope: GitConfigScope | undefined): ReadonlyArray<string> =>
  ifPresent(scope, (value) => [`--${value}`])

const depthArgs = (depth: number | undefined): ReadonlyArray<string> =>
  ifPresent(depth, (value) => ["--depth", String(value)])

const valueArgs = (value: string | undefined): ReadonlyArray<string> => ifPresent(value, (text) => [text])

const relativeArg = (relative: boolean | undefined): string => (relative === true ? "--relative" : "--no-relative")

const findRenamesArgs = (findRenames: number | undefined): ReadonlyArray<string> =>
  ifPresent(findRenames, (percent) => [`--find-renames=${percent}%`])

const diffFilterArgs = (diffFilter: string | undefined): ReadonlyArray<string> =>
  ifPresent(diffFilter, (filter) => [`--diff-filter=${filter}`])

const ignoreSubmodulesArgs = (ignore: StatusIgnoreSubmodules | undefined): ReadonlyArray<string> =>
  ifPresent(ignore, (value) => [`--ignore-submodules=${value}`])

// A remote argument git reads as `origin` when the caller names none.
const remoteOrOrigin = (remote: string | undefined): string => (P.isString(remote) ? remote : "origin")

const show: {
  (ref: string, path: string): GitInvocation
  (path: string): (ref: string) => GitInvocation
} = dual(2, (ref: string, path: string): GitInvocation => git(["show", `${ref}:${path}`]))

const lsTree: WithOptions<string, GitLsTreeOptions> = dual(
  (args) => P.isString(args[0]),
  (ref: string, options?: GitLsTreeOptions): GitInvocation =>
    git([
      "ls-tree",
      "-r",
      "-z",
      ...switches<GitLsTreeOptions>([["fullTree", "--full-tree"]])(options),
      ref,
      ...pathspecArgs(options?.pathspec)
    ])
)

const refExists = (ref: string): GitInvocation => git(["cat-file", "-e", ref])

const mergeBase: {
  (a: string, b: string): GitInvocation
  (b: string): (a: string) => GitInvocation
} = dual(2, (a: string, b: string): GitInvocation => git(["merge-base", a, b]))

const isAncestor: {
  (ancestor: string, descendant: string): GitInvocation
  (descendant: string): (ancestor: string) => GitInvocation
} = dual(2, (ancestor: string, descendant: string): GitInvocation =>
  git(["merge-base", "--is-ancestor", ancestor, descendant])
)

const diffListFlags = (options: GitDiffListOptions | undefined): ReadonlyArray<string> => [
  ...switches<GitDiffListOptions>([["noRenames", "--no-renames"]])(options),
  ...diffFilterArgs(options?.diffFilter)
]

const rangeArgs: {
  (options: GitNameStatusOptions): (base: string) => ReadonlyArray<string>
  (base: string, options: GitNameStatusOptions): ReadonlyArray<string>
} = dual(2, (base: string, options: GitNameStatusOptions): ReadonlyArray<string> =>
  O.match(O.fromUndefinedOr(options.head), {
    onNone: () => [base],
    onSome: (head) => (options.twoDot === true ? [base, head] : [`${base}...${head}`])
  })
)

const changedFiles: WithRequired<string, GitChangedFilesOptions> = dual(
  2,
  (base: string, options: GitChangedFilesOptions): GitInvocation =>
    git([
      "diff",
      "--name-only",
      "-z",
      relativeArg(options.relative),
      ...diffListFlags(options),
      ...ignoreSubmodulesArgs(options.ignoreSubmodules),
      ...rangeArgs(base, options),
      ...pathspecArgs(options.pathspec)
    ])
)

const workingDiff = (cached: ReadonlyArray<string>) => (options?: GitWorkingDiffOptions) =>
  git([
    "diff",
    "--name-only",
    "-z",
    relativeArg(options?.relative),
    ...cached,
    ...diffListFlags(options),
    ...valueArgs(options?.head),
    ...pathspecArgs(options?.pathspec)
  ])

const unstagedChanges: (options?: GitWorkingDiffOptions) => GitInvocation = workingDiff([])

const stagedChanges: (options?: GitWorkingDiffOptions) => GitInvocation = workingDiff(["--cached"])

const untrackedFiles = (options?: GitUntrackedFilesOptions): GitInvocation =>
  git([
    "ls-files",
    "--others",
    "--exclude-standard",
    "-z",
    ...(options?.relative === true ? [] : ["--full-name"]),
    ...pathspecArgs(options?.pathspec)
  ])

const peeled: {
  (options: GitRevParseOptions): (ref: string) => string
  (ref: string, options: GitRevParseOptions): string
} = dual(2, (ref: string, options: GitRevParseOptions): string =>
  O.match(O.fromUndefinedOr(options.peel), { onNone: () => ref, onSome: (peel) => `${ref}^{${peel}}` })
)

const revParse: WithOptions<string, GitRevParseOptions> = dual(
  (args) => P.isString(args[0]),
  (ref: string, options?: GitRevParseOptions): GitInvocation =>
    O.match(O.fromUndefinedOr(options), {
      onNone: () => git(["rev-parse", "--verify", ref]),
      onSome: (settings) =>
        git([
          "rev-parse",
          "--verify",
          ...switches<GitRevParseOptions>([["quiet", "--quiet"]])(settings),
          "--end-of-options",
          peeled(ref, settings)
        ])
    })
)

const checkout: WithOptions<string, GitCheckoutOptions> = dual(
  (args) => P.isString(args[0]),
  (ref: string, options?: GitCheckoutOptions): GitInvocation =>
    git(["checkout", ...switches<GitCheckoutOptions>([["detach", "--detach"]])(options), ref])
)

const fetchSwitches = switches<GitFetchOptions>([
  ["unshallow", "--unshallow"],
  ["prune", "--prune"],
  ["noTags", "--no-tags"],
  ["noWriteFetchHead", "--no-write-fetch-head"]
])

const fetch: WithOptions<string, GitFetchOptions> = dual(
  (args) => P.isString(args[0]),
  (remote: string, options?: GitFetchOptions): GitInvocation =>
    git([
      "fetch",
      ...depthArgs(options?.depth),
      ...fetchSwitches(options),
      secretUrl(remote),
      ...switches<GitFetchOptions>([["tag", "tag"]])(options),
      ...valueArgs(options?.ref)
    ])
)

const fetchUnshallow = (remote?: string): GitInvocation =>
  git(["fetch", "--unshallow", secretUrl(remoteOrOrigin(remote))])

const isShallow = (): GitInvocation => git(["rev-parse", "--is-shallow-repository"])

const submoduleUpdateSwitches = switches<GitSubmoduleUpdateOptions>([
  ["init", "--init"],
  ["checkout", "--checkout"],
  ["remote", "--remote"]
])

const submoduleUpdateTail = switches<GitSubmoduleUpdateOptions>([
  ["recursive", "--recursive"],
  ["force", "--force"]
])

const submoduleUpdate = (options?: GitSubmoduleUpdateOptions): GitInvocation =>
  git([
    "submodule",
    "update",
    ...submoduleUpdateSwitches(options),
    ...(options?.fetch === false ? ["--no-fetch"] : []),
    ...submoduleUpdateTail(options),
    ...depthArgs(options?.depth),
    ...pathspecArgs(options?.paths)
  ])

const submoduleAdd: WithRequired<string, GitSubmoduleAddOptions> = dual(
  2,
  (url: string, options: GitSubmoduleAddOptions): GitInvocation =>
    git(["submodule", "add", ...depthArgs(options.depth), "--", secretUrl(url), options.path])
)

const sparseCheckoutSet: {
  (patterns: ReadonlyArray<string>, cone: boolean): GitInvocation
  (cone: boolean): (patterns: ReadonlyArray<string>) => GitInvocation
} = dual(2, (patterns: ReadonlyArray<string>, cone: boolean): GitInvocation =>
  git(["sparse-checkout", "set", cone ? "--cone" : "--no-cone", ...patterns])
)

const configSet: WithRequired<string, GitConfigSetOptions> = dual(
  2,
  (key: string, options: GitConfigSetOptions): GitInvocation =>
    git([
      "config",
      ...fileArgs(options.file),
      ...switches<GitConfigSetOptions>([["add", "--add"]])(options),
      key,
      secretValue(options.value)
    ])
)

const add: WithOptions<ReadonlyArray<string>, GitAddOptions> = dual(
  (args) => A.isArray(args[0]),
  (paths: ReadonlyArray<string>, options?: GitAddOptions): GitInvocation =>
    git(["add", ...switches<GitAddOptions>([["force", "--force"]])(options), "--", ...paths])
)

const reset = (options?: GitResetOptions): GitInvocation =>
  git(["reset", `--${P.isString(options?.mode) ? options.mode : "mixed"}`, ...valueArgs(options?.ref)])

const clean = (options?: GitCleanOptions): GitInvocation =>
  git([
    "clean",
    "--force",
    ...switches<GitCleanOptions>([
      ["directories", "-d"],
      ["ignored", "-x"]
    ])(options),
    ...pathspecArgs(options?.paths)
  ])

const restore: WithOptions<ReadonlyArray<string>, GitRestoreOptions> = dual(
  (args) => A.isArray(args[0]),
  (paths: ReadonlyArray<string>, options?: GitRestoreOptions): GitInvocation =>
    git([
      "restore",
      ...ifPresent(options?.source, (source) => ["--source", source]),
      ...switches<GitRestoreOptions>([
        ["staged", "--staged"],
        ["worktree", "--worktree"]
      ])(options),
      "--",
      ...paths
    ])
)

const branchCreate: WithOptions<string, GitBranchCreateOptions> = dual(
  (args) => P.isString(args[0]),
  (name: string, options?: GitBranchCreateOptions): GitInvocation => {
    const target = [name, ...valueArgs(options?.startPoint)]
    const force = options?.force === true
    if (options?.checkout === true) return git(["checkout", force ? "-B" : "-b", ...target])
    return git(force ? ["branch", "-f", ...target] : ["branch", ...target])
  }
)

const branchDelete: WithOptions<string, GitForceOptions> = dual(
  (args) => P.isString(args[0]),
  (name: string, options?: GitForceOptions): GitInvocation =>
    git(["branch", options?.force === true ? "-D" : "-d", name])
)

const nameStatusFlags = (options: GitNameStatusOptions | undefined): ReadonlyArray<string> => [
  ...switches<GitNameStatusOptions>([["noRenames", "--no-renames"]])(options),
  ...findRenamesArgs(options?.findRenames),
  ...diffFilterArgs(options?.diffFilter)
]

const nameStatus: WithOptions<string, GitNameStatusOptions> = dual(
  (args) => P.isString(args[0]),
  (base: string, options?: GitNameStatusOptions): GitInvocation =>
    git([
      "diff",
      "--name-status",
      "-z",
      relativeArg(options?.relative),
      ...nameStatusFlags(options),
      ...(P.isNotUndefined(options) ? rangeArgs(base, options) : [base]),
      ...pathspecArgs(options?.pathspec)
    ])
)

const defaultBranch = (remote?: string): GitInvocation =>
  git(["symbolic-ref", "--quiet", "--short", `refs/remotes/${remoteOrOrigin(remote)}/HEAD`])

const currentBranchArgs: { readonly [Mode in CurrentBranchMode]: ReadonlyArray<string> } = {
  "abbrev-ref": ["rev-parse", "--abbrev-ref", "HEAD"],
  "show-current": ["branch", "--show-current"]
}

// Absent, the mode is `abbrev-ref`, which answers on every git version.
const currentBranch = (mode?: CurrentBranchMode): GitInvocation =>
  git(currentBranchArgs[P.isString(mode) ? mode : "abbrev-ref"])

const repoRoot = (): GitInvocation => git(["rev-parse", "--show-toplevel"])

const commonDir = (): GitInvocation => git(["rev-parse", "--path-format=absolute", "--git-common-dir"])

const gitDir = (path?: string): GitInvocation =>
  git([
    "rev-parse",
    "--path-format=absolute",
    ...O.match(O.fromUndefinedOr(path), { onNone: () => ["--git-dir"], onSome: (inside) => ["--git-path", inside] })
  ])

// Absent, the ref is `HEAD`.
const commitInfo = (ref?: string): GitInvocation =>
  git(["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", P.isString(ref) ? ref : "HEAD"])

const LOG_FORMAT = "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s"

const LOG_BODY_FORMAT = `${LOG_FORMAT}%x00%b`

const logBodyMode = (options: LogOptions | undefined): ReadonlyArray<string> =>
  options?.omitPaths === true ? [] : [options?.nameStatus === true ? "--name-status" : "--name-only"]

const logDiffOptions = (options: LogOptions | undefined): ReadonlyArray<string> => [
  ...diffFilterArgs(options?.diffFilter),
  ...switches<LogOptions>([["noRenames", "--no-renames"]])(options),
  ...findRenamesArgs(options?.findRenames)
]

const logWalkSwitches = switches<LogOptions>([
  ["noMerges", "--no-merges"],
  ["reverse", "--reverse"]
])

const logWalkFilters = (options: LogOptions | undefined): ReadonlyArray<string> => [
  ...logWalkSwitches(options),
  ...ifPresent(options?.since, (since) => [`--since=${since}`]),
  ...switches<LogOptions>([["noWalk", "--no-walk=unsorted"]])(options)
]

const logWalkArgs = (options: LogOptions | undefined): ReadonlyArray<string> => {
  const paths = listArgs(options?.paths)
  return pipe(
    O.fromUndefinedOr(options?.revisions),
    O.filter(A.isReadonlyArrayNonEmpty),
    O.match({
      onNone: () => pathspecArgs(paths),
      onSome: (revisions) => ["--end-of-options", ...revisions, "--", ...paths]
    })
  )
}

const logHistorySwitches = switches<LogOptions>([
  ["follow", "--follow"],
  ["firstParentDiffMerges", "--diff-merges=first-parent"]
])

const log = (options?: LogOptions): GitInvocation =>
  git([
    ...(options?.quotePath === false ? ["-c", "core.quotePath=false"] : []),
    "log",
    "--no-show-signature",
    "-z",
    options?.includeBody === true ? LOG_BODY_FORMAT : LOG_FORMAT,
    ...logBodyMode(options),
    ...logDiffOptions(options),
    ...logHistorySwitches(options),
    ...ifPresent(options?.limit, (limit) => [`--max-count=${limit}`]),
    ...logWalkFilters(options),
    ...logWalkArgs(options)
  ])

const configGet: WithOptions<string, GitConfigScopeOptions> = dual(
  (args) => P.isString(args[0]),
  (key: string, options?: GitConfigScopeOptions): GitInvocation =>
    git(["config", ...scopeArgs(options?.scope), "--get", key])
)

const remoteUrl = (options?: GitRemoteUrlOptions): GitInvocation =>
  git([
    "remote",
    "get-url",
    ...switches<GitRemoteUrlOptions>([["push", "--push"]])(options),
    remoteOrOrigin(options?.remote)
  ])

const statusFlags = (options: GitStatusOptions | undefined): ReadonlyArray<string> => [
  ...ifPresent(options?.untrackedFiles, (mode) => [`--untracked-files=${mode}`]),
  ...ignoreSubmodulesArgs(options?.ignoreSubmodules),
  ...switches<GitStatusOptions>([["noRenames", "--no-renames"]])(options)
]

const status = (options?: GitStatusOptions): GitInvocation =>
  git([
    ...switches<GitStatusOptions>([["noOptionalLocks", "--no-optional-locks"]])(options),
    "status",
    "--porcelain",
    "-z",
    ...statusFlags(options),
    ...pathspecArgs(options?.pathspec)
  ])

const recursiveSwitch = switches<GitSubmodulePathsOptions>([["recursive", "--recursive"]])

const submoduleStatus = (options?: GitSubmodulePathsOptions): GitInvocation =>
  git(["submodule", "status", ...recursiveSwitch(options), ...pathspecArgs(options?.paths)])

const submoduleInit = (paths?: ReadonlyArray<string>): GitInvocation =>
  git(["submodule", "init", ...pathspecArgs(paths)])

const submoduleDeinit: WithOptions<ReadonlyArray<string>, GitSubmoduleDeinitOptions> = dual(
  (args) => A.isArray(args[0]),
  (paths: ReadonlyArray<string>, options?: GitSubmoduleDeinitOptions): GitInvocation =>
    git([
      "submodule",
      "deinit",
      ...switches<GitSubmoduleDeinitOptions>([["force", "--force"]])(options),
      ...(options?.all === true ? ["--all"] : ["--", ...paths])
    ])
)

const submoduleSync = (options?: GitSubmodulePathsOptions): GitInvocation =>
  git(["submodule", "sync", ...recursiveSwitch(options), ...pathspecArgs(options?.paths)])

const submoduleSetUrl: {
  (path: string, url: string): GitInvocation
  (url: string): (path: string) => GitInvocation
} = dual(2, (path: string, url: string): GitInvocation => git(["submodule", "set-url", "--", path, secretUrl(url)]))

const submoduleSetBranch: WithOptions<string, GitSubmoduleSetBranchOptions> = dual(
  (args) => P.isString(args[0]),
  (path: string, options?: GitSubmoduleSetBranchOptions): GitInvocation =>
    git([
      "submodule",
      "set-branch",
      ...O.match(O.fromUndefinedOr(options?.branch), {
        onNone: () => ["--default"],
        onSome: (branch) => ["--branch", branch]
      }),
      "--",
      path
    ])
)

const submoduleAbsorbgitdirs = (paths?: ReadonlyArray<string>): GitInvocation =>
  git(["submodule", "absorbgitdirs", ...pathspecArgs(paths)])

const submoduleForeach: WithOptions<string, GitSubmoduleForeachOptions> = dual(
  (args) => P.isString(args[0]),
  (command: string, options?: GitSubmoduleForeachOptions): GitInvocation =>
    git([
      "submodule",
      "foreach",
      ...switches<GitSubmoduleForeachOptions>([
        ["quiet", "--quiet"],
        ["recursive", "--recursive"]
      ])(options),
      command
    ])
)

const lsRemote: WithOptions<string, GitLsRemoteOptions> = dual(
  (args) => P.isString(args[0]),
  (remote: string, options?: GitLsRemoteOptions): GitInvocation =>
    git([
      "ls-remote",
      ...switches<GitLsRemoteOptions>([
        ["heads", "--heads"],
        ["tags", "--tags"]
      ])(options),
      secretUrl(remote),
      ...listArgs(options?.patterns)
    ])
)

const remoteAdd: {
  (name: string, url: string): GitInvocation
  (url: string): (name: string) => GitInvocation
} = dual(2, (name: string, url: string): GitInvocation => git(["remote", "add", name, secretUrl(url)]))

const remoteRemove = (name: string): GitInvocation => git(["remote", "remove", name])

const remoteSetUrl: {
  (name: string, url: string): GitInvocation
  (url: string): (name: string) => GitInvocation
} = dual(2, (name: string, url: string): GitInvocation => git(["remote", "set-url", name, secretUrl(url)]))

const stashRefArgs = (index: number | undefined): ReadonlyArray<string> =>
  ifPresent(index, (position) => [`stash@{${position}}`])

const stashPush = (options?: GitStashPushOptions): GitInvocation =>
  git([
    "stash",
    "push",
    ...switches<GitStashPushOptions>([
      ["includeUntracked", "--include-untracked"],
      ["keepIndex", "--keep-index"]
    ])(options),
    ...ifPresent(options?.message, (message) => ["-m", message]),
    ...pathspecArgs(options?.paths)
  ])

const stashPop = (index?: number): GitInvocation => git(["stash", "pop", ...stashRefArgs(index)])

const stashApply = (index?: number): GitInvocation => git(["stash", "apply", ...stashRefArgs(index)])

const stashDrop = (index?: number): GitInvocation => git(["stash", "drop", ...stashRefArgs(index)])

const stashList = (): GitInvocation => git(["stash", "list", "-z", "--format=%gd%x1f%H%x1f%gs"])

const branchScope = (options: GitBranchListOptions | undefined): ReadonlyArray<string> => {
  if (options?.all === true) return ["--all"]
  return options?.remotes === true ? ["--remotes"] : []
}

const branchList = (options?: GitBranchListOptions): GitInvocation =>
  git([
    "branch",
    "--list",
    ...branchScope(options),
    ...ifPresent(options?.contains, (commit) => ["--contains", commit]),
    "--format=%(HEAD)%00%(refname:short)%00%(objectname)"
  ])

const tagCreate: WithOptions<string, GitTagCreateOptions> = dual(
  (args) => P.isString(args[0]),
  (name: string, options?: GitTagCreateOptions): GitInvocation =>
    git([
      "tag",
      ...switches<GitTagCreateOptions>([["force", "--force"]])(options),
      ...ifPresent(options?.message, (message) => ["-m", message]),
      name,
      ...valueArgs(options?.ref)
    ])
)

const tagDelete = (name: string): GitInvocation => git(["tag", "--delete", name])

const tagList = (pattern?: string): GitInvocation => git(["tag", "--list", ...valueArgs(pattern)])

const forEachRef = (patterns?: ReadonlyArray<string>): GitInvocation =>
  git(["for-each-ref", "--format=%(refname)%00%(objectname)%00%(objecttype)", ...listArgs(patterns)])

const revList: WithOptions<string, GitRevListOptions> = dual(
  (args) => P.isString(args[0]),
  (ref: string, options?: GitRevListOptions): GitInvocation =>
    git([
      "rev-list",
      ...ifPresent(options?.limit, (limit) => [`--max-count=${limit}`]),
      ...switches<GitRevListOptions>([["firstParent", "--first-parent"]])(options),
      ref
    ])
)

const revListCount: WithOptions<string, GitFirstParentOptions> = dual(
  (args) => P.isString(args[0]),
  (range: string, options?: GitFirstParentOptions): GitInvocation =>
    git([
      "rev-list",
      "--count",
      ...switches<GitFirstParentOptions>([["firstParent", "--first-parent"]])(options),
      "--end-of-options",
      range,
      "--"
    ])
)

const localOnlyCommitCount = (): GitInvocation => git(["rev-list", "--count", "--all", "--not", "--remotes", "--"])

const notesList = (ref: string): GitInvocation => git(["notes", `--ref=${ref}`, "list"])

const hashObject = (content: string): GitInvocation => git(["hash-object", "--no-filters", "--stdin"], content)

const fastImportData = (content: string): string => `data ${new TextEncoder().encode(content).length}\n${content}\n`

const fastImportIdent = (commit: NotesCommit): string => `${commit.name} <${commit.email}> ${commit.timestamp} +0000`

const byNoteObject = Order.mapInput(Order.String, (note: NoteWrite) => note.object)

const noteBlock = (note: NoteWrite): string => `N inline ${note.object}\n${fastImportData(note.body)}`

const replaceNotes: {
  (ref: string, notes: ReadonlyArray<NoteWrite>, commit: NotesCommit): GitInvocation
  (notes: ReadonlyArray<NoteWrite>, commit: NotesCommit): (ref: string) => GitInvocation
} = dual(3, (ref: string, notes: ReadonlyArray<NoteWrite>, commit: NotesCommit): GitInvocation => {
  const blocks = pipe(notes, A.sort(byNoteObject), A.map(noteBlock))
  const stream = A.join(
    [
      `commit ${ref}\n`,
      `author ${fastImportIdent(commit)}\n`,
      `committer ${fastImportIdent(commit)}\n`,
      fastImportData(commit.message),
      ...blocks,
      "done\n"
    ],
    ""
  )
  return git(["fast-import", "--quiet", "--force", "--done"], stream)
})

const mergeTree: {
  (base: string, head: string): GitInvocation
  (head: string): (base: string) => GitInvocation
} = dual(2, (base: string, head: string): GitInvocation =>
  git(["merge-tree", "--write-tree", "-z", "--name-only", "--end-of-options", base, head])
)

const upstream = (branch: string): GitInvocation =>
  git(["for-each-ref", "--format=%(refname)%00%(upstream)", "--end-of-options", `refs/heads/${branch}`])

const checkRefFormat = (ref: string): GitInvocation => git(["check-ref-format", ref])

const updateRef: {
  (ref: string, change: GitUpdateRefChange): GitInvocation
  (change: GitUpdateRefChange): (ref: string) => GitInvocation
} = dual(2, (ref: string, change: GitUpdateRefChange): GitInvocation =>
  "create" in change
    ? git(["update-ref", "--end-of-options", ref, change.create, ""])
    : git(["update-ref", "-d", "--end-of-options", ref, change.delete])
)

const commitSwitches = switches<GitCommitOptions>([
  ["all", "--all"],
  ["allowEmpty", "--allow-empty"],
  ["amend", "--amend"],
  ["only", "--only"],
  ["noVerify", "--no-verify"],
  ["noGpgSign", "--no-gpg-sign"]
])

const commit: WithOptions<string, GitCommitOptions> = dual(
  (args) => P.isString(args[0]),
  (message: string, options?: GitCommitOptions): GitInvocation =>
    git([
      "commit",
      ...commitSwitches(options),
      ...ifPresent(options?.author, (author) => [`--author=${author}`]),
      "-m",
      message
    ])
)

const pushSwitches = switches<GitPushOptions>([
  ["force", "--force"],
  ["forceWithLease", "--force-with-lease"],
  ["tags", "--tags"],
  ["setUpstream", "--set-upstream"]
])

const push: WithOptions<string, GitPushOptions> = dual(
  (args) => P.isString(args[0]),
  (remote: string, options?: GitPushOptions): GitInvocation =>
    git(["push", ...pushSwitches(options), secretUrl(remote), ...valueArgs(options?.refspec)])
)

const pull: WithOptions<string, GitPullOptions> = dual(
  (args) => P.isString(args[0]),
  (remote: string, options?: GitPullOptions): GitInvocation =>
    git([
      "pull",
      ...switches<GitPullOptions>([
        ["rebase", "--rebase"],
        ["ffOnly", "--ff-only"]
      ])(options),
      secretUrl(remote),
      ...valueArgs(options?.ref)
    ])
)

const configList = (options?: GitConfigListOptions): GitInvocation =>
  git(["config", ...fileArgs(options?.file), ...scopeArgs(options?.scope), "--list", "-z"])

const configGetAll: WithOptions<string, GitConfigFileOptions> = dual(
  (args) => P.isString(args[0]),
  (key: string, options?: GitConfigFileOptions): GitInvocation =>
    git(["config", ...fileArgs(options?.file), "--get-all", "-z", key])
)

const configUnset: WithOptions<string, GitConfigUnsetOptions> = dual(
  (args) => P.isString(args[0]),
  (key: string, options?: GitConfigUnsetOptions): GitInvocation =>
    git([
      "config",
      ...fileArgs(options?.file),
      options?.all === true ? "--unset-all" : "--unset",
      ...O.match(O.fromUndefinedOr(options?.value), {
        onNone: (): ReadonlyArray<GitArg> => [key],
        onSome: (value): ReadonlyArray<GitArg> => ["--fixed-value", key, secretValue(value)]
      })
    ])
)

const configRemoveSection: WithOptions<string, GitConfigFileOptions> = dual(
  (args) => P.isString(args[0]),
  (section: string, options?: GitConfigFileOptions): GitInvocation =>
    git(["config", ...fileArgs(options?.file), "--remove-section", section])
)

const configRenameSection: WithRequired<string, GitConfigRenameSectionOptions> = dual(
  2,
  (oldName: string, options: GitConfigRenameSectionOptions): GitInvocation =>
    git(["config", ...fileArgs(options.file), "--rename-section", oldName, options.newName])
)

const rm: WithOptions<ReadonlyArray<string>, GitRmOptions> = dual(
  (args) => A.isArray(args[0]),
  (paths: ReadonlyArray<string>, options?: GitRmOptions): GitInvocation =>
    git([
      "rm",
      ...switches<GitRmOptions>([
        ["cached", "--cached"],
        ["recursive", "-r"],
        ["force", "--force"]
      ])(options),
      "--",
      ...paths
    ])
)

const mv: WithRequired<string, GitMvOptions> = dual(2, (source: string, options: GitMvOptions): GitInvocation =>
  git(["mv", ...switches<GitMvOptions>([["force", "--force"]])(options), "--", source, options.destination])
)

const checkIgnore: WithOptions<ReadonlyArray<string>, GitCheckIgnoreOptions> = dual(
  (args) => A.isArray(args[0]),
  (paths: ReadonlyArray<string>, options?: GitCheckIgnoreOptions): GitInvocation =>
    git(
      ["check-ignore", ...switches<GitCheckIgnoreOptions>([["noIndex", "--no-index"]])(options), "-z", "--stdin"],
      pipe(
        paths,
        A.map((path) => `${path}\0`),
        A.join("")
      )
    )
)

const worktreeAdd: WithOptions<string, GitWorktreeAddOptions> = dual(
  (args) => P.isString(args[0]),
  (path: string, options?: GitWorktreeAddOptions): GitInvocation =>
    git([
      "worktree",
      "add",
      ...switches<GitWorktreeAddOptions>([
        ["force", "--force"],
        ["detach", "--detach"]
      ])(options),
      ...ifPresent(options?.newBranch, (branch) => ["-b", branch]),
      path,
      ...valueArgs(options?.ref)
    ])
)

const worktreeList = (): GitInvocation => git(["worktree", "list", "--porcelain", "-z"])

const worktreePrune = (): GitInvocation => git(["worktree", "prune"])

const worktreeLock: WithOptions<string, GitWorktreeLockOptions> = dual(
  (args) => P.isString(args[0]),
  (path: string, options?: GitWorktreeLockOptions): GitInvocation =>
    git(["worktree", "lock", ...ifPresent(options?.reason, (reason) => ["--reason", reason]), path])
)

const worktreeUnlock = (path: string): GitInvocation => git(["worktree", "unlock", path])

const worktreeRemove: WithOptions<string, GitForceOptions> = dual(
  (args) => P.isString(args[0]),
  (path: string, options?: GitForceOptions): GitInvocation =>
    git(["worktree", "remove", ...switches<GitForceOptions>([["force", "--force"]])(options), path])
)

const lsFiles = (pathspec?: ReadonlyArray<string>): GitInvocation =>
  git(["ls-files", "--stage", "-z", ...pathspecArgs(pathspec)])

const diffPatchRange = (options: DiffPatchOptions | undefined): ReadonlyArray<string> =>
  ifPresent(options?.base, (base) => ["--end-of-options", base, ...valueArgs(options?.head)])

const diffPatchTarget = (options: DiffPatchOptions | undefined): ReadonlyArray<string> => [
  ...switches<DiffPatchOptions>([["cached", "--cached"]])(options),
  ...diffPatchRange(options),
  "--",
  ...listArgs(options?.pathspec)
]

const diffPatchFlags = (options: DiffPatchOptions | undefined): ReadonlyArray<string> => [
  ...switches<DiffPatchOptions>([["binary", "--binary"]])(options),
  ...ifPresent(options?.unified, (lines) => [`--unified=${lines}`]),
  ...switches<DiffPatchOptions>([["noRenames", "--no-renames"]])(options),
  ...findRenamesArgs(options?.findRenames)
]

const diffPatch = (options?: DiffPatchOptions): GitInvocation =>
  git([
    "diff",
    "--no-color",
    "--no-ext-diff",
    ...diffPatchFlags(options),
    ...O.match(O.fromUndefinedOr(options?.noIndex), {
      onNone: () => diffPatchTarget(options),
      onSome: (pair) => ["--no-index", "--", ...pair]
    })
  ])

/**
 * Pure `git` argv constructors, one static each: every one builds a `GitInvocation` and runs nothing.
 *
 * **Details**
 *
 * A constructor of a subject and settings is a dual: `GitCommand.add(paths, { force: true })` data-first, or
 * `pipe(paths, GitCommand.add({ force: true }))` in a pipe. A constructor with nothing it acts on takes one optional
 * settings value. A remote, a URL or a config value is a sensitive positional: `redactedArgs` masks it.
 *
 * **Example** (Build an invocation)
 *
 * ```ts
 * import { GitCommand } from "@beep/git/GitCommand"
 *
 * GitCommand.status({ untrackedFiles: "no" }).redactedArgs
 * // => ["status", "--porcelain", "-z", "--untracked-files=no"]
 * ```
 *
 * @category constructors
 */
export class GitCommand {
  private constructor() {}

  /**
   * Builds `git show <ref>:<path>`: a file as it is at a revision, nothing checked out.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.show("HEAD", "README.md").redactedArgs
   * // => ["show", "HEAD:README.md"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("HEAD", GitCommand.show("README.md")).redactedArgs
   * // => ["show", "HEAD:README.md"]
   * ```
   *
   * @category constructors
   */
  static readonly show = show

  /**
   * Builds `git ls-tree -r -z`: every path in a tree, recursively, NUL-terminated.
   *
   * **Gotchas**
   *
   * Split the output on `"\0"`, never `"\n"`: a path may hold a newline. Without `fullTree`, a run from a
   * subdirectory lists only that subdirectory, relative to it.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.lsTree("HEAD", { pathspec: ["src"] }).redactedArgs
   * // => ["ls-tree", "-r", "-z", "HEAD", "--", "src"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("HEAD", GitCommand.lsTree({ fullTree: true })).redactedArgs
   * // => ["ls-tree", "-r", "-z", "--full-tree", "HEAD"]
   * ```
   *
   * @category constructors
   */
  static readonly lsTree = lsTree

  /**
   * Builds `git cat-file -e <ref>`, which exits 0 when the object exists.
   *
   * **Example** (Ask whether a ref exists)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.refExists("main").redactedArgs
   * // => ["cat-file", "-e", "main"]
   * ```
   *
   * @category constructors
   */
  static readonly refExists = refExists

  /**
   * Builds `git merge-base <a> <b>`: the best common ancestor of two commits.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.mergeBase("main", "feature").redactedArgs
   * // => ["merge-base", "main", "feature"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("main", GitCommand.mergeBase("feature")).redactedArgs
   * // => ["merge-base", "main", "feature"]
   * ```
   *
   * @category constructors
   */
  static readonly mergeBase = mergeBase

  /**
   * Builds `git merge-base --is-ancestor`, which exits 0 when the first commit is an ancestor of the second.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.isAncestor("main", "feature").redactedArgs
   * // => ["merge-base", "--is-ancestor", "main", "feature"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("main", GitCommand.isAncestor("feature")).redactedArgs
   * // => ["merge-base", "--is-ancestor", "main", "feature"]
   * ```
   *
   * @category constructors
   */
  static readonly isAncestor = isAncestor

  /**
   * Builds `git diff --name-only -z`: the paths changed between `base` and a head, three-dot unless `twoDot`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.changedFiles("main", { head: "HEAD" }).redactedArgs
   * // => ["diff", "--name-only", "-z", "--no-relative", "main...HEAD"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("main", GitCommand.changedFiles({ head: "HEAD", twoDot: true, relative: true })).redactedArgs
   * // => ["diff", "--name-only", "-z", "--relative", "main", "HEAD"]
   * ```
   *
   * @category constructors
   */
  static readonly changedFiles = changedFiles

  /**
   * Builds `git diff --name-only -z`: the paths the working tree changed against the index, or against `head`.
   *
   * **Example** (List unstaged changes)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.unstagedChanges({ pathspec: ["src"] }).redactedArgs
   * // => ["diff", "--name-only", "-z", "--no-relative", "--", "src"]
   * ```
   *
   * @category constructors
   */
  static readonly unstagedChanges = unstagedChanges

  /**
   * Builds `git diff --name-only -z --cached`: the paths the index changed against `HEAD`, or against `head`.
   *
   * **Example** (List staged changes)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.stagedChanges().redactedArgs
   * // => ["diff", "--name-only", "-z", "--no-relative", "--cached"]
   * ```
   *
   * @category constructors
   */
  static readonly stagedChanges = stagedChanges

  /**
   * Builds `git ls-files --others --exclude-standard -z`: the untracked paths git does not ignore.
   *
   * **Example** (List untracked files)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.untrackedFiles().redactedArgs
   * // => ["ls-files", "--others", "--exclude-standard", "-z", "--full-name"]
   * ```
   *
   * @category constructors
   */
  static readonly untrackedFiles = untrackedFiles

  /**
   * Builds `git rev-parse --verify`: a ref resolved to its object id.
   *
   * **Details**
   *
   * With settings, `--end-of-options` comes before the ref, `quiet` adds `--quiet` and `peel` asks for `<ref>^{commit}`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.revParse("HEAD").redactedArgs
   * // => ["rev-parse", "--verify", "HEAD"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("v1", GitCommand.revParse({ peel: "commit", quiet: true })).redactedArgs
   * // => ["rev-parse", "--verify", "--quiet", "--end-of-options", "v1^{commit}"]
   * ```
   *
   * @category constructors
   */
  static readonly revParse = revParse

  /**
   * Builds `git checkout <ref>`, detached when `detach` is set.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.checkout("main").redactedArgs
   * // => ["checkout", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("v1", GitCommand.checkout({ detach: true })).redactedArgs
   * // => ["checkout", "--detach", "v1"]
   * ```
   *
   * @category constructors
   */
  static readonly checkout = checkout

  /**
   * Builds `git fetch <remote>`; the remote is a sensitive positional, so a URL's userinfo is masked.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.fetch("origin", { ref: "main", depth: 1 }).redactedArgs
   * // => ["fetch", "--depth", "1", "origin", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("https://user:token@example.com/r.git", GitCommand.fetch({ prune: true })).redactedArgs
   * // => ["fetch", "--prune", "https://<redacted>@example.com/r.git"]
   * ```
   *
   * @category constructors
   */
  static readonly fetch = fetch

  /**
   * Builds `git fetch --unshallow`, from `origin` when no remote is named.
   *
   * **Example** (Unshallow from origin)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.fetchUnshallow().redactedArgs
   * // => ["fetch", "--unshallow", "origin"]
   * ```
   *
   * @category constructors
   */
  static readonly fetchUnshallow = fetchUnshallow

  /**
   * Builds `git rev-parse --is-shallow-repository`, which prints `true` or `false`.
   *
   * **Example** (Ask whether the clone is shallow)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.isShallow().redactedArgs
   * // => ["rev-parse", "--is-shallow-repository"]
   * ```
   *
   * @category constructors
   */
  static readonly isShallow = isShallow

  /**
   * Builds `git reset`, `--mixed` when no mode is given, to `HEAD` when no ref is given.
   *
   * **Example** (Reset hard to a ref)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.reset({ mode: "hard", ref: "HEAD~1" }).redactedArgs
   * // => ["reset", "--hard", "HEAD~1"]
   * ```
   *
   * @category constructors
   */
  static readonly reset = reset

  /**
   * Builds `git clean --force`: removes untracked files, directories with `directories`, ignored ones with `ignored`.
   *
   * **Example** (Clean directories too)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.clean({ directories: true }).redactedArgs
   * // => ["clean", "--force", "-d"]
   * ```
   *
   * @category constructors
   */
  static readonly clean = clean

  /**
   * Builds `git restore -- <paths>`, from `source` and into the index or the worktree as asked.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.restore(["a.ts"], { staged: true }).redactedArgs
   * // => ["restore", "--staged", "--", "a.ts"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe(["a.ts"], GitCommand.restore({ source: "HEAD~1" })).redactedArgs
   * // => ["restore", "--source", "HEAD~1", "--", "a.ts"]
   * ```
   *
   * @category constructors
   */
  static readonly restore = restore

  /**
   * Builds `git branch <name>`, or `git checkout -b <name>` with `checkout`; `force` moves an existing branch.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.branchCreate("feature", { startPoint: "main" }).redactedArgs
   * // => ["branch", "feature", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("feature", GitCommand.branchCreate({ checkout: true, force: true })).redactedArgs
   * // => ["checkout", "-B", "feature"]
   * ```
   *
   * @category constructors
   */
  static readonly branchCreate = branchCreate

  /**
   * Builds `git branch -d <name>`, or `-D` with `force`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.branchDelete("feature").redactedArgs
   * // => ["branch", "-d", "feature"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("feature", GitCommand.branchDelete({ force: true })).redactedArgs
   * // => ["branch", "-D", "feature"]
   * ```
   *
   * @category constructors
   */
  static readonly branchDelete = branchDelete

  /**
   * Builds `git submodule update`, with the switches asked for.
   *
   * **Example** (Initialize and update recursively)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleUpdate({ init: true, recursive: true }).redactedArgs
   * // => ["submodule", "update", "--init", "--recursive"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleUpdate = submoduleUpdate

  /**
   * Builds `git submodule add -- <url> <path>`; the URL is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleAdd("../lib.git", { path: "lib" }).redactedArgs
   * // => ["submodule", "add", "--", "../lib.git", "lib"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("../lib.git", GitCommand.submoduleAdd({ path: "lib", depth: 1 })).redactedArgs
   * // => ["submodule", "add", "--depth", "1", "--", "../lib.git", "lib"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleAdd = submoduleAdd

  /**
   * Builds `git sparse-checkout set`, in cone mode or not.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.sparseCheckoutSet(["src"], true).redactedArgs
   * // => ["sparse-checkout", "set", "--cone", "src"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe(["src/*.ts"], GitCommand.sparseCheckoutSet(false)).redactedArgs
   * // => ["sparse-checkout", "set", "--no-cone", "src/*.ts"]
   * ```
   *
   * @category constructors
   */
  static readonly sparseCheckoutSet = sparseCheckoutSet

  /**
   * Builds `git config <key> <value>`; the value is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configSet("user.name", { value: "Ada" }).redactedArgs
   * // => ["config", "user.name", "<redacted>"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("remote.origin.fetch", GitCommand.configSet({ value: "+refs/*", file: ".gitmodules", add: true })).redactedArgs
   * // => ["config", "-f", ".gitmodules", "--add", "remote.origin.fetch", "<redacted>"]
   * ```
   *
   * @category constructors
   */
  static readonly configSet = configSet

  /**
   * Builds `git add -- <paths>`, adding ignored paths too with `force`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.add(["a.ts"]).redactedArgs
   * // => ["add", "--", "a.ts"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe(["dist"], GitCommand.add({ force: true })).redactedArgs
   * // => ["add", "--force", "--", "dist"]
   * ```
   *
   * @category constructors
   */
  static readonly add = add

  /**
   * Builds `git diff --name-status -z`: each changed path with its status letter, against `base` or a range.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.nameStatus("HEAD").redactedArgs
   * // => ["diff", "--name-status", "-z", "--no-relative", "HEAD"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("main", GitCommand.nameStatus({ head: "HEAD", findRenames: 50 })).redactedArgs
   * // => ["diff", "--name-status", "-z", "--no-relative", "--find-renames=50%", "main...HEAD"]
   * ```
   *
   * @category constructors
   */
  static readonly nameStatus = nameStatus

  /**
   * Builds `git symbolic-ref --quiet --short refs/remotes/<remote>/HEAD`, of `origin` when no remote is named.
   *
   * **Example** (Ask for origin's default branch)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.defaultBranch().redactedArgs
   * // => ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]
   * ```
   *
   * @category constructors
   */
  static readonly defaultBranch = defaultBranch

  /**
   * Builds the git question that answers the current branch name, `abbrev-ref` when no mode is given.
   *
   * **Example** (Ask with show-current)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.currentBranch("show-current").redactedArgs
   * // => ["branch", "--show-current"]
   * ```
   *
   * @category constructors
   */
  static readonly currentBranch = currentBranch

  /**
   * Builds `git rev-parse --show-toplevel`: the root of the working tree.
   *
   * **Example** (Ask for the root)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.repoRoot().redactedArgs
   * // => ["rev-parse", "--show-toplevel"]
   * ```
   *
   * @category constructors
   */
  static readonly repoRoot = repoRoot

  /**
   * Builds `git rev-parse --path-format=absolute --git-common-dir`: the git directory linked worktrees share.
   *
   * **Example** (Ask for the common directory)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.commonDir().redactedArgs
   * // => ["rev-parse", "--path-format=absolute", "--git-common-dir"]
   * ```
   *
   * @category constructors
   */
  static readonly commonDir = commonDir

  /**
   * Builds `git rev-parse --path-format=absolute --git-dir`, or `--git-path <path>` for a path inside it.
   *
   * **Example** (Ask for a path inside the git directory)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.gitDir("hooks").redactedArgs
   * // => ["rev-parse", "--path-format=absolute", "--git-path", "hooks"]
   * ```
   *
   * @category constructors
   */
  static readonly gitDir = gitDir

  /**
   * Builds the `git log -1` that prints a commit's id, signature status and message, of `HEAD` when no ref is named.
   *
   * **Example** (Read HEAD)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.commitInfo().redactedArgs
   * // => ["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", "HEAD"]
   * ```
   *
   * @category constructors
   */
  static readonly commitInfo = commitInfo

  /**
   * Builds the NUL-delimited `git log` the history readers parse.
   *
   * **Details**
   *
   * Each commit prints its id, author and committer dates, author name and email and subject, then its paths (names,
   * or names with status), unless `omitPaths`. With `revisions`, they come after `--end-of-options` and the paths
   * after `--`.
   *
   * **Example** (Follow one file)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.log({ paths: ["a.ts"], follow: true, limit: 5 }).redactedArgs
   * // => ["log", "--no-show-signature", "-z", "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s", "--name-only", "--follow", "--max-count=5", "--", "a.ts"]
   * ```
   *
   * @category constructors
   */
  static readonly log = log

  /**
   * Builds `git config --get <key>`, scoped to one file when `scope` is set.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configGet("user.name").redactedArgs
   * // => ["config", "--get", "user.name"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("user.name", GitCommand.configGet({ scope: "global" })).redactedArgs
   * // => ["config", "--global", "--get", "user.name"]
   * ```
   *
   * @category constructors
   */
  static readonly configGet = configGet

  /**
   * Builds `git remote get-url`, of `origin` when no remote is named, its push url with `push`.
   *
   * **Example** (Ask for a push url)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.remoteUrl({ push: true }).redactedArgs
   * // => ["remote", "get-url", "--push", "origin"]
   * ```
   *
   * @category constructors
   */
  static readonly remoteUrl = remoteUrl

  /**
   * Builds `git status --porcelain -z`, the stable machine form.
   *
   * **Example** (Read the status without optional locks)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.status({ noOptionalLocks: true }).redactedArgs
   * // => ["--no-optional-locks", "status", "--porcelain", "-z"]
   * ```
   *
   * @category constructors
   */
  static readonly status = status

  /**
   * Builds `git submodule status`, recursively with `recursive`.
   *
   * **Example** (Read submodule status recursively)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleStatus({ recursive: true }).redactedArgs
   * // => ["submodule", "status", "--recursive"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleStatus = submoduleStatus

  /**
   * Builds `git submodule init`, for the paths given or every submodule.
   *
   * **Example** (Initialize one submodule)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleInit(["lib"]).redactedArgs
   * // => ["submodule", "init", "--", "lib"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleInit = submoduleInit

  /**
   * Builds `git submodule deinit`, of the paths given or `--all`, forced with `force`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleDeinit(["lib"]).redactedArgs
   * // => ["submodule", "deinit", "--", "lib"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe([], GitCommand.submoduleDeinit({ all: true, force: true })).redactedArgs
   * // => ["submodule", "deinit", "--force", "--all"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleDeinit = submoduleDeinit

  /**
   * Builds `git submodule sync`, which copies each submodule's url from `.gitmodules` into the config.
   *
   * **Example** (Sync recursively)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleSync({ recursive: true }).redactedArgs
   * // => ["submodule", "sync", "--recursive"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleSync = submoduleSync

  /**
   * Builds `git submodule set-url -- <path> <url>`; the URL is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleSetUrl("lib", "../lib.git").redactedArgs
   * // => ["submodule", "set-url", "--", "lib", "../lib.git"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("lib", GitCommand.submoduleSetUrl("https://user:token@example.com/lib.git")).redactedArgs
   * // => ["submodule", "set-url", "--", "lib", "https://<redacted>@example.com/lib.git"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleSetUrl = submoduleSetUrl

  /**
   * Builds `git submodule set-branch`, to `branch` or, absent, back to the remote's default branch.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleSetBranch("lib", { branch: "main" }).redactedArgs
   * // => ["submodule", "set-branch", "--branch", "main", "--", "lib"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("lib", GitCommand.submoduleSetBranch()).redactedArgs
   * // => ["submodule", "set-branch", "--default", "--", "lib"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleSetBranch = submoduleSetBranch

  /**
   * Builds `git submodule absorbgitdirs`, which moves each submodule's git directory into the superproject.
   *
   * **Example** (Absorb every submodule)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleAbsorbgitdirs().redactedArgs
   * // => ["submodule", "absorbgitdirs"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleAbsorbgitdirs = submoduleAbsorbgitdirs

  /**
   * Builds `git submodule foreach <command>`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.submoduleForeach("git status").redactedArgs
   * // => ["submodule", "foreach", "git status"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("git status", GitCommand.submoduleForeach({ recursive: true, quiet: true })).redactedArgs
   * // => ["submodule", "foreach", "--quiet", "--recursive", "git status"]
   * ```
   *
   * @category constructors
   */
  static readonly submoduleForeach = submoduleForeach

  /**
   * Builds `git ls-remote <remote>`; the remote is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.lsRemote("origin", { heads: true, patterns: ["main"] }).redactedArgs
   * // => ["ls-remote", "--heads", "origin", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("origin", GitCommand.lsRemote({ tags: true })).redactedArgs
   * // => ["ls-remote", "--tags", "origin"]
   * ```
   *
   * @category constructors
   */
  static readonly lsRemote = lsRemote

  /**
   * Builds `git remote add <name> <url>`; the URL is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.remoteAdd("origin", "../r.git").redactedArgs
   * // => ["remote", "add", "origin", "../r.git"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("origin", GitCommand.remoteAdd("../r.git")).redactedArgs
   * // => ["remote", "add", "origin", "../r.git"]
   * ```
   *
   * @category constructors
   */
  static readonly remoteAdd = remoteAdd

  /**
   * Builds `git remote remove <name>`.
   *
   * **Example** (Remove a remote)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.remoteRemove("upstream").redactedArgs
   * // => ["remote", "remove", "upstream"]
   * ```
   *
   * @category constructors
   */
  static readonly remoteRemove = remoteRemove

  /**
   * Builds `git remote set-url <name> <url>`; the URL is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.remoteSetUrl("origin", "../r.git").redactedArgs
   * // => ["remote", "set-url", "origin", "../r.git"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("origin", GitCommand.remoteSetUrl("../r.git")).redactedArgs
   * // => ["remote", "set-url", "origin", "../r.git"]
   * ```
   *
   * @category constructors
   */
  static readonly remoteSetUrl = remoteSetUrl

  /**
   * Builds `git stash push`, of the paths given or everything, under `message` when one is given.
   *
   * **Example** (Stash with a message)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.stashPush({ message: "wip", includeUntracked: true }).redactedArgs
   * // => ["stash", "push", "--include-untracked", "-m", "wip"]
   * ```
   *
   * @category constructors
   */
  static readonly stashPush = stashPush

  /**
   * Builds `git stash pop`, of the newest stash or of `stash@{index}`.
   *
   * **Example** (Pop a stash by index)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.stashPop(1).redactedArgs
   * // => ["stash", "pop", "stash@{1}"]
   * ```
   *
   * @category constructors
   */
  static readonly stashPop = stashPop

  /**
   * Builds `git stash apply`, of the newest stash or of `stash@{index}`.
   *
   * **Example** (Apply the newest stash)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.stashApply().redactedArgs
   * // => ["stash", "apply"]
   * ```
   *
   * @category constructors
   */
  static readonly stashApply = stashApply

  /**
   * Builds `git stash drop`, of the newest stash or of `stash@{index}`.
   *
   * **Example** (Drop a stash by index)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.stashDrop(0).redactedArgs
   * // => ["stash", "drop", "stash@{0}"]
   * ```
   *
   * @category constructors
   */
  static readonly stashDrop = stashDrop

  /**
   * Builds the `git stash list` that prints each stash's ref, id and subject, NUL-terminated.
   *
   * **Example** (List stashes)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.stashList().redactedArgs
   * // => ["stash", "list", "-z", "--format=%gd%x1f%H%x1f%gs"]
   * ```
   *
   * @category constructors
   */
  static readonly stashList = stashList

  /**
   * Builds the `git branch --list` that prints each branch's head marker, name and id.
   *
   * **Example** (List every branch containing a commit)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.branchList({ all: true, contains: "abc123" }).redactedArgs
   * // => ["branch", "--list", "--all", "--contains", "abc123", "--format=%(HEAD)%00%(refname:short)%00%(objectname)"]
   * ```
   *
   * @category constructors
   */
  static readonly branchList = branchList

  /**
   * Builds `git tag <name>`, annotated with `message`, at `ref` or `HEAD`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.tagCreate("v1", { message: "first" }).redactedArgs
   * // => ["tag", "-m", "first", "v1"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("v1", GitCommand.tagCreate({ ref: "main", force: true })).redactedArgs
   * // => ["tag", "--force", "v1", "main"]
   * ```
   *
   * @category constructors
   */
  static readonly tagCreate = tagCreate

  /**
   * Builds `git tag --delete <name>`.
   *
   * **Example** (Delete a tag)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.tagDelete("v1").redactedArgs
   * // => ["tag", "--delete", "v1"]
   * ```
   *
   * @category constructors
   */
  static readonly tagDelete = tagDelete

  /**
   * Builds `git tag --list`, of the tags matching `pattern` or every tag.
   *
   * **Example** (List release tags)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.tagList("v*").redactedArgs
   * // => ["tag", "--list", "v*"]
   * ```
   *
   * @category constructors
   */
  static readonly tagList = tagList

  /**
   * Builds the `git for-each-ref` that prints each ref's name, id and object type.
   *
   * **Example** (List the tags)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.forEachRef(["refs/tags"]).redactedArgs
   * // => ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(objecttype)", "refs/tags"]
   * ```
   *
   * @category constructors
   */
  static readonly forEachRef = forEachRef

  /**
   * Builds `git rev-list <ref>`, up to `limit` commits, first parents only with `firstParent`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.revList("HEAD", { limit: 3 }).redactedArgs
   * // => ["rev-list", "--max-count=3", "HEAD"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("HEAD", GitCommand.revList({ firstParent: true })).redactedArgs
   * // => ["rev-list", "--first-parent", "HEAD"]
   * ```
   *
   * @category constructors
   */
  static readonly revList = revList

  /**
   * Builds `git rev-list --count`, of the commits in a range.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.revListCount("main..HEAD").redactedArgs
   * // => ["rev-list", "--count", "--end-of-options", "main..HEAD", "--"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("main..HEAD", GitCommand.revListCount({ firstParent: true })).redactedArgs
   * // => ["rev-list", "--count", "--first-parent", "--end-of-options", "main..HEAD", "--"]
   * ```
   *
   * @category constructors
   */
  static readonly revListCount = revListCount

  /**
   * Builds the `git rev-list --count` of the commits no remote branch holds.
   *
   * **Example** (Count local-only commits)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.localOnlyCommitCount().redactedArgs
   * // => ["rev-list", "--count", "--all", "--not", "--remotes", "--"]
   * ```
   *
   * @category constructors
   */
  static readonly localOnlyCommitCount = localOnlyCommitCount

  /**
   * Builds `git notes --ref=<ref> list`: each note's id and the object it annotates.
   *
   * **Example** (List notes)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.notesList("refs/notes/review").redactedArgs
   * // => ["notes", "--ref=refs/notes/review", "list"]
   * ```
   *
   * @category constructors
   */
  static readonly notesList = notesList

  /**
   * Builds `git hash-object --no-filters --stdin`, with the content on stdin: its blob id, nothing written.
   *
   * **Example** (Hash a blob)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.hashObject("hello\n").redactedArgs
   * // => ["hash-object", "--no-filters", "--stdin"]
   * ```
   *
   * @category constructors
   */
  static readonly hashObject = hashObject

  /**
   * Builds the `git fast-import` that replaces a notes ref with one reproducible commit holding exactly `notes`.
   *
   * **Details**
   *
   * The stream goes on stdin. Notes are written sorted by object, and the commit's author, committer and time come
   * from `commit`, so the same notes give the same commit id.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   * import { NoteWrite, NotesCommit } from "@beep/git/GitModels"
   *
   * const commit = NotesCommit.make({ message: "notes", name: "Bot", email: "bot@example.com", timestamp: 0 })
   * GitCommand.replaceNotes("refs/notes/review", [NoteWrite.make({ object: "abc", body: "ok" })], commit).redactedArgs
   * // => ["fast-import", "--quiet", "--force", "--done"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   * import { NotesCommit } from "@beep/git/GitModels"
   *
   * const commit = NotesCommit.make({ message: "notes", name: "Bot", email: "bot@example.com", timestamp: 0 })
   * pipe("refs/notes/review", GitCommand.replaceNotes([], commit)).redactedArgs
   * // => ["fast-import", "--quiet", "--force", "--done"]
   * ```
   *
   * @category constructors
   */
  static readonly replaceNotes = replaceNotes

  /**
   * Builds `git merge-tree --write-tree -z --name-only`: a merge computed without touching the working tree.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.mergeTree("main", "feature").redactedArgs
   * // => ["merge-tree", "--write-tree", "-z", "--name-only", "--end-of-options", "main", "feature"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("main", GitCommand.mergeTree("feature")).redactedArgs
   * // => ["merge-tree", "--write-tree", "-z", "--name-only", "--end-of-options", "main", "feature"]
   * ```
   *
   * @category constructors
   */
  static readonly mergeTree = mergeTree

  /**
   * Builds the `git for-each-ref` that prints a local branch's ref and its upstream.
   *
   * **Example** (Ask for a branch's upstream)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.upstream("main").redactedArgs
   * // => ["for-each-ref", "--format=%(refname)%00%(upstream)", "--end-of-options", "refs/heads/main"]
   * ```
   *
   * @category constructors
   */
  static readonly upstream = upstream

  /**
   * Builds `git check-ref-format <ref>`, which exits 0 when the name is a valid ref name.
   *
   * **Example** (Check a ref name)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.checkRefFormat("refs/heads/main").redactedArgs
   * // => ["check-ref-format", "refs/heads/main"]
   * ```
   *
   * @category constructors
   */
  static readonly checkRefFormat = checkRefFormat

  /**
   * Builds `git update-ref`: creates a ref only where none exists, or deletes it only while it holds an object.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.updateRef("refs/heads/topic", { create: "abc" }).redactedArgs
   * // => ["update-ref", "--end-of-options", "refs/heads/topic", "abc", ""]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("refs/heads/topic", GitCommand.updateRef({ delete: "abc" })).redactedArgs
   * // => ["update-ref", "-d", "--end-of-options", "refs/heads/topic", "abc"]
   * ```
   *
   * @category constructors
   */
  static readonly updateRef = updateRef

  /**
   * Builds `git commit -m <message>`, with the switches asked for.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.commit("fix: typo", { all: true }).redactedArgs
   * // => ["commit", "--all", "-m", "fix: typo"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("wip", GitCommand.commit({ allowEmpty: true, author: "Ada <ada@example.com>" })).redactedArgs
   * // => ["commit", "--allow-empty", "--author=Ada <ada@example.com>", "-m", "wip"]
   * ```
   *
   * @category constructors
   */
  static readonly commit = commit

  /**
   * Builds `git push <remote>`; the remote is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.push("origin", { refspec: "main", setUpstream: true }).redactedArgs
   * // => ["push", "--set-upstream", "origin", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("origin", GitCommand.push({ forceWithLease: true })).redactedArgs
   * // => ["push", "--force-with-lease", "origin"]
   * ```
   *
   * @category constructors
   */
  static readonly push = push

  /**
   * Builds `git pull <remote>`; the remote is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.pull("origin", { ref: "main", ffOnly: true }).redactedArgs
   * // => ["pull", "--ff-only", "origin", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("origin", GitCommand.pull({ rebase: true })).redactedArgs
   * // => ["pull", "--rebase", "origin"]
   * ```
   *
   * @category constructors
   */
  static readonly pull = pull

  /**
   * Builds `git config --list -z`, of one file or scope when asked.
   *
   * **Example** (List a file's entries)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configList({ file: ".gitmodules" }).redactedArgs
   * // => ["config", "-f", ".gitmodules", "--list", "-z"]
   * ```
   *
   * @category constructors
   */
  static readonly configList = configList

  /**
   * Builds `git config --get-all -z <key>`: every value of a multi-valued key.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configGetAll("remote.origin.fetch").redactedArgs
   * // => ["config", "--get-all", "-z", "remote.origin.fetch"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("submodule.lib.url", GitCommand.configGetAll({ file: ".gitmodules" })).redactedArgs
   * // => ["config", "-f", ".gitmodules", "--get-all", "-z", "submodule.lib.url"]
   * ```
   *
   * @category constructors
   */
  static readonly configGetAll = configGetAll

  /**
   * Builds `git config --unset`, or `--unset-all` with `all`; a given value is a sensitive positional.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configUnset("user.name").redactedArgs
   * // => ["config", "--unset", "user.name"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("remote.origin.fetch", GitCommand.configUnset({ all: true, value: "+refs/*" })).redactedArgs
   * // => ["config", "--unset-all", "--fixed-value", "remote.origin.fetch", "<redacted>"]
   * ```
   *
   * @category constructors
   */
  static readonly configUnset = configUnset

  /**
   * Builds `git config --remove-section <section>`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configRemoveSection("submodule.lib").redactedArgs
   * // => ["config", "--remove-section", "submodule.lib"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("submodule.lib", GitCommand.configRemoveSection({ file: ".gitmodules" })).redactedArgs
   * // => ["config", "-f", ".gitmodules", "--remove-section", "submodule.lib"]
   * ```
   *
   * @category constructors
   */
  static readonly configRemoveSection = configRemoveSection

  /**
   * Builds `git config --rename-section <old> <new>`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.configRenameSection("submodule.lib", { newName: "submodule.library" }).redactedArgs
   * // => ["config", "--rename-section", "submodule.lib", "submodule.library"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("submodule.lib", GitCommand.configRenameSection({ newName: "submodule.x", file: ".gitmodules" })).redactedArgs
   * // => ["config", "-f", ".gitmodules", "--rename-section", "submodule.lib", "submodule.x"]
   * ```
   *
   * @category constructors
   */
  static readonly configRenameSection = configRenameSection

  /**
   * Builds `git rm -- <paths>`, with the switches asked for.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.rm(["a.ts"], { cached: true }).redactedArgs
   * // => ["rm", "--cached", "--", "a.ts"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe(["dir"], GitCommand.rm({ recursive: true, force: true })).redactedArgs
   * // => ["rm", "-r", "--force", "--", "dir"]
   * ```
   *
   * @category constructors
   */
  static readonly rm = rm

  /**
   * Builds `git mv -- <source> <destination>`, overwriting with `force`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.mv("a.ts", { destination: "b.ts" }).redactedArgs
   * // => ["mv", "--", "a.ts", "b.ts"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("a.ts", GitCommand.mv({ destination: "b.ts", force: true })).redactedArgs
   * // => ["mv", "--force", "--", "a.ts", "b.ts"]
   * ```
   *
   * @category constructors
   */
  static readonly mv = mv

  /**
   * Builds `git check-ignore -z --stdin`, with the paths on stdin, NUL-terminated: those git ignores come back.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.checkIgnore(["dist/a.js"]).redactedArgs
   * // => ["check-ignore", "-z", "--stdin"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe(["dist/a.js"], GitCommand.checkIgnore({ noIndex: true })).redactedArgs
   * // => ["check-ignore", "--no-index", "-z", "--stdin"]
   * ```
   *
   * @category constructors
   */
  static readonly checkIgnore = checkIgnore

  /**
   * Builds `git worktree add <path>`, with the switches asked for.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.worktreeAdd("../wt", { newBranch: "topic", ref: "main" }).redactedArgs
   * // => ["worktree", "add", "-b", "topic", "../wt", "main"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("../wt", GitCommand.worktreeAdd({ detach: true })).redactedArgs
   * // => ["worktree", "add", "--detach", "../wt"]
   * ```
   *
   * @category constructors
   */
  static readonly worktreeAdd = worktreeAdd

  /**
   * Builds `git worktree list --porcelain -z`.
   *
   * **Example** (List worktrees)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.worktreeList().redactedArgs
   * // => ["worktree", "list", "--porcelain", "-z"]
   * ```
   *
   * @category constructors
   */
  static readonly worktreeList = worktreeList

  /**
   * Builds `git worktree remove <path>`, forced with `force`.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.worktreeRemove("../wt").redactedArgs
   * // => ["worktree", "remove", "../wt"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("../wt", GitCommand.worktreeRemove({ force: true })).redactedArgs
   * // => ["worktree", "remove", "--force", "../wt"]
   * ```
   *
   * @category constructors
   */
  static readonly worktreeRemove = worktreeRemove

  /**
   * Builds `git worktree prune`, which drops the records of worktrees that are gone.
   *
   * **Example** (Prune worktrees)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.worktreePrune().redactedArgs
   * // => ["worktree", "prune"]
   * ```
   *
   * @category constructors
   */
  static readonly worktreePrune = worktreePrune

  /**
   * Builds `git worktree lock <path>`, with a reason when one is given.
   *
   * **Example** (Data-first)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.worktreeLock("../wt").redactedArgs
   * // => ["worktree", "lock", "../wt"]
   * ```
   *
   * **Example** (Data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * pipe("../wt", GitCommand.worktreeLock({ reason: "on a removable disk" })).redactedArgs
   * // => ["worktree", "lock", "--reason", "on a removable disk", "../wt"]
   * ```
   *
   * @category constructors
   */
  static readonly worktreeLock = worktreeLock

  /**
   * Builds `git worktree unlock <path>`.
   *
   * **Example** (Unlock a worktree)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.worktreeUnlock("../wt").redactedArgs
   * // => ["worktree", "unlock", "../wt"]
   * ```
   *
   * @category constructors
   */
  static readonly worktreeUnlock = worktreeUnlock

  /**
   * Builds `git ls-files --stage -z`: each index entry's mode, id, stage and path.
   *
   * **Example** (List the index under a path)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.lsFiles(["src"]).redactedArgs
   * // => ["ls-files", "--stage", "-z", "--", "src"]
   * ```
   *
   * @category constructors
   */
  static readonly lsFiles = lsFiles

  /**
   * Builds a `git diff` that writes a patch: no colour, no external diff, against a range, the index or two files.
   *
   * **Example** (Write the staged patch)
   *
   * ```ts
   * import { GitCommand } from "@beep/git/GitCommand"
   *
   * GitCommand.diffPatch({ cached: true, unified: 0 }).redactedArgs
   * // => ["diff", "--no-color", "--no-ext-diff", "--unified=0", "--cached", "--"]
   * ```
   *
   * @category constructors
   */
  static readonly diffPatch = diffPatch
}
