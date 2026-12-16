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
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { hasGitHook } from "../../internal/gitHooks.ts"
import { $I } from "../../internal/identity.ts"
import { GitHub } from "../Pr/GitHub.service.ts"
import { openPr, openRequest, outcomeLines } from "../Pr/Pr.task.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"
import type { DocExtractor, DocPackage } from "./DocExtract.service.ts"
import {
  categoryLedgerFile,
  categoryReviewTargets,
  encodeCategoryLedger,
  readCategoryLedger
} from "./DocLoopCategories.task.ts"
import { stalePackage } from "./DocStale.task.ts"

type PublicationServices =
  | Repo
  | FileSystem.FileSystem
  | DocExtractor
  | GitHub
  | SessionSources
  | ChildProcessSpawner.ChildProcessSpawner

const checked = Effect.fn("Docs.loopProcess")(function* (call: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly env?: R.ReadonlyRecord<string, string>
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
 * Whether a worktree-relative file falls inside the package's selected `--under` paths (or anywhere when none is
 * given).
 *
 * @category predicates
 */
export const matchesUnder = (input: {
  readonly pkg: DocPackage
  readonly under: ReadonlyArray<string>
  readonly file: string
}): boolean =>
  A.isReadonlyArrayEmpty(input.under) ||
  A.some(input.under, (prefix) => {
    const full = `${input.pkg.dir}/${prefix}`
    return input.file === full || Str.startsWith(`${full}/`)(input.file)
  })

/**
 * Pins the clean checkout used for review. Automatic publication starts at the local main tracking ref.
 *
 * @category programs
 */
export const docLoopBase = Effect.fn("Docs.loopBase")(function* ({
  applyOnly
}: {
  readonly applyOnly: boolean
}): Effect.fn.Return<string, RepoError, Repo> {
  const state = yield* git(["status", "--porcelain=v1", "--untracked-files=all"])
  if (Str.isNonEmpty(state))
    return yield* RepoError.make({ path: "docs loop", message: "Start the loop in a clean dedicated checkout" })
  const current = yield* head
  if (applyOnly) return current
  const base = yield* git(["rev-parse", "--verify", "refs/remotes/origin/main"]).pipe(Effect.map(Str.trim))
  if (current !== base)
    return yield* RepoError.make({ path: "docs loop", message: "Start the package review at origin/main" })
  return current
})

const branchFor = (input: { readonly dir: string; readonly base: string; readonly publicationId: string }) => {
  const part = Str.replace(/[^a-z0-9]+/gi, "-")(input.dir)
  return `docs/loop-${part}-${Str.slice(0, 12)(input.base)}-${Str.slice(0, 12)(input.publicationId)}`
}

const checkoutName = git(["rev-parse", "--symbolic-full-name", "HEAD"]).pipe(Effect.map(Str.trim))

/** Switch to the review's reserved branch, made at its base when it does not exist, refused when it moved. */
const switchToReserved = Effect.fnUntraced(function* ({
  receipt,
  ref
}: {
  readonly receipt: ReviewReceipt
  readonly ref: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const found = yield* repo.run("git", ["show-ref", "--verify", "--hash", ref])
  if (found.code === 0 && Str.trim(found.stdout) !== receipt.base)
    return yield* RepoError.make({ path: receipt.branch, message: "The reserved review branch moved from its parent" })
  if (found.code === 0) return yield* git(["switch", receipt.branch]).pipe(Effect.asVoid)
  const verify = yield* repo.run("git", ["show-ref", "--verify", "--quiet", ref])
  if (verify.code !== 1)
    return yield* RepoError.make({ path: receipt.branch, message: "Cannot verify the reserved branch name" })
  yield* git(["switch", "--create", receipt.branch, receipt.base])
})

const reviewBranch = Effect.fn("Docs.reviewBranch")(function* (
  receipt: ReviewReceipt
): Effect.fn.Return<void, RepoError, Repo> {
  const branch = yield* checkoutName
  const ref = `refs/heads/${receipt.branch}`
  if (branch === ref) return
  const current = yield* head
  const dirty = yield* changedFiles()
  if (branch !== receipt.startedAt || current !== receipt.base || A.isReadonlyArrayNonEmpty(dirty))
    return yield* RepoError.make({
      path: receipt.branch,
      message: "Resume from the original clean checkout or the saved documentation branch"
    })
  yield* switchToReserved({ receipt, ref })
})

class ReviewFile extends S.Opaque<ReviewFile, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.annotateKey({ description: "The worktree-relative package path" }),
    before: S.NullOr(S.String).annotateKey({ description: "Original text, or null for a new file" }),
    content: S.String.annotateKey({ description: "The exact checked text" }),
    mode: S.Int.annotateKey({ description: "The Git file mode" })
  }).pipe($I.annotate("ReviewFile", { description: "An exact source or ledger update to publish" }))
) {}

