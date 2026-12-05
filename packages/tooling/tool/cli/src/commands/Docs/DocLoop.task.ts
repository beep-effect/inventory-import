/**
 * Reviews stale export documentation and source prose, then publishes one checked package pull request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { GitHub } from "../Pr/GitHub.service.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor } from "./DocExtract.service.ts"
import type { ConfirmedCommentEdit, LoopComment } from "./DocLoopFix.rules.ts"
import { fixLoopComments, loopComments } from "./DocLoopFix.rules.ts"
import { proposeDocFixes } from "./DocLoopFix.task.ts"
import { checkDocLoopWrites, docLoopBase, publishDocLoop, resumeDocLoop } from "./DocLoopPublication.task.ts"
import type { DocFinding, DocReviewTarget, DocVerdict } from "./DocLoopReview.schema.ts"
import { docLoopWorkstation, docVerifierModel, reviewDocTargets, verifyDocFindings } from "./DocLoopReview.task.ts"
import { stalePackage } from "./DocStale.task.ts"

const proseLedger = S.String.check(S.isPattern(/^[a-f0-9]{64}$/)).pipe(S.Array, S.fromJsonString)
const encoder = new TextEncoder()
const batchSize = 40
const batchCharacters = 80_000

interface SourceReview {
  readonly file: string
  readonly source: string
  readonly comments: ReadonlyArray<LoopComment>
}

interface FindingWithVerdict {
  readonly finding: DocFinding
  readonly target: DocReviewTarget
  readonly verdict: DocVerdict
}

const refused = (input: { readonly path: string; readonly message: string }) => RepoError.make(input)

const packageFor = Effect.fn("Docs.loopPackageFor")(function* (
  asked: string
): Effect.fn.Return<DocPackage, RepoError, Repo | DocExtractor> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const dir = repo.relative(repo.resolve(asked), repo.root)
  const packages = yield* extractor.packages
  const matches = A.filter(packages, (pkg) => pkg.name === asked || pkg.dir === dir)
  if (matches.length !== 1)
    return yield* refused({ path: asked, message: "Name one documentation package by its workspace name or folder" })
  return yield* A.head(matches).pipe(
    Effect.fromOption,
    Effect.mapError(() => refused({ path: asked, message: "No such documentation package" }))
  )
})

const sourceReview = Effect.fn("Docs.loopSourceReview")(function* (
  file: string
): Effect.fn.Return<SourceReview, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = repo.join(repo.root, file)
  const physical = yield* fs
    .realPath(path)
    .pipe(Effect.mapError((error) => refused({ path: file, message: error.message })))
  if (physical !== path) return yield* refused({ path: file, message: "Review source must be a regular worktree path" })
  const source = yield* repo.text(path)
  const comments = loopComments({ file, source })
  if (O.isNone(comments)) return yield* refused({ path: file, message: "Cannot read the package's source comments" })
  return { file, source, comments: comments.value }
})

const proseTargets = Effect.fn("Docs.loopProseTargets")(function* (
  module: SourceReview
): Effect.fn.Return<ReadonlyArray<DocReviewTarget>, never, Repo> {
  const repo = yield* Repo
  const { file, comments } = module
  const prose = A.filter(comments, (comment) => comment.kind === "ProseComment")
  return yield* Stream.fromIterable(prose).pipe(
    Stream.mapAccumEffect(HashMap.empty<string, number>, (occurrences, comment) => {
      const key = `${comment.text}\u0000${comment.fingerprint}`
      const ordinal = O.getOrElse(HashMap.get(occurrences, key), () => 0)
      return Effect.map(
        repo.sha256(encoder.encode(`${file}\u0000${key}\u0000${ordinal}`)),
        (id) =>
          [
            HashMap.set(occurrences, key, ordinal + 1),
            [{ id, file, kind: comment.kind, text: comment.text, line: comment.line, code: "" }]
          ] as const
      )
    }),
    Stream.runCollect
  )
})

const reviewBatches = (targets: ReadonlyArray<DocReviewTarget>): ReadonlyArray<ReadonlyArray<DocReviewTarget>> =>
  A.unfold(0, (start) => {
    const first = A.get(targets, start)
    if (O.isNone(first)) return O.none()
    let end = start + 1
    let characters = first.value.code.length + first.value.text.length
    while (end - start < batchSize) {
      const next = A.get(targets, end)
      if (O.isNone(next)) break
      const size = next.value.code.length + next.value.text.length
      if (characters + size > batchCharacters) break
      characters += size
      end += 1
    }
    return O.some([A.makeBy(end - start, (offset) => A.getUnsafe(targets, start + offset)), end] as const)
  })

const verdictsFor = Effect.fn("Docs.loopVerdictsFor")(function* (
  targets: ReadonlyArray<DocReviewTarget>
): Effect.fn.Return<
  ReadonlyArray<FindingWithVerdict>,
  RepoError | Config.ConfigError,
  Repo | ChildProcessSpawner.ChildProcessSpawner
> {
  const repo = yield* Repo
  const cwd = repo.root
  const findings = yield* reviewDocTargets({ cwd, targets })
  const verdicts = yield* verifyDocFindings({ cwd, targets, findings })
  return yield* Effect.forEach(
    findings,
    Effect.fnUntraced(function* (finding): Effect.fn.Return<FindingWithVerdict, RepoError> {
      const target = A.findFirst(targets, (target) => target.id === finding.targetId)
      const verdict = A.findFirst(verdicts, (verdict) => verdict.findingId === finding.id)
      if (O.isNone(target) || O.isNone(verdict))
        return yield* refused({ path: "docs loop", message: "A verified finding lost its source target or verdict" })
      return { finding, target: target.value, verdict: verdict.value }
    }),
    { concurrency: 1 }
  )
})

const fixesFor = Effect.fn("Docs.loopFixesFor")(function* (
  batch: ReadonlyArray<FindingWithVerdict>
): Effect.fn.Return<
  ReadonlyArray<ConfirmedCommentEdit & { readonly file: string }>,
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const confirmed = A.filter(batch, ({ verdict }) => verdict.decision === "Confirmed")
  const replacements = yield* proposeDocFixes(
    A.map(confirmed, ({ target, finding, verdict }) => ({
      id: finding.id,
      text: target.text,
      code: target.code,
      evidence: finding.evidence,
      kind: finding.kind,
      reason: finding.reason,
      verification: verdict.reason
    }))
  )
  return yield* Effect.forEach(
    confirmed,
    Effect.fnUntraced(function* ({
      target,
      finding
    }): Effect.fn.Return<ConfirmedCommentEdit & { readonly file: string }, RepoError> {
      const fix = A.findFirst(replacements, ({ id }) => id === finding.id)
      if (O.isNone(fix))
        return yield* refused({ path: target.file, message: "Missing replacement for a confirmed finding" })
      return {
        file: target.file,
        line: target.line,
        kind: target.kind,
        text: target.text,
        evidence: finding.evidence,
        replacement: fix.value.replacement
      }
    }),
    { concurrency: 1 }
  )
})

const markdownEscapes: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "@": "&#64;",
  "`": "&#96;",
  "[": "&#91;",
  "]": "&#93;",
  "!": "&#33;"
}

const markdown = (text: string) =>
  A.join(
    A.map(Str.split("")(Str.replace(/\s+/g, " ")(text)), (character) => markdownEscapes[character] ?? character),
    ""
  )

const pullRequestBody = (input: {
  readonly pkg: string
  readonly targets: number
  readonly verdicts: ReadonlyArray<FindingWithVerdict>
}) => {
  const receipt = A.map(
    input.verdicts,
    ({ target, finding, verdict }) =>
      `- \`${markdown(target.file)}:${target.line}\` (${finding.kind}) · **${verdict.decision}** by \`${docVerifierModel}\`. ${markdown(verdict.reason)} Quoted evidence: ${markdown(finding.evidence)}`
  )
  return A.join(
    [
      `Reviewed ${input.targets} documentation targets in \`${markdown(input.pkg)}\` and recorded their fingerprints.`,
      "The fixer applied only confirmed replacements to their source comments.",
      "",
      "## Verification",
      "",
      ...A.match(receipt, {
        onEmpty: () => ["The lens reported no findings."],
        onNonEmpty: (lines) => lines
      }),
      "",
      "## Checks",
      "",
      "- \`bun run check:changed\` passed before commit. The publication hook ran on push.",
      ""
    ],
    "\n"
  )
}

/**
 * Runs one workstation review of a package's documentation and opens its pull request when the tree changes.
 *
 * @category programs
 */
