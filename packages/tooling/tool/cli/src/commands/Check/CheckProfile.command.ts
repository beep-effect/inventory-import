/**
 * `bun run beep check profile <job> <base>`: what the change since `base` is, and whether the job's own work runs.
 * Prints the sentence, then `documents=true` or `documents=false`, then `run=true` or `run=false` on the last line;
 * a workflow appends the last two to `$GITHUB_OUTPUT`. A change that cannot be read runs the job and says why; only
 * the command failing is a failure (goals/change-classification: "Unreadable runs everything; a crash is red").
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { decodeJsonc } from "../../Sync.rules.ts"
import type { ChangeProfile, ProfileJob } from "./CheckProfile.schema.ts"
import {
  ProfileInput,
  ProfilePackage,
  TaskRead,
  changeProfile,
  documentsOnly,
  unreadableProfile
} from "./CheckProfile.schema.ts"

const fromRoot = "$TURBO_ROOT$/"

/** The tasks of a `turbo.json` and the inputs each names. */
class TurboInputs extends S.Opaque<TurboInputs, { readonly brand: unique symbol }>()(
  S.Struct({
    tasks: S.Record(
      S.String,
      S.Struct({
        inputs: S.Array(S.String).pipe(
          S.annotateKey({ description: "The globs whose files the task's hash is taken from" }),
          S.withDecodingDefaultKey(Effect.succeed([]))
        )
      })
    ).pipe(
      S.annotateKey({ description: "The tasks, a root task as //#name, a package's as name#task" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  }).annotate({ description: "The inputs each task of a turbo.json names" })
) {}

/** The inputs a `turbo.json` names from the repository's root, each with the task that names it. */
const rootInputs = (turbo: TurboInputs): ReadonlyArray<{ readonly task: string; readonly glob: string }> =>
  A.flatMap(R.toEntries(turbo.tasks), ([task, { inputs }]) =>
    A.map(A.filter(inputs, Str.startsWith(fromRoot)), (glob) => ({ task, glob: Str.slice(fromRoot.length)(glob) }))
  )

/** Every input a package task reads from outside its workspace, from the root's `turbo.json` and each workspace's. */
const taskReadsOf = Effect.fn("Check.profile.taskReads")(function* (): Effect.fn.Return<
  ReadonlyArray<TaskRead>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const read = Effect.fnUntraced(function* (
    file: string
  ): Effect.fn.Return<ReadonlyArray<{ readonly task: string; readonly glob: string }>, RepoError> {
    if (!(yield* repo.exists(file))) return A.empty<{ readonly task: string; readonly glob: string }>()
    const text = yield* repo.text(file)
    const turbo = yield* decodeJsonc(TurboInputs)(repo.relative(file, repo.root), text)
    return rootInputs(turbo)
  })
  const root = yield* read(repo.join(repo.root, "turbo.json"))
  // The root's laws (`//#name`) run on every change, so their inputs decide nothing; `name#task` is one workspace's.
  const shared = A.flatMap(root, ({ task, glob }) =>
    Str.startsWith("//#")(task)
      ? A.empty<TaskRead>()
      : O.match(A.head(A.filter(Str.split("#")(task), () => Str.includes("#")(task))), {
          onNone: () => A.of<TaskRead>(TaskRead.cases.Every.make({ glob })),
          onSome: (reader) => A.of<TaskRead>(TaskRead.cases.One.make({ reader, glob }))
        })
  )
  const workspaces = yield* repo.workspaces
  const own = yield* Effect.forEach(
    workspaces,
    Effect.fnUntraced(function* ({ dir, manifest }): Effect.fn.Return<ReadonlyArray<TaskRead>, RepoError> {
      const inputs = yield* read(repo.join(dir, "turbo.json"))
      return A.flatMap(O.toArray(O.fromUndefinedOr(manifest.name)), (reader) =>
        A.map(inputs, ({ glob }): TaskRead => TaskRead.cases.One.make({ reader, glob }))
      )
    }),
    { concurrency: 1 }
  )
  return [...shared, ...A.flatten(own)]
})

/** Every workspace and every input a task reads from outside its own, as the profile takes them. */
export const profileFacts = Effect.fn("Check.profile.facts")(function* (): Effect.fn.Return<
  { readonly packages: ReadonlyArray<ProfilePackage>; readonly taskReads: ReadonlyArray<TaskRead> },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const taskReads = yield* taskReadsOf()
  const packages = A.flatMap(workspaces, ({ dir, manifest }) =>
    A.map(O.toArray(O.fromUndefinedOr(manifest.name)), (name) =>
      ProfilePackage.make({
        name,
        dir: repo.relative(dir, repo.root),
        scripts: R.keys(manifest.scripts),
        dependencies: A.flatMap(
          [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies],
          (dependencies) => A.flatMap(O.toArray(O.fromUndefinedOr(dependencies)), R.keys)
        )
      })
    )
  )
  return { packages, taskReads }
})

/** Reads git, the manifests and every `turbo.json`; a part that cannot be read gives the profile that runs. */
const profileOf = Effect.fn("Check.profile.read")(function* (options: {
  readonly job: ProfileJob
  readonly base: string
}): Effect.fn.Return<ChangeProfile, never, Repo> {
  const { job, base } = options
  const repo = yield* Repo
  /** A git command's output, or none when git could not be run or refused. */
  const git = (args: ReadonlyArray<string>) =>
    repo
      .run("git", args)
      .pipe(
        Effect.option,
        Effect.map(O.filter((answer) => answer.code === 0)),
        Effect.map(O.map((answer) => answer.stdout))
      )
  const merge = yield* git(["merge-base", "HEAD", base])
  const from = O.filter(O.map(merge, Str.trim), Str.isNonEmpty)
  if (O.isNone(from)) return unreadableProfile({ job, why: `HEAD has no merge base with ${base}` })
  const diff = yield* git(["diff", "--name-only", "-z", from.value, "--"])
  const untracked = yield* git(["ls-files", "--others", "--exclude-standard", "-z"])
  if (O.isNone(diff) || O.isNone(untracked))
    return unreadableProfile({ job, why: "git could not list the changed files" })
  const changedFiles = A.filter(Str.split("\0")(`${diff.value}${untracked.value}`), Str.isNonEmpty)
  const facts = yield* profileFacts().pipe(Effect.result)
  if (Result.isFailure(facts))
    return unreadableProfile({
      job,
      why: `${facts.failure.path} could not be read (${facts.failure.message})`
    })
  return changeProfile(ProfileInput.make({ job, base: from.value, ...facts.success, changedFiles }))
})

/** Prints the profile for a job and the two lines a workflow reads. */
export const checkProfile = Effect.fn("Check.profile")(function* (options: {
  readonly job: ProfileJob
  readonly base: string
}): Effect.fn.Return<void, never, Repo> {
  const profile = yield* profileOf(options)
  yield* Console.log(`check:profile ${profile.job}: ${profile.sentence}`)
  yield* Console.log(`documents=${documentsOnly(profile)}`)
  yield* Console.log(`run=${profile.run}`)
})