class ReviewReceipt extends S.Opaque<ReviewReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.NonEmptyString.annotateKey({ description: "The reviewed package directory" }),
    base: S.String.check(S.isPattern(/^[a-f0-9]{40,64}$/)).annotateKey({ description: "The original parent commit" }),
    publicationId: S.String.check(S.isPattern(/^[a-f0-9]{32}$/)).annotateKey({
      description: "Random ownership of branch and temporary files"
    }),
    startedAt: S.NonEmptyString.annotateKey({ description: "The original branch ref or detached HEAD" }),
    branch: S.NonEmptyString.annotateKey({ description: "The branch owned by this review" }),
    applyOnly: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the reviewed edits stay in the original checkout" }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    writtenCategories: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the review includes unchanged written categories" }),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    under: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({
        description: "Package-relative source paths this review is limited to; empty means the whole package"
      }),
      S.withDecodingDefaultKey(Effect.succeed(A.empty<string>()))
    ),
    files: S.Array(ReviewFile).annotateKey({ description: "The expected updates at the current phase" }),
    reviewed: S.Array(S.String).annotateKey({ description: "The export IDs cleared by the review" }),
    ledgerBefore: S.String.annotateKey({ description: "The fingerprint ledger read at the reviewed base" }),
    planned: S.Boolean.annotateKey({ description: "Whether the final fingerprint ledger has been calculated" }),
    title: S.NonEmptyString.annotateKey({ description: "The commit and pull request title" }),
    body: S.NonEmptyString.annotateKey({ description: "The original review and verdicts" })
  }).pipe(
    S.encodeKeys({ publicationId: "token" }),
    $I.annotate("ReviewReceipt", { description: "The local evidence needed to resume a package review" })
  )
) {}

const receiptJson = S.fromJsonString(ReviewReceipt).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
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
        Effect.map((info) => O.some(info.type)),
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
        Effect.mapError((error) => RepoError.make({ path, message: error.message }))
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
  const info = yield* fs.lstat(file).pipe(Effect.mapError(RepoError.fromPathError(relative)))
  if (!FileType.is.File(info.type))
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
  const encoded = yield* receiptJson.encodeEffect(receipt).pipe(Effect.mapError(RepoError.fromPathError(path)))
  yield* Effect.scoped(
    Effect.gen(function* () {
      const temp = yield* fs.makeTempFileScoped({ directory: repo.dirname(path), prefix: "beep-doc-review-" })
      yield* repo.write(temp, encoded)
      if (first) yield* fs.link(temp, path)
      else yield* fs.rename(temp, path)
    })
  ).pipe(Effect.mapError(RepoError.fromPathError(path)))
})

const gitMode = (mode: number) => ((mode & 0o100) === 0 ? 100644 : 100755)

const samePaths = (input: { readonly expected: ReadonlyArray<string>; readonly actual: ReadonlyArray<string> }) =>
  input.expected.length === input.actual.length && A.every(input.actual, (file) => A.contains(input.expected, file))

/** Whether the checkout is the saved review's: its base, its branch, and its changed paths (within them while applying). */
const checkoutMatches = Effect.fnUntraced(function* ({
  receipt,
  applying,
  names
}: {
  readonly receipt: ReviewReceipt
  readonly applying: boolean
  readonly names: ReadonlyArray<string>
}): Effect.fn.Return<boolean, RepoError, Repo | FileSystem.FileSystem> {
  const current = yield* head
  const actualBranch = yield* checkoutName
  const expectedBranch = receipt.applyOnly ? receipt.startedAt : `refs/heads/${receipt.branch}`
  const actualFiles = yield* changedFiles()
  const pathsMatch = applying
    ? A.every(actualFiles, (file) => A.contains(names, file))
    : samePaths({ expected: names, actual: actualFiles })
  return current === receipt.base && actualBranch === expectedBranch && pathsMatch
})

