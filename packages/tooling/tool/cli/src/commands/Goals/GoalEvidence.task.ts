/**
 * Resolve an enrolled check against one immutable main revision and one GitHub Actions attempt.
 * Reading or saving the receipt never writes to the tree it describes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine, readLines } from "../../Text.schema.ts"
import { isDocument } from "../Check/CheckProfile.schema.ts"
import { VerificationDomain, VerificationFolders } from "../Check/Verification.schema.ts"
import { acceptanceItems } from "./GoalDone.rules.ts"
import type { GoalSlug } from "./GoalDone.schema.ts"
import { GoalCriteria, GoalReceipts, evidenceSource } from "./GoalEvidence.schema.ts"

const registry = "verification/criteria.json"
const fleetFile = ".github/workflows/fleet-ci.yml"
const fleetJob = "Fleet / Domain verification"
const api = "repos/{owner}/{repo}/actions"
const invalid = (message: string) => RepoError.make({ path: registry, message })

const git = Effect.fn("GoalEvidence.git")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const result = yield* repo.run("git", args)
  if (result.code !== 0) return yield* invalid(`git ${A.join(args, " ")} failed: ${yield* readLine(result.stderr)}`)
  return result.stdout
})

const revision = Effect.fn("GoalEvidence.revision")(function* (ref: string): Effect.fn.Return<string, RepoError, Repo> {
  const value = yield* git(["rev-parse", "--verify", ref])
  const digest = Str.trim(value)
  if (!/^[0-9a-f]{40}$/.test(digest)) return yield* invalid(`cannot resolve ${ref}`)
  return digest
})

/**
 * Pin every read of the goal and its evidence to the same fetched main commit.
 *
 * @category programs
 */
export const goalRevision = Effect.fn("Goals.revision")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const fetched = yield* repo.run("git", ["fetch", "--quiet", "origin", "main"])
  if (fetched.code !== 0) {
    const reason = yield* readLine(fetched.stderr)
    return yield* invalid(reason)
  }
  return yield* revision("origin/main^{commit}")
})

type Witness = Pick<GoalReceipts[number], "runner" | "reference" | "result" | "source" | "problems">
type JobPage = Effect.Success<ReturnType<typeof evidenceSource.jobs>>
type Job = JobPage["jobs"][number]
type Attempt = Effect.Success<ReturnType<typeof evidenceSource.attempt>>

const belongsTo = (attempt: Pick<Attempt, "id" | "run_attempt" | "head_sha">) => (job: Job) =>
  job.run_id === attempt.id && job.run_attempt === attempt.run_attempt && job.head_sha === attempt.head_sha

// The caller uses a moving main ref. Check the workflow GitHub actually resolved for this attempt.
const fleetRunner = Effect.fn("GoalEvidence.fleetRunner")(function* (input: {
  readonly runner: string
  readonly job: Job
}): Effect.fn.Return<string, RepoError, Repo> {
  const { runner, job } = input
  if (job.name !== fleetJob) return runner
  const repo = yield* Repo
  const raw = yield* ghOf(repo)({
    step: runner,
    args: ["api", `${api}/runs/${job.run_id}/attempts/${job.run_attempt}`],
    stdin: ""
  })
  const attempt = yield* evidenceSource.attempt(raw).pipe(Effect.mapError(RepoError.fromGhCodecError(runner)))
  if (!belongsTo(attempt)(job)) return yield* invalid(`${runner} has unrelated Fleet workflow metadata`)
  const calls = A.filter(
    attempt.referenced_workflows,
    (call) => call.path === `beep-effect/inventory-import/${fleetFile}@main`
  )
  const call = A.head(calls)
  if (O.isNone(call) || calls.length !== 1) return yield* invalid(`${runner} has no unique Fleet workflow`)
  const expected = yield* revision(`${job.head_sha}:${fleetFile}`)
  const resolved = yield* revision(`${call.value.sha}:${fleetFile}`)
  if (expected !== resolved) return yield* invalid(`${runner} Fleet workflow differs from the tested revision`)
  return `${runner} via ${call.value.path} at ${call.value.sha}`
})

// A matching job on one page cannot establish uniqueness across a truncated or repeated listing.
const attemptJobs = Effect.fn("GoalEvidence.attemptJobs")(function* (input: {
  readonly runner: string
  readonly raw: string
}): Effect.fn.Return<JobPage["jobs"], RepoError> {
  const lines = yield* readLines(input.raw)
  const pages = yield* Effect.forEach(
    lines,
    (line) => evidenceSource.jobs(line).pipe(Effect.mapError(RepoError.fromGhCodecError(input.runner))),
    { concurrency: 1 }
  )
  const jobs = A.flatMap(pages, (part) => part.jobs)
  const ids = A.map(jobs, (job) => job.id)
  if (A.some(pages, (part) => part.total_count !== jobs.length) || A.dedupe(ids).length !== jobs.length)
    return yield* invalid(`${input.runner} has an incomplete job listing or repeated job IDs`)
  return jobs
})

