/**
 * Publishes a package's checked documentation changes on its own branch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { GitHub } from "../Pr/GitHub.service.ts"
import { openPr, openRequest, outcomeLines } from "../Pr/Pr.task.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"
import type { DocExtractor, DocPackage } from "./DocExtract.service.ts"
import { stalePackage } from "./DocStale.task.ts"

type PublicationServices = Repo | FileSystem.FileSystem | DocExtractor | GitHub | SessionSources

const checked = Effect.fn("Docs.loopProcess")(function* (call: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly env?: Readonly<Record<string, string>>
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(call.command, call.args, call.env === undefined ? undefined : { env: call.env })
  if (answer.code !== 0)
    return yield* RepoError.make({
      path: call.command,
      message: Str.trim(answer.stderr || answer.stdout || `Command exited ${answer.code}`)
    })
  return answer.stdout
})
const git = (args: ReadonlyArray<string>) => checked({ command: "git", args })
const head = git(["rev-parse", "--verify", "HEAD"]).pipe(Effect.map(Str.trim))

/**
 * Checks that review starts from a clean copy of the local main tracking ref.
 *
 * @category programs
 */
export const docLoopBase = Effect.fn("Docs.loopBase")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const state = yield* git(["status", "--porcelain=v1", "--untracked-files=all"])
  if (Str.isNonEmpty(state))
    return yield* RepoError.make({ path: "docs loop", message: "Start the loop in a clean dedicated checkout" })
  const current = yield* head
  const base = yield* git(["rev-parse", "--verify", "refs/remotes/origin/main"]).pipe(Effect.map(Str.trim))
  if (current !== base)
    return yield* RepoError.make({ path: "docs loop", message: "Start the package review at origin/main" })
  return current
})

const branchFor = (input: { readonly dir: string; readonly base: string }) => {
  const part = Str.replace(/[^a-z0-9]+/gi, "-")(input.dir)
  return `docs/loop-${part}-${Str.slice(0, 12)(input.base)}`
}

/**
 * Starts a branch on the exact tree reviewed before any calculated changes are written.
 *
 * @category programs
 */
export const startDocLoopBranch = Effect.fn("Docs.startLoopBranch")(function* (input: {
  readonly dir: string
  readonly base: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const current = yield* docLoopBase()
  if (current !== input.base)
    return yield* RepoError.make({ path: input.dir, message: "Main changed during the documentation review" })
  const branch = branchFor(input)
  yield* git(["switch", "--create", branch, input.base])
  return branch
})

const $I = $RepoCliId.create("DocLoopPublication.task")

class ReviewFile extends S.Opaque<ReviewFile, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.annotateKey({ description: "The worktree-relative package path" }),
    before: S.NullOr(S.String).annotateKey({ description: "Original text, or null for a new file" }),
    content: S.String.annotateKey({ description: "The exact checked text" }),
    mode: S.Int.annotateKey({ description: "The Git file mode" })
  }).pipe($I.annoteSchema("ReviewFile", { description: "An exact source or ledger update to publish" }))
) {}

class ReviewReceipt extends S.Opaque<ReviewReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.NonEmptyString.annotateKey({ description: "The reviewed package directory" }),
    base: S.String.check(S.isPattern(/^[a-f0-9]{40,64}$/)).annotateKey({ description: "The original parent commit" }),
    branch: S.NonEmptyString.annotateKey({ description: "The branch owned by this review" }),
    files: S.Array(ReviewFile).annotateKey({ description: "The expected updates at the current phase" }),
    reviewed: S.Array(S.String).annotateKey({ description: "The export IDs cleared by the review" }),
    ledgerBefore: S.String.annotateKey({ description: "The fingerprint ledger read at the reviewed base" }),
    planned: S.Boolean.annotateKey({ description: "Whether the final fingerprint ledger has been calculated" }),
    title: S.NonEmptyString.annotateKey({ description: "The commit and pull request title" }),
    body: S.NonEmptyString.annotateKey({ description: "The original review and verdicts" })
  }).pipe($I.annoteSchema("ReviewReceipt", { description: "The local evidence needed to resume a package review" }))
) {}

const receiptJson = S.fromJsonString(ReviewReceipt)
const receiptPath = git(["rev-parse", "--absolute-git-dir"]).pipe(
  Effect.map((dir) => `${Str.trim(dir)}/beep-doc-review.json`)
)
const branchName = git(["symbolic-ref", "--short", "HEAD"]).pipe(Effect.map(Str.trim))
const pathsFrom = (output: string) => A.filter(Str.split("\0")(output), Str.isNonEmpty)
const changedFiles = Effect.fn("Docs.loopChangedFiles")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const tracked = yield* git(["diff", "--name-only", "--no-renames", "-z", "HEAD", "--"])
  const untracked = yield* git(["ls-files", "--others", "--exclude-standard", "-z", "--"])
  return A.dedupe(pathsFrom(tracked + untracked))
})