/** Whether a file holds its reviewed content and mode, or, while applying, the content it had before. */
const reviewedContent = ({
  found,
  row,
  applying
}: {
  readonly found: Effect.Success<ReturnType<typeof contentAt>>
  readonly row: ReviewFile
  readonly applying: boolean
}): boolean => found.mode === row.mode && (found.content === row.content || (applying && found.content === row.before))

/** Refuse a reviewed file whose content, mode or index entry is not the saved review's. */
const checkSavedRow = Effect.fnUntraced(function* ({
  row,
  applying,
  stagedPaths,
  branch
}: {
  readonly row: ReviewFile
  readonly applying: boolean
  readonly stagedPaths: ReadonlyArray<string>
  readonly branch: string
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const refuse = (message: string) => RepoError.make({ path: branch, message })
  if (!reviewedContent({ found: yield* contentAt(row.file), row, applying }))
    return yield* refuse(`Restore ${row.file} to its exact reviewed content before resuming`)
  if (!A.contains(stagedPaths, row.file)) return
  const stagedContent = yield* git(["show", `:${row.file}`])
  const stagedEntry = yield* git(["--literal-pathspecs", "ls-files", "--stage", "--", row.file])
  if (stagedContent !== row.content || !Str.startsWith(`${row.mode} `)(stagedEntry))
    return yield* refuse(`The index version of ${row.file} differs from the saved review`)
})

const savedWorktree = Effect.fn("Docs.savedLoopWorktree")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly applying: boolean
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const { receipt, applying } = input
  const { dir, files, branch } = receipt
  const refuse = (message: string) => RepoError.make({ path: branch, message })
  const names = A.map(files, (row) => row.file)
  if (!(yield* checkoutMatches({ receipt, applying, names })))
    return yield* refuse("The checked-out branch or changed paths differ from the saved review")
  yield* checkDocLoopWrites({ dir, files: names })
  const staged = yield* git(["diff", "--cached", "--name-only", "--no-renames", "-z", "--"])
  const stagedPaths = pathsFrom(staged)
  if (!A.every(stagedPaths, (file) => A.contains(names, file)))
    return yield* refuse("The index contains paths outside the saved review")
  for (const row of files) yield* checkSavedRow({ row, applying, stagedPaths, branch })
})

const tempFor = Effect.fn("Docs.loopTemporaryFile")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly file: string
}): Effect.fn.Return<string, never, Repo> {
  const repo = yield* Repo
  const hash = yield* repo.sha256(new TextEncoder().encode(input.file))
  const directory = repo.dirname(input.file)
  return repo.join(directory, `.beep-doc-review-${input.receipt.publicationId}-${Str.slice(0, 16)(hash)}`)
})

const clearOwnTemp = Effect.fn("Docs.clearLoopTemporaryFile")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly update: ReviewFile
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const relative = yield* tempFor({ receipt: input.receipt, file: input.update.file })
  yield* checkDocLoopWrites({ dir: input.receipt.dir, files: [relative] })
  const path = repo.join(repo.root, relative)
  if (!(yield* repo.exists(path))) return
  const original = yield* repo.bytes(path)
  const planned = new TextEncoder().encode(input.update.content)
  if (original.length > planned.length || !A.every(A.fromIterable(original), (byte, index) => byte === planned[index]))
    return yield* RepoError.make({ path, message: "The temporary path does not contain this review's staged bytes" })
  yield* fs.remove(path).pipe(Effect.mapError((error) => RepoError.make({ path, message: error.message })))
})