export const runDocLoop = Effect.fn("Docs.runLoop")(function* (
  asked: string
): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError | Config.ConfigError,
  Repo | DocExtractor | FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner | GitHub | SessionSources
> {
  yield* docLoopWorkstation
  const repo = yield* Repo
  const pkg = yield* packageFor(asked)
  const extractor = yield* DocExtractor
  const proseFile = `${pkg.dir}/ledgers/docs-prose-reviewed.json`
  const codeFile = `${pkg.dir}/ledgers/docs-reviewed.json`
  const resumed = yield* resumeDocLoop({ pkg })
  if (O.isSome(resumed)) return resumed.value
  yield* checkDocLoopWrites({ dir: pkg.dir, files: [proseFile, codeFile] })
  const stale = yield* stalePackage({ pkg, seed: false, write: false, reviewed: [] })
  if (stale.missing)
    return yield* refused({
      path: stale.output,
      message: `Seed the package first with beep docs stale --seed --package ${pkg.name}`
    })

  const ledgerBefore = yield* repo.text(repo.join(repo.root, codeFile))
  const prosePath = repo.join(repo.root, proseFile)
  const existed = yield* repo.exists(prosePath)
  const originalLedger = existed ? yield* repo.text(prosePath) : ""
  const already = existed
    ? yield* S.decodeEffect(proseLedger)(originalLedger).pipe(
        Effect.mapError((error) => refused({ path: proseFile, message: error.message }))
      )
    : A.empty<string>()
  const modules = yield* Effect.forEach(pkg.files, sourceReview, { concurrency: 8 })
  const sources = R.fromEntries(A.map(modules, (module) => [module.file, module] as const))
  const proseByFile = yield* Effect.forEach(modules, proseTargets, { concurrency: 4 })
  const prose = A.flatten(proseByFile)
  const staleTargets = yield* Effect.forEach(
    stale.candidates,
    Effect.fnUntraced(function* (candidate): Effect.fn.Return<
      { readonly reviewed: string; readonly target: DocReviewTarget },
      RepoError
    > {
      const module = R.get(sources, candidate.file)
      if (O.isNone(module) || O.isNone(candidate.block))
        return yield* refused({ path: candidate.file, message: "The stale export has no reviewable source block" })
      const [start, end] = candidate.block.value.range
      const comment = A.findFirst(
        module.value.comments,
        (comment) => comment.kind === "DocBlock" && comment.start === start && comment.end === end
      )
      if (O.isNone(comment))
        return yield* refused({ path: candidate.file, message: "The stale export's doc block changed before review" })
      return {
        reviewed: candidate.id,
        target: {
          id: `${candidate.file}:${comment.value.start}`,
          file: candidate.file,
          line: comment.value.line,
          kind: comment.value.kind,
          text: comment.value.text,
          code: ""
        }
      }
    }),
    { concurrency: 1 }
  )
  const reviewed = A.map(staleTargets, ({ reviewed }) => reviewed)
  const docsById = R.map(
    A.groupBy(staleTargets, ({ target }) => target.id),
    (group) => A.headNonEmpty(group).target
  )
  const fingerprints = A.isReadonlyArrayNonEmpty(reviewed) ? yield* extractor.fingerprintSources(pkg) : []
  const chunks = A.filterMap(
    fingerprints,
    Filter.fromPredicateOption((record) => {
      if (O.isNone(record.block)) return O.none()
      const [start] = record.block.value.range
      const id = `${record.file}:${start}`
      const module = R.get(sources, record.file)
      if (!R.has(docsById, id) || O.isNone(module)) return O.none()
      const written = Str.slice(record.range[0], record.range[1])(module.value.source)
      const covered = A.map(record.segments, ({ file, text }) => `${file}\n${text}`)
      return O.some({ id, code: [`${record.file}\n${written}`, ...covered] })
    })
  )
  const chunksById = R.map(
    A.groupBy(chunks, ({ id }) => id),
    (group) => A.join(A.dedupe(A.flatMap(group, ({ code }) => code)), "\n\n")
  )
  const docTargets = A.map(R.toEntries(docsById), ([id, target]) => ({
    ...target,
    code: O.getOrElse(R.get(chunksById, id), () => "")
  }))
  const targets = [...docTargets, ...A.filter(prose, (target) => !A.contains(already, target.id))]
  if (A.isReadonlyArrayEmpty(targets)) return [`${pkg.name}: no documentation findings to review.`]

  const base = yield* docLoopBase()
  const batches = yield* Effect.forEach(reviewBatches(targets), verdictsFor, { concurrency: 1 })
  const fixesByBatch = yield* Effect.forEach(batches, fixesFor, { concurrency: 1 })
  const fixes = A.flatten(fixesByBatch)
  const byFile = A.groupBy(fixes, (edit) => edit.file)
  const edits = yield* Effect.forEach(
    A.filter(modules, (module) => A.isReadonlyArrayNonEmpty(byFile[module.file] ?? [])),
    Effect.fnUntraced(function* (module): Effect.fn.Return<
      { readonly file: string; readonly next: string },
      RepoError
    > {
      const { file, source } = module
      const next = yield* fixLoopComments({ file, source, edits: byFile[file] ?? [] })
      return { file, next }
    }),
    { concurrency: 1 }
  )
  const changed = R.fromEntries(A.map(edits, ({ file, next }) => [file, next] as const))
  const nextProse = yield* Effect.forEach(
    modules,
    Effect.fnUntraced(function* (module): Effect.fn.Return<ReadonlyArray<DocReviewTarget>, RepoError, Repo> {
      const next = R.get(changed, module.file)
      if (O.isNone(next)) return A.filter(prose, (target) => target.file === module.file)
      const comments = loopComments({ file: module.file, source: next.value })
      if (O.isNone(comments))
        return yield* refused({ path: module.file, message: "Cannot fingerprint the edited source" })
      return yield* proseTargets({ file: module.file, source: next.value, comments: comments.value })
    }),
    { concurrency: 4 }
  )
  const hashes = A.sort(A.dedupe(A.map(A.flatten(nextProse), (target) => target.id)), Order.String)
  const encoded = yield* S.encodeEffect(proseLedger)(hashes).pipe(
    Effect.mapError((error) => refused({ path: proseFile, message: error.message }))
  )
  const newLedger = `${encoded}\n`
  const writeProse = newLedger !== originalLedger && (existed || A.isReadonlyArrayNonEmpty(hashes))
  yield* Effect.forEach(
    modules,
    Effect.fnUntraced(function* ({ file, source }): Effect.fn.Return<void, RepoError, Repo> {
      if ((yield* repo.text(repo.join(repo.root, file))) !== source)
        return yield* refused({ path: file, message: "Package source changed during documentation review" })
    }),
    { concurrency: 8, discard: true }
  )
  const sourceEdits = A.map(edits, ({ file, next }) => ({
    file,
    before: O.getOrElse(
      O.map(R.get(sources, file), (module) => module.source),
      () => ""
    ),
    content: next
  }))
  return yield* publishDocLoop({
    pkg,
    base,
    reviewed,
    ledgerBefore,
    edits: [
      ...sourceEdits,
      ...(writeProse ? [{ file: proseFile, before: existed ? originalLedger : null, content: newLedger }] : [])
    ],
    title: `docs: review ${pkg.name}`,
    body: pullRequestBody({ pkg: pkg.name, targets: targets.length, verdicts: A.flatten(batches) })
  })
})