/**
 * Refuses worktree paths whose file or any ancestor is a symlink or has the wrong filesystem type.
 *
 * @category programs
 */
export const checkDocLoopWrites = Effect.fn("Docs.checkLoopWrites")(function* (input: {
  readonly dir: string
  readonly files: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const repo = yield* Repo
  for (const file of input.files) {
    if (!Str.startsWith(`${input.dir}/`)(file) || repo.normalize(file) !== file)
      return yield* RepoError.make({ path: file, message: "A documentation write must be inside the reviewed package" })
    let path = repo.join(repo.root, file)
    let expected: FileSystem.File.Type = "File"
    while (path !== repo.root) {
      const type = yield* fs.lstat(path).pipe(
        Effect.matchEffect({
          onSuccess: (info) => Effect.succeedSome(info.type),
          onFailure: (error) =>
            error.reason._tag === "NotFound"
              ? Effect.succeedNone
              : Effect.fail(RepoError.make({ path, message: error.message }))
        })
      )
      if (O.exists(type, (actual) => actual !== expected))
        return yield* RepoError.make({ path, message: "A documentation write must use a regular worktree path" })
      path = repo.dirname(path)
      expected = "Directory"
    }
  }
})

const contentAt = Effect.fn("Docs.loopContentAt")(function* (
  relative: string
): Effect.fn.Return<
  { readonly content: string | null; readonly mode: number },
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const file = repo.join(repo.root, relative)
  const exists = yield* repo.exists(file)
  if (!exists) return { content: null, mode: 100644 }
  const info = yield* fs
    .lstat(file)
    .pipe(Effect.mapError((error) => RepoError.make({ path: relative, message: error.message })))
  if (info.type !== "File")
    return yield* RepoError.make({ path: relative, message: "Expected a regular worktree file" })
  const content = yield* repo.text(file)
  return { content, mode: gitMode(info.mode) }
})

const putReceipt = Effect.fn("Docs.putLoopReceipt")(function* (input: {
  readonly path: string
  readonly receipt: ReviewReceipt
  readonly first: boolean
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const { path, receipt, first } = input
  const refuse = (error: { readonly message: string }) => RepoError.make({ path, message: error.message })
  const encoded = yield* S.encodeEffect(receiptJson)(receipt).pipe(Effect.mapError(refuse))
  yield* Effect.scoped(
    Effect.gen(function* () {
      const temp = yield* fs.makeTempFileScoped({ directory: repo.dirname(path), prefix: "beep-doc-review-" })
      yield* repo.write(temp, encoded)
      if (first) yield* fs.link(temp, path)
      else yield* fs.rename(temp, path)
    })
  ).pipe(Effect.mapError(refuse))
})

const gitMode = (mode: number) => ((mode & 0o100) === 0 ? 100644 : 100755)

const samePaths = (input: { readonly expected: ReadonlyArray<string>; readonly actual: ReadonlyArray<string> }) =>
  input.expected.length === input.actual.length && A.every(input.actual, (file) => A.contains(input.expected, file))

const savedWorktree = Effect.fn("Docs.savedLoopWorktree")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly applying: boolean
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const { receipt, applying } = input
  const { dir, files, branch, base } = receipt
  const refuse = (message: string) => RepoError.make({ path: branch, message })
  const current = yield* head
  const actualBranch = yield* branchName
  const actualFiles = yield* changedFiles()
  const names = A.map(files, (row) => row.file)
  if (
    current !== base ||
    actualBranch !== branch ||
    (applying
      ? !A.every(actualFiles, (file) => A.contains(names, file))
      : !samePaths({ expected: names, actual: actualFiles }))
  )
    return yield* refuse("The checked-out branch or changed paths differ from the saved review")
  yield* checkDocLoopWrites({ dir, files: names })
  const staged = yield* git(["diff", "--cached", "--name-only", "--no-renames", "-z", "--"])
  const stagedPaths = pathsFrom(staged)
  if (!A.every(stagedPaths, (file) => A.contains(names, file)))
    return yield* refuse("The index contains paths outside the saved review")
  for (const row of files) {
    const path = yield* contentAt(row.file)
    if (path.mode !== row.mode || (path.content !== row.content && !(applying && path.content === row.before)))
      return yield* refuse(`Restore ${row.file} to its exact reviewed content before resuming`)
    if (A.contains(stagedPaths, row.file)) {
      const stagedContent = yield* git(["show", `:${row.file}`])
      const stagedEntry = yield* git(["--literal-pathspecs", "ls-files", "--stage", "--", row.file])
      if (stagedContent !== row.content || !Str.startsWith(`${row.mode} `)(stagedEntry))
        return yield* refuse(`The index version of ${row.file} differs from the saved review`)
    }
  }
})