const applyFile = Effect.fn("Docs.applyLoopFile")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly update: ReviewFile
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const { receipt, update } = input
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = repo.join(repo.root, update.file)
  const check = checkDocLoopWrites({ dir: receipt.dir, files: [update.file] })
  const verify = Effect.gen(function* () {
    yield* check
    const current = yield* contentAt(update.file)
    if (current.mode !== update.mode || (current.content !== update.before && current.content !== update.content))
      return yield* RepoError.make({ path, message: "The file changed during application of its saved review" })
    return current
  })
  const current = yield* verify
  if (current.content === update.content) return
  const relative = yield* tempFor({ receipt, file: update.file })
  const temp = repo.join(repo.root, relative)
  yield* Effect.gen(function* () {
    yield* fs.makeDirectory(repo.dirname(path), { recursive: true })
    yield* checkDocLoopWrites({ dir: receipt.dir, files: [relative] })
    yield* fs.writeFileString(temp, update.content, { flag: "wx", mode: 0o600 })
    const fresh = yield* verify
    if (fresh.content === update.content) {
      yield* clearOwnTemp({ receipt, update })
      return
    }
    const mode = fresh.content === null ? 0o644 : (yield* fs.lstat(path)).mode & 0o777
    yield* fs.chmod(temp, mode)
    yield* fs.rename(temp, path)
  }).pipe(Effect.mapError((error) => (RepoError.is(error) ? error : RepoError.make({ path, message: error.message }))))
})

const applyReview = Effect.fn("Docs.applyLoopReview")(function* (
  receipt: ReviewReceipt
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  for (const update of receipt.files) yield* clearOwnTemp({ receipt, update })
  yield* savedWorktree({ receipt, applying: true })
  for (const update of receipt.files) yield* applyFile({ receipt, update })
  yield* savedWorktree({ receipt, applying: false })
})