type Run = Effect.Success<ReturnType<typeof evidenceSource.runs>>["workflow_runs"][number]

const concluded = (result: string) => (item: Pick<Run | Job, "conclusion">) => O.contains(item.conclusion, result)

/** What the job concluded, and why that is no full check of the domains where it is none. */
const outcomeOf = (job: Job): Pick<Witness, "result" | "problems"> => {
  const steps = O.getOrElse(job.steps, () => [])
  const checks = A.filter(steps, (item) => item.name === "Check every domain")
  const full = checks.length === 1 && A.every(checks, concluded("success"))
  const result = O.getOrElse(job.conclusion, () => "unknown")
  const problem = `full domain verification did not pass (job ${result}, ${checks.length} matching steps)`
  return { result, problems: full && result === "success" ? [] : [problem] }
}

/**
 * What one push says of the domains: none when the run passed and left the job out, as it does for a push of documents
 * alone. A job that failed, is missing, or was left out of a run that did not pass is an answer, never passed over.
 */
const witnessOf = Effect.fn("GoalEvidence.witnessOf")(function* (
  run: Run
): Effect.fn.Return<O.Option<Witness>, RepoError, Repo> {
  const repo = yield* Repo
  const gh = ghOf(repo)
  const { id, run_attempt, head_sha } = run
  const runner = `GitHub Actions CI run ${id} attempt ${run_attempt}`
  const raw = yield* gh({
    step: runner,
    args: ["api", `${api}/runs/${id}/attempts/${run_attempt}/jobs?per_page=100`, "--paginate", "--jq", "tojson"],
    stdin: ""
  })
  const jobs = yield* attemptJobs({ runner, raw })
  const sameAttempt = belongsTo(run)
  const matches = A.filter(jobs, (job) => sameAttempt(job) && A.contains(["Domain verification", fleetJob], job.name))
  const found = A.head(matches)
  if (O.isNone(found) || matches.length !== 1)
    return yield* invalid(`${runner} has no unique Domain verification job for ${head_sha}`)
  const job = found.value
  if (concluded("success")(run) && concluded("skipped")(job)) return O.none()
  const verifiedRunner = yield* fleetRunner({ runner, job })
  return O.some({ runner: verifiedRunner, source: head_sha, reference: job.html_url, ...outcomeOf(job) })
})

/** The newest of the pushes, given newest first, that says anything of the domains. */
const newestWitness = Effect.fn("GoalEvidence.newestWitness")(function* (
  runs: ReadonlyArray<Run>
): Effect.fn.Return<Witness, RepoError, Repo> {
  if (!A.isReadonlyArrayNonEmpty(runs))
    return yield* invalid("missing completed CI push on main that checked the domains")
  const witness = yield* witnessOf(A.headNonEmpty(runs))
  return O.isSome(witness) ? witness.value : yield* newestWitness(A.tailNonEmpty(runs))
})

const latest = Effect.fn("GoalEvidence.latest")(function* (): Effect.fn.Return<Witness, RepoError, Repo> {
  const repo = yield* Repo
  const gh = ghOf(repo)
  const step = "Read completed CI pushes to main"
  const page = yield* gh({
    step,
    args: ["api", `${api}/workflows/ci.yml/runs?branch=main&event=push&status=completed&per_page=30`],
    stdin: ""
  })
  const runs = yield* evidenceSource.runs(page).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
  return yield* newestWitness(runs.workflow_runs)
})

// Include modes, object IDs and names. New root entries are dependencies by default. Explicit inputs
// under either documentation tree are still compared by object ID below.
const closure = Effect.fn("GoalEvidence.closure")(function* (sha: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const tree = yield* git(["ls-tree", "-z", sha])
  const entries = Str.split("\0")(tree)
  const selected = A.filter(entries, (entry) => !Str.endsWith("\tdocs")(entry) && !Str.endsWith("\tgoals")(entry))
  return yield* repo.sha256(new TextEncoder().encode(A.join(selected, "\0")))
})

// The pushes after the checked one may have left the domains out because documents alone changed: the documents table
// answers for every folder, as it does for the plan that left them out.
const matchingClosure = Effect.fn("GoalEvidence.matchingClosure")(function* (input: {
  readonly source: string
  readonly current: string
}): Effect.fn.Return<boolean, RepoError, Repo> {
  const { source, current } = input
  if (source === current) return true
  const delta = yield* git(["diff", "--no-renames", "--name-only", "-z", source, current, "--"])
  return A.every(Str.split("\0")(delta), (path) => Str.isEmpty(path) || isDocument(path))
})