const applyFile = Effect.fn("Docs.applyLoopFile")(function* (input: {
  readonly dir: string
  readonly update: ReviewFile
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const { dir, update } = input
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = repo.join(repo.root, update.file)
  const check = checkDocLoopWrites({ dir, files: [update.file] })
  const verify = Effect.gen(function* () {
    yield* check
    const current = yield* contentAt(update.file)
    if (current.mode !== update.mode || (current.content !== update.before && current.content !== update.content))
      return yield* RepoError.make({ path, message: "The file changed during application of its saved review" })
    return current
  })
  const current = yield* verify
  if (current.content === update.content) return
  yield* Effect.scoped(
    Effect.gen(function* () {
      const directory = repo.dirname(path)
      yield* fs.makeDirectory(directory, { recursive: true })
      const temp = yield* fs.makeTempFileScoped({ directory, prefix: ".beep-doc-review-" })
      yield* repo.write(temp, update.content)
      const fresh = yield* verify
      if (fresh.content === update.content) return
      const mode = fresh.content === null ? 0o644 : (yield* fs.lstat(path)).mode & 0o777
      yield* fs.chmod(temp, mode)
      yield* fs.rename(temp, path)
    })
  ).pipe(
    Effect.mapError((error) => (error._tag === "RepoError" ? error : RepoError.make({ path, message: error.message })))
  )
})

const applyReview = Effect.fn("Docs.applyLoopReview")(function* (
  receipt: ReviewReceipt
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  yield* savedWorktree({ receipt, applying: true })
  for (const update of receipt.files) yield* applyFile({ dir: receipt.dir, update })
  yield* savedWorktree({ receipt, applying: false })
})

const planLedger = Effect.fn("Docs.planLoopLedger")(function* (input: {
  readonly pkg: DocPackage
  readonly receipt: ReviewReceipt
  readonly path: string
}): Effect.fn.Return<ReviewReceipt, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const { pkg, receipt, path } = input
  const file = `${pkg.dir}/ledgers/docs-reviewed.json`
  yield* checkDocLoopWrites({ dir: pkg.dir, files: [file] })
  const original = yield* contentAt(file)
  yield* assertBaseMode({ base: receipt.base, file, mode: original.mode, isNew: false })
  const refuse = () => RepoError.make({ path: file, message: "The fingerprint ledger changed during the review" })
  if (original.content !== receipt.ledgerBefore) return yield* refuse()
  const planned = yield* stalePackage({ pkg, seed: false, write: false, preview: true, reviewed: receipt.reviewed })
  yield* savedWorktree({ receipt, applying: false })
  const current = yield* contentAt(file)
  if (
    planned.missing ||
    current.content !== receipt.ledgerBefore ||
    O.exists(planned.update, (update) => update.before !== receipt.ledgerBefore)
  )
    return yield* refuse()
  const files = O.match(planned.update, {
    onNone: () => receipt.files,
    onSome: (update) =>
      A.append(
        receipt.files,
        ReviewFile.make({
          file,
          before: update.before,
          content: update.after,
          mode: original.mode
        })
      )
  })
  const checkpoint = ReviewReceipt.make({ ...receipt, files, planned: true })
  yield* putReceipt({ path, receipt: checkpoint, first: false })
  return checkpoint
})

const assertBaseMode = Effect.fn("Docs.loopBaseMode")(function* (input: {
  readonly base: string
  readonly file: string
  readonly mode: number
  readonly isNew: boolean
}): Effect.fn.Return<void, RepoError, Repo> {
  const { base, file, mode, isNew } = input
  const tree = yield* git(["--literal-pathspecs", "ls-tree", base, "--", file])
  if (isNew ? Str.isNonEmpty(tree) || mode !== 100644 : !Str.startsWith(`${mode} blob `)(tree))
    return yield* RepoError.make({ path: file, message: "The file mode differs from the review's pinned base" })
})