const planCategoryLedger = Effect.fn("Docs.planCategoryLedger")(function* (input: {
  readonly pkg: DocPackage
  readonly receipt: ReviewReceipt
  readonly files: ReadonlyArray<ReviewFile>
}): Effect.fn.Return<ReadonlyArray<ReviewFile>, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const { pkg, receipt, files } = input
  const categoryFile = categoryLedgerFile(pkg)
  yield* checkDocLoopWrites({ dir: pkg.dir, files: [categoryFile] })
  const ledger = yield* readCategoryLedger(categoryFile)
  const categories = yield* categoryReviewTargets(pkg)
  yield* savedWorktree({ receipt, applying: false })
  const inScope = (file: string) => matchesUnder({ pkg, under: receipt.under, file })
  const reviewedHashes = A.map(
    A.filter(categories.rows, ({ target }) => inScope(target.file)),
    ({ hash }) => hash
  )
  const retainedHashes = A.map(
    A.filter(categories.rows, ({ target, hash }) => !inScope(target.file) && A.contains(ledger.hashes, hash)),
    ({ hash }) => hash
  )
  const hashes = [...retainedHashes, ...reviewedHashes]
  const content = yield* encodeCategoryLedger({
    file: categoryFile,
    hashes
  })
  const original = yield* contentAt(categoryFile)
  if (original.content !== ledger.before)
    return yield* RepoError.make({ path: categoryFile, message: "The category ledger changed during the review" })
  if (content !== ledger.before && (ledger.before !== null || A.isReadonlyArrayNonEmpty(hashes))) {
    yield* assertBaseMode({
      base: receipt.base,
      file: categoryFile,
      mode: original.mode,
      isNew: ledger.before === null
    })
    return A.append(files, ReviewFile.make({ file: categoryFile, before: ledger.before, content, mode: original.mode }))
  }
  return files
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
  const fingerprintFiles = O.match(planned.update, {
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
  const files = receipt.writtenCategories
    ? yield* planCategoryLedger({ pkg, receipt, files: fingerprintFiles })
    : fingerprintFiles
  const checkpoint = ReviewReceipt.make(Struct.assign(receipt, { files, planned: true }))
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

/** Whether the branch holds exactly the review's commit, on its base, with its title, and a clean worktree. */
const holdsOnlyReview = (input: {
  readonly receipt: ReviewReceipt
  readonly commit: string
  readonly current: string
  readonly branch: string
  readonly dirty: ReadonlyArray<string>
  readonly parents: string
  readonly title: string
}): boolean =>
  input.branch === input.receipt.branch &&
  input.commit === input.current &&
  A.isReadonlyArrayEmpty(input.dirty) &&
  input.parents === `${input.commit} ${input.receipt.base}` &&
  input.title === input.receipt.title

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
  if (!holdsOnlyReview({ receipt, commit, current, branch, dirty, parents, title }))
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

/** Refuse to publish without the pre-push publication hook installed. */
const requireHook = Effect.fnUntraced(function* (
  receipt: ReviewReceipt
): Effect.fn.Return<void, RepoError, PublicationServices> {
  const installed = yield* hasGitHook("pre-push")
  if (!installed)
    return yield* RepoError.make({
      path: receipt.branch,
      message: "Install the pre-push publication hook with bun install"
    })
})

/** Check the applied review and commit exactly its files, with its title. */
const commitApplied = Effect.fnUntraced(function* (
  receipt: ReviewReceipt
): Effect.fn.Return<void, RepoError, PublicationServices> {
  const checkedChanges = yield* checked({ command: "bun", args: ["run", "check:changed"] })
  yield* Console.log(checkedChanges)
  yield* savedWorktree({ receipt, applying: false })
  yield* requireHook(receipt)
  const files = A.map(receipt.files, (row) => row.file)
  yield* git(["--literal-pathspecs", "add", "--", ...files])
  yield* git(["--literal-pathspecs", "commit", "--only", "-m", receipt.title, "--", ...files])
})

/** A review applied on its base, and what to answer when that ends the run: an apply-only run, or no change left. */
interface Applied {
  readonly receipt: ReviewReceipt
  readonly answer: O.Option<ReadonlyArray<string>>
}

/** Apply the saved review on its base, planning its ledger first when it has none, and commit it unless that ends here. */
const applySaved = Effect.fnUntraced(function* ({
  receipt: saved,
  path,
  pkg
}: {
  readonly receipt: ReviewReceipt
  readonly path: string
  readonly pkg: DocPackage
}): Effect.fn.Return<Applied, RepoError, PublicationServices> {
  const repo = yield* Repo
  let receipt = saved
  yield* applyReview(receipt)
  if (!receipt.planned) {
    receipt = yield* planLedger({ pkg, receipt, path })
    yield* applyReview(receipt)
  }
  if (receipt.applyOnly) {
    yield* repo.remove(path)
    return { receipt, answer: O.some([receipt.body, "Reviewed edits and fingerprints are ready in the worktree."]) }
  }
  if (A.isReadonlyArrayEmpty(receipt.files)) {
    yield* repo.remove(path)
    return { receipt, answer: O.some([`${pkg.name}: review left no changes to publish.`]) }
  }
  yield* commitApplied(receipt)
  return { receipt, answer: O.none() }
})

/** Push the review's commit to its branch, or refuse when origin holds another commit there. */
const pushReview = Effect.fnUntraced(function* ({
  receipt,
  commit
}: {
  readonly receipt: ReviewReceipt
  readonly commit: string
}): Effect.fn.Return<void, RepoError, PublicationServices> {
  const ref = `refs/heads/${receipt.branch}`
  const remote = yield* git(["ls-remote", "--refs", "origin", ref]).pipe(Effect.map(Str.trim))
  if (Str.isEmpty(remote)) {
    yield* requireHook(receipt)
    yield* checked({
      command: "git",
      args: ["push", "--set-upstream", "origin", `${commit}:${ref}`],
      env: R.singleton("LEFTHOOK", "1")
    })
    return
  }
  if (remote !== `${commit}\t${ref}`)
    return yield* RepoError.make({
      path: receipt.branch,
      message: "Origin holds a different commit for this review branch"
    })
})

/** A pull request the branch had that is not the one open now: the review is published already. */
const earlierPullRequest = Effect.fnUntraced(function* ({
  receipt,
  path
}: {
  readonly receipt: ReviewReceipt
  readonly path: string
}): Effect.fn.Return<O.Option<ReadonlyArray<string>>, RepoError, PublicationServices> {
  const repo = yield* Repo
  const github = yield* GitHub
  const previous = yield* github.latestForBranch(receipt.branch)
  if (O.isNone(previous)) return O.none()
  const open = yield* github.openFor(receipt.branch)
  if (O.isSome(open) && open.value.number === previous.value.number) return O.none()
  yield* repo.remove(path)
  return O.some([`The package review already has a pull request at ${previous.value.url.href}.`])
})

/** Open the review's pull request from a body written to a temporary file, the commit confirmed once more first. */
const openReviewPr = Effect.fnUntraced(function* ({
  receipt,
  commit
}: {
  readonly receipt: ReviewReceipt
  readonly commit: string
}): Effect.fn.Return<Effect.Success<ReturnType<typeof openPr>>, RepoError, PublicationServices> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.scoped(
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
  ).pipe(
    Effect.mapError((error) =>
      RepoError.is(error) ? error : RepoError.make({ path: receipt.branch, message: error.message })
    )
  )
})

/** Refuse a receipt that does not name its own branch, and move to that branch unless the run only applies. */
const startPublication = (receipt: ReviewReceipt): Effect.Effect<void, RepoError, Repo> => {
  if (receipt.branch !== branchFor(receipt))
    return Effect.fail(RepoError.make({ path: receipt.branch, message: "The receipt does not name its owned branch" }))
  return receipt.applyOnly ? Effect.void : reviewBranch(receipt)
}

const publishSaved = Effect.fn("Docs.continueLoopPublication")(function* (input: {
  readonly receipt: ReviewReceipt
  readonly path: string
  readonly pkg: DocPackage
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
  const { path, pkg } = input
  const repo = yield* Repo
  const refuse = (message: string) => RepoError.make({ path: input.receipt.branch, message })
  yield* startPublication(input.receipt)
  const applied: Applied =
    (yield* head) === input.receipt.base
      ? yield* applySaved({ receipt: input.receipt, path, pkg })
      : { receipt: input.receipt, answer: O.none() }
  if (O.isSome(applied.answer)) return applied.answer.value
  const { receipt } = applied
  if (receipt.applyOnly || !receipt.planned)
    return yield* refuse("The branch advanced before its saved review was applied")
  const commit = yield* head
  yield* confirmedCommit({ receipt, commit })
  yield* pushReview({ receipt, commit })
  yield* confirmedCommit({ receipt, commit })
  const earlier = yield* earlierPullRequest({ receipt, path })
  if (O.isSome(earlier)) return earlier.value
  yield* confirmedCommit({ receipt, commit })
  const result = yield* openReviewPr({ receipt, commit })
  yield* repo.remove(path)
  return outcomeLines(result)
})

const sameReviewOptions = ({
  saved,
  expected
}: {
  readonly saved: ReviewReceipt
  readonly expected: ReviewReceipt
}): boolean =>
  saved.applyOnly === expected.applyOnly &&
  saved.writtenCategories === expected.writtenCategories &&
  samePaths({ expected: expected.under, actual: saved.under })

/** Whether a receipt read from disk is still the review this run expects, its files within the package's own. */
const sameReview = ({
  saved,
  expected,
  pkg,
  allowed
}: {
  readonly saved: ReviewReceipt
  readonly expected: ReviewReceipt
  readonly pkg: DocPackage
  readonly allowed: ReadonlyArray<string>
}): boolean =>
  saved.branch === expected.branch &&
  saved.base === expected.base &&
  sameReviewOptions({ saved, expected }) &&
  saved.dir === pkg.dir &&
  A.every(saved.files, (row) => A.contains(allowed, row.file)) &&
  A.dedupe(A.map(saved.files, (row) => row.file)).length === saved.files.length

const continuePublication = Effect.fn("Docs.lockLoopPublication")(function* (
  input: Parameters<typeof publishSaved>[0]
): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const lock = `${input.path}.flock`
  const refuse = (message: string) => RepoError.make({ path: lock, message })
  // The cat process holds the lock only while this process owns its input pipe.
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const child = yield* spawner
        .spawn(
          ChildProcess.make("flock", ["--nonblock", "--no-fork", lock, "cat"], {
            stdin: Stream.concat(Stream.make("ready\n"), Stream.never).pipe(Stream.encodeText),
            stdout: "pipe",
            stderr: "ignore"
          })
        )
        .pipe(Effect.mapError((error) => refuse(error.message)))
      const ready = yield* child.stdout.pipe(
        Stream.decodeText(),
        Stream.splitLines,
        Stream.runHead,
        Effect.timeoutOrElse({
          duration: "5 seconds",
          orElse: () => Effect.fail(refuse("Timed out acquiring the publication lock"))
        }),
        Effect.mapError((error) => refuse(error.message))
      )
      if (!O.contains(ready, "ready"))
        return yield* refuse("Another process is publishing this review or flock could not acquire the lock")
      const repo = yield* Repo
      if (!(yield* repo.exists(input.path))) return ["The saved review was finished by another run."]
      const raw = yield* repo.text(input.path)
      const receipt = yield* receiptJson
        .decodeEffect(raw)
        .pipe(Effect.mapError((error) => RepoError.make({ path: input.path, message: error.message })))
      const { pkg } = input
      const allowed = [
        ...A.filter(pkg.files, (file) => matchesUnder({ pkg, under: receipt.under, file })),
        `${pkg.dir}/ledgers/docs-reviewed.json`,
        `${pkg.dir}/ledgers/docs-prose-reviewed.json`,
        ...(receipt.writtenCategories ? [categoryLedgerFile(pkg)] : [])
      ]
      if (!sameReview({ saved: receipt, expected: input.receipt, pkg, allowed }))
        return yield* RepoError.make({ path: input.path, message: "The worktree's saved review changed" })
      return yield* publishSaved({ ...input, receipt })
    })
  )
})