type Criterion = GoalCriteria[number]

const checkOf = Effect.fn("GoalEvidence.checkOf")(function* (input: {
  readonly source: string
  readonly criterion: Criterion
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const { source, criterion } = input
  const { folder, id, test, title } = criterion
  const list = "verification/domains.json"
  const manifest = `${folder}/test/verification.json`
  const registryText = yield* git(["show", `${source}:${list}`])
  const folders = yield* VerificationFolders.decode(registryText).pipe(
    Effect.mapError((cause) => invalid(cause.message))
  )
  if (!A.contains(folders, folder)) return yield* invalid(`${id}: ${folder} was not enrolled on ${source}`)
  const raw = yield* git(["show", `${source}:${manifest}`])
  const domain = yield* VerificationDomain.decode(raw).pipe(Effect.mapError((cause) => invalid(cause.message)))
  const found = A.findFirst(
    [domain.invariant, domain.refusal, domain.recovery],
    (check) => check.test === test && check.title === title
  )
  if (O.isNone(found)) return yield* invalid(`${id}: ${manifest} did not require "${title}" in ${test}`)
  return A.dedupe([registry, list, manifest, test, ...found.value.inputs])
})

const missingItem = (items: ReadonlyArray<string>) => (criterion: Criterion) =>
  A.filter(items, (item) => item === criterion.acceptance).length !== 1

/**
 * Resolve the enrolled items. A missing job, source, declaration or dependency is an error.
 * An empty report is reserved for historical goals without claims.
 *
 * @category programs
 */
export const goalEvidence = Effect.fn("Goals.evidence")(function* (input: {
  readonly slug: GoalSlug
  readonly current: string
  readonly spec: string
}): Effect.fn.Return<GoalReceipts, RepoError, Repo> {
  const { slug, current, spec } = input
  const raw = yield* git(["show", `${current}:${registry}`])
  const all = yield* GoalCriteria.decode(raw).pipe(Effect.mapError((cause) => invalid(cause.message)))
  const claims = A.filter(all, (item) => item.slug === slug)
  if (A.isReadonlyArrayEmpty(claims)) return []
  const ids = A.map(claims, (item) => item.id)
  if (A.dedupe(ids).length !== ids.length) return yield* invalid(`${slug}: duplicate criterion ID`)
  const witness = yield* latest().pipe(Effect.mapError((cause) => invalid(`${A.join(ids, ", ")}: ${cause.message}`)))
  const { source } = witness
  yield* git(["merge-base", "--is-ancestor", source, current])
  const tree = yield* revision(`${source}^{tree}`)
  const checked = yield* closure(source)
  const matching = yield* matchingClosure({ source, current })
  const original = yield* git(["show", `${source}:goals/${slug}/SPEC.md`])
  const before = missingItem(acceptanceItems(original))
  const after = missingItem(acceptanceItems(spec))
  return yield* Effect.forEach(
    claims,
    Effect.fnUntraced(function* (criterion: Criterion): Effect.fn.Return<GoalReceipts[number], RepoError, Repo> {
      const paths = yield* checkOf({ source, criterion })
      const inputs = yield* Effect.forEach(
        paths,
        Effect.fnUntraced(function* (
          path: string
        ): Effect.fn.Return<GoalReceipts[number]["inputs"][number], RepoError, Repo> {
          return GoalReceipts.input({ path, blob: yield* revision(`${source}:${path}`) })
        }),
        { concurrency: 1 }
      )
      const currentInputs = yield* Effect.forEach(paths, (path) => revision(`${current}:${path}`), { concurrency: 1 })
      const changed = A.some(inputs, (item, index) => !O.contains(A.get(currentInputs, index), item.blob))
      const problems = [
        ...witness.problems,
        ...(before(criterion) || after(criterion) ? ["acceptance item missing, changed or ambiguous"] : []),
        ...(!matching || changed ? ["stale inputs, rerun CI on main"] : [])
      ]
      return GoalReceipts.receipt({
        ...witness,
        criterion,
        current,
        tree,
        inputs,
        closure: checked,
        command: "bun run beep check verification",
        problems
      })
    }),
    { concurrency: 1 }
  )
})

/**
 * Print the evidence separately from the completion verdict, including unsuccessful or stale runs.
 *
 * @category programs
 */
export const evidenceReport = Effect.fn("Goals.report")(function* (
  slug: GoalSlug
): Effect.fn.Return<string, RepoError, Repo> {
  const current = yield* goalRevision()
  const spec = yield* git(["show", `${current}:goals/${slug}/SPEC.md`])
  const receipts = yield* goalEvidence({ slug, current, spec })
  return yield* GoalReceipts.encode(receipts).pipe(Effect.mapError((cause) => invalid(cause.message)))
})