const confirmedCommit = Effect.fn("Docs.confirmLoopCommit")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly commit: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const { receipt, commit } = input
  const refuse = (message: string) => RepoError.make({ path: receipt.branch, message })
  const current = yield* head
  const branch = yield* branchName
  const dirty = yield* changedFiles()
  const parents = yield* git(["rev-list", "--parents", "--max-count=1", commit]).pipe(Effect.map(Str.trim))
  const title = yield* git(["show", "-s", "--format=%s", commit]).pipe(Effect.map(Str.trim))
  if (
    branch !== receipt.branch ||
    commit !== current ||
    A.isReadonlyArrayNonEmpty(dirty) ||
    parents !== `${commit} ${receipt.base}` ||
    title !== receipt.title
  )
    return yield* refuse("The branch must hold exactly its saved review commit with a clean worktree")
  const committed = yield* git(["diff", "--name-only", "--no-renames", "-z", receipt.base, commit, "--"])
  if (!samePaths({ expected: A.map(receipt.files, (row) => row.file), actual: pathsFrom(committed) }))
    return yield* refuse("The committed paths do not match the saved review")
  for (const row of receipt.files) {
    const text = yield* git(["show", `${commit}:${row.file}`])
    const entry = yield* git(["--literal-pathspecs", "ls-tree", commit, "--", row.file])
    if (text !== row.content || !Str.startsWith(`${row.mode} blob `)(entry))
      return yield* refuse(`The new commit has unexpected content or file mode in ${row.file}`)
  }
})

const publishSaved = Effect.fn("Docs.continueLoopPublication")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly path: string
  readonly pkg: DocPackage
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
  const { path, pkg } = input
  let receipt = input.receipt
  const repo = yield* Repo
  const github = yield* GitHub
  const refuse = (message: string) => RepoError.make({ path: receipt.branch, message })
  const branch = yield* branchName
  if (branch !== receipt.branch || receipt.branch !== branchFor(receipt))
    return yield* refuse(`Switch to ${receipt.branch} in this worktree to resume its saved review`)
  const current = yield* head
  if (current === receipt.base) {
    yield* applyReview(receipt)
    if (!receipt.planned) {
      receipt = yield* planLedger({ pkg, receipt, path })
      yield* applyReview(receipt)
    }
    if (A.isReadonlyArrayEmpty(receipt.files)) {
      yield* repo.remove(path)
      return [`${pkg.name}: review left no changes to publish.`]
    }
    const checkedChanges = yield* checked({ command: "bun", args: ["run", "check:changed"] })
    yield* Console.log(checkedChanges)
    yield* savedWorktree({ receipt, applying: false })
    const hook = yield* git(["hook", "list", "pre-push"]).pipe(Effect.map(Str.trim))
    if (Str.isEmpty(hook)) return yield* refuse("Install the pre-push publication hook with bun install")
    const files = A.map(receipt.files, (row) => row.file)
    yield* git(["--literal-pathspecs", "add", "--", ...files])
    yield* git(["--literal-pathspecs", "commit", "--only", "-m", receipt.title, "--", ...files])
  }
  if (!receipt.planned) return yield* refuse("The branch advanced before its saved review was applied")
  const commit = yield* head
  yield* confirmedCommit({ receipt, commit })
  const ref = `refs/heads/${receipt.branch}`
  const remote = yield* git(["ls-remote", "--refs", "origin", ref]).pipe(Effect.map(Str.trim))
  if (Str.isEmpty(remote)) {
    const hook = yield* git(["hook", "list", "pre-push"]).pipe(Effect.map(Str.trim))
    if (Str.isEmpty(hook)) return yield* refuse("Install the pre-push publication hook with bun install")
    yield* checked({
      command: "git",
      args: ["push", "--set-upstream", "origin", `${commit}:${ref}`],
      env: { LEFTHOOK: "1" }
    })
  } else if (remote !== `${commit}\t${ref}`) {
    return yield* refuse("Origin holds a different commit for this review branch")
  }

  yield* confirmedCommit({ receipt, commit })
  const previous = yield* github.latestForBranch(receipt.branch)
  const open = O.isSome(previous) ? yield* github.openFor(receipt.branch) : O.none()
  if (O.isSome(previous) && (O.isNone(open) || open.value.number !== previous.value.number)) {
    yield* repo.remove(path)
    return [`The package review already has a pull request at ${previous.value.url.href}.`]
  }
  yield* confirmedCommit({ receipt, commit })
  const fs = yield* FileSystem.FileSystem
  const result = yield* Effect.scoped(
    Effect.gen(function* () {
      const tmp = yield* fs.makeTempFileScoped({ prefix: "beep-doc-loop-" })
      yield* repo.write(tmp, receipt.body)
      yield* confirmedCommit({ receipt, commit })
      return yield* openPr(
        openRequest({
          title: O.some(receipt.title),
          bodyFile: O.some(tmp),
          base: "main",
          draft: false,
          sweep: false,
          revert: false
        })
      )
    })
  ).pipe(Effect.mapError((error) => (error._tag === "RepoError" ? error : refuse(error.message))))
  yield* repo.remove(path)
  return outcomeLines(result)
})