/**
 * Resumes a recorded publication from this worktree before the command reads the review queue.
 *
 * @category programs
 */
export const resumeDocLoop = Effect.fn("Docs.resumeLoop")(function* (input: {
  readonly pkg: DocPackage
  readonly applyOnly: boolean
  readonly writtenCategories: boolean
  readonly under: ReadonlyArray<string>
}): Effect.fn.Return<O.Option<ReadonlyArray<string>>, RepoError, PublicationServices> {
  const repo = yield* Repo
  const path = yield* receiptPath
  if (!(yield* repo.exists(path))) return O.none()
  const raw = yield* repo.text(path)
  const receipt = yield* receiptJson
    .decodeEffect(raw)
    .pipe(Effect.mapError((error) => RepoError.make({ path, message: error.message })))
  if (receipt.dir !== input.pkg.dir)
    return yield* RepoError.make({
      path,
      message: `This worktree has a saved review for ${receipt.dir} on ${receipt.branch}`
    })
  if (receipt.applyOnly !== input.applyOnly)
    return yield* RepoError.make({
      path,
      message: receipt.applyOnly
        ? "Resume the saved review with --apply-only"
        : "Resume the saved review without --apply-only"
    })
  if (receipt.writtenCategories !== input.writtenCategories)
    return yield* RepoError.make({ path, message: "Resume the saved review with its original written-category flag" })
  if (!samePaths({ expected: receipt.under, actual: input.under }))
    return yield* RepoError.make({ path, message: "Resume the saved review with its original --under paths" })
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
  readonly applyOnly: boolean
  readonly writtenCategories: boolean
  readonly under: ReadonlyArray<string>
  readonly base: string
  readonly edits: ReadonlyArray<{ readonly file: string; readonly before: string | null; readonly content: string }>
  readonly reviewed: ReadonlyArray<string>
  readonly ledgerBefore: string
  readonly title: string
  readonly body: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, PublicationServices> {
  const { pkg, applyOnly, writtenCategories, under, base, edits, reviewed, ledgerBefore, title, body } = input
  const path = yield* receiptPath
  const refuse = (message: string) => RepoError.make({ path, message })
  const dir = pkg.dir
  const current = yield* docLoopBase({ applyOnly })
  if (current !== base) return yield* refuse("The review base changed before its plan could be saved")
  const startedAt = yield* checkoutName
  const publicationId = Str.replaceAll("-", "")(SecureRandom.uuidV4Unsafe())
  const branch = branchFor({ dir, base, publicationId })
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
  const receipt = ReviewReceipt.make({
    dir,
    branch,
    applyOnly,
    writtenCategories,
    under,
    base,
    publicationId,
    startedAt,
    files,
    reviewed,
    ledgerBefore,
    title,
    body,
    planned: false
  })
  const still = yield* docLoopBase({ applyOnly })
  const checkout = yield* checkoutName
  if (still !== base || checkout !== startedAt) return yield* refuse("The original checkout changed during review")
  yield* putReceipt({ path, receipt, first: true })
  return yield* continuePublication({ receipt, path, pkg })
})