const continuePublication = Effect.fn("Docs.lockLoopPublication")(function* (
  input: Parameters<typeof publishSaved>[0]
): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
  const fs = yield* FileSystem.FileSystem
  const lock = `${input.path}.lock`
  return yield* Effect.acquireUseRelease(
    fs.makeDirectory(lock).pipe(
      Effect.mapError((error) =>
        RepoError.make({
          path: lock,
          message: `Could not reserve publication in this worktree: ${error.message}`
        })
      )
    ),
    Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
      const repo = yield* Repo
      if (!(yield* repo.exists(input.path))) return ["The saved review was finished by another run."]
      const raw = yield* repo.text(input.path)
      const receipt = yield* S.decodeEffect(receiptJson)(raw).pipe(
        Effect.mapError((error) => RepoError.make({ path: input.path, message: error.message }))
      )
      if (receipt.branch !== input.receipt.branch || receipt.base !== input.receipt.base)
        return yield* RepoError.make({ path: input.path, message: "The worktree's saved review changed" })
      return yield* publishSaved({ ...input, receipt })
    }),
    () => fs.remove(lock).pipe(Effect.ignore({ log: "Warn" }))
  )
})

/**
 * Resumes a recorded publication from this worktree before the command reads the review queue.
 *
 * @category programs
 */
export const resumeDocLoop = Effect.fn("Docs.resumeLoop")(function* (input: {
  readonly pkg: DocPackage
  readonly allowed: ReadonlyArray<string>
}): Effect.fn.Return<O.Option<ReadonlyArray<string>>, RepoError, PublicationServices> {
  const repo = yield* Repo
  const path = yield* receiptPath
  if (!(yield* repo.exists(path))) return O.none()
  const raw = yield* repo.text(path)
  const receipt = yield* S.decodeEffect(receiptJson)(raw).pipe(
    Effect.mapError((error) => RepoError.make({ path, message: error.message }))
  )
  if (
    receipt.dir !== input.pkg.dir ||
    !A.every(receipt.files, (row) => A.contains(input.allowed, row.file)) ||
    A.dedupe(A.map(receipt.files, (row) => row.file)).length !== receipt.files.length
  )
    return yield* RepoError.make({
      path,
      message: `This worktree has a saved review for ${receipt.dir} on ${receipt.branch}`
    })
  const lines = yield* continuePublication({ receipt, path, pkg: input.pkg })
  return O.some(lines)
})

/**
 * Saves the exact reviewed scope before checking, committing, pushing or opening its pull request.
 *
 * @category programs
 */
export const publishDocLoop = Effect.fn("Docs.publishLoop")(function* (input: {
  readonly pkg: DocPackage
  readonly branch: string
  readonly base: string
  readonly edits: ReadonlyArray<{ readonly file: string; readonly before: string | null; readonly content: string }>
  readonly reviewed: ReadonlyArray<string>
  readonly ledgerBefore: string
  readonly title: string
  readonly body: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
  const { pkg, branch, base, edits, reviewed, ledgerBefore, title, body } = input
  const path = yield* receiptPath
  const refuse = (message: string) => RepoError.make({ path, message })
  const dir = pkg.dir
  if (branch !== branchFor({ dir, base })) return yield* refuse("The saved review must belong to its own branch")
  yield* checkDocLoopWrites({ dir, files: A.map(edits, (edit) => edit.file) })
  const files = yield* Effect.forEach(
    edits,
    Effect.fnUntraced(function* (edit): Effect.fn.Return<ReviewFile, RepoError, Repo | FileSystem.FileSystem> {
      const original = yield* contentAt(edit.file)
      yield* assertBaseMode({ base, file: edit.file, mode: original.mode, isNew: edit.before === null })
      if (original.content !== edit.before) return yield* refuse(`${edit.file} changed since review`)
      return ReviewFile.make({ ...edit, mode: original.mode })
    }),
    { concurrency: 8 }
  )
  const receipt = ReviewReceipt.make({ dir, branch, base, files, reviewed, ledgerBefore, title, body, planned: false })
  yield* savedWorktree({ receipt, applying: true })
  yield* putReceipt({ path, receipt, first: true })
  return yield* continuePublication({ receipt, path, pkg })
})
