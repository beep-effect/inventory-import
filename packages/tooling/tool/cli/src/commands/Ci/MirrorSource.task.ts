/**
 * Refresh staging's second remote from the public repository. The disposable bare clone has branches and tags,
 * never the runner's credentials, private refs or pull request checkouts. Only the fixed staging URL receives a key.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine, readLines } from "../../Text.schema.ts"
import { CommitSha } from "../Release/Release.task.ts"

const source = "https://github.com/beep-effect/inventory-import.git"
const target = "https://inventory-git-staging.inventory-import-staging.workers.dev/beep-effect/inventory-import.git"
const main = "refs/heads/main"
const failure = (message: string) => RepoError.make({ path: "ci mirror-source", message })
const readBytes = S.decodeUnknownOption(S.FiniteFromString)
const validToken = S.is(S.String.check(S.isPattern(/^[A-Za-z0-9_-]{32,}$/)))

interface Invocation {
  readonly args: ReadonlyArray<string>
  readonly stdin?: string
}

type Git = (input: Invocation) => Effect.Effect<string, RepoError>

const refs = { args: ["ls-remote", "--refs", "--heads", "--tags", target] }

// A force-push may leave the old mirror tip outside the fresh clone. Batch mode reports a missing
// object on stdout with a successful exit. A failed command or any other answer stops the refresh.
const exclusions = Effect.fn("MirrorSource.exclusions")(function* ({
  git,
  snapshot
}: {
  readonly git: Git
  readonly snapshot: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
  const lines = yield* readLines(snapshot)
  const branch = A.findFirst(lines, Str.endsWith(`\t${main}`))
  if (O.isNone(branch)) return []
  const hash = A.headNonEmpty(Str.split(branch.value, "\t"))
  if (!CommitSha.is(hash)) return yield* failure("The mirror advertised an invalid main commit.")
  const answer = yield* git({ args: ["cat-file", "--batch-check=%(objecttype)"], stdin: `${hash}\n` })
  const kind = yield* readLine(answer)
  if (kind === `${hash} missing`) return []
  if (kind !== "commit") return yield* failure("The mirror's main tip is not a commit in the source clone.")
  return [`^${hash}`]
})

// A single import cannot fit this repository. Split large first-parent ranges before the edge sees the pack.
// The local disk usage is an estimate. Leave room for different delta choices on the wire. Use a temporary
// ref outside branches and tags so that an interrupted seed leaves every source ref untouched.
// The Git Worker advertises it for the next push. The final mirror push deletes it atomically.
const seed = Effect.fn("MirrorSource.seed")(function* ({
  git,
  base,
  commits,
  split
}: {
  readonly git: Git
  readonly base: ReadonlyArray<string>
  readonly commits: ReadonlyArray<string>
  readonly split: boolean
}): Effect.fn.Return<void, RepoError> {
  if (!A.isReadonlyArrayNonEmpty(commits)) return
  const tip = A.lastNonEmpty(commits)
  const size = yield* git({ args: ["rev-list", "--disk-usage", "--objects", tip, ...base] })
  const line = yield* readLine(size)
  const bytes = readBytes(line)
  if (O.isNone(bytes)) return yield* failure("Git did not report the size of the source history.")
  if (bytes.value < 48 * 1024 * 1024 || commits.length === 1) {
    if (split) yield* git({ args: ["push", target, `+${tip}:refs/beep/mirror-bootstrap`] })
    return
  }
  const [older, newer] = A.splitAtNonEmpty(commits, commits.length / 2)
  yield* seed({ git, base, commits: older, split: true })
  yield* seed({ git, base: [`^${A.lastNonEmpty(older)}`], commits: newer, split: true })
})

const transfer = Effect.fn("MirrorSource.transfer")(function* (git: Git): Effect.fn.Return<void, RepoError> {
  const snapshot = yield* git(refs)
  yield* git({ args: ["clone", "--bare", "--tags", source, "."] })
  const base = yield* exclusions({ git, snapshot })
  const history = yield* git({ args: ["rev-list", "--first-parent", "--reverse", main, ...base] })
  const commits = yield* readLines(history)
  if (!A.every(commits, CommitSha.is)) return yield* failure("Git returned an invalid source commit.")
  yield* seed({ git, base, commits, split: false })
  // Catch a concurrent publisher during the clone or seed. The workflow still serializes the final push.
  const current = yield* git(refs)
  if (current !== snapshot)
    return yield* failure("The mirror changed during the refresh. Start again with a fresh clone.")
  yield* git({ args: ["push", "--mirror", "--atomic", target] })
})

/**
 * Mirror the public branches and tags after the staging deployment.
 *
 * @category programs
 */
export const mirrorSource = Effect.fn("Ci.mirrorSource")(function* (): Effect.fn.Return<
  void,
  Config.ConfigError | RepoError,
  Repo | FileSystem.FileSystem | Scope.Scope
> {
  const token = yield* Config.Redacted("GIT_MIRROR_TOKEN")
  if (!token.pipe(Redacted.value, validToken))
    return yield* failure("Set the staging mirror credential before deploying.")
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const cwd = yield* fs
    .makeTempDirectoryScoped({ prefix: "source-mirror-" })
    .pipe(Effect.mapError(() => failure("Could not allocate a temporary directory for the public clone.")))
  const env = { GIT_TERMINAL_PROMPT: "0", GIT_MIRROR_TOKEN: "", GIT_CONFIG_COUNT: "0" }
  const git = Effect.fn("MirrorSource.git")(function* ({
    args,
    ...input
  }: Invocation): Effect.fn.Return<string, RepoError> {
    const answer = yield* repo
      .run("git", args, {
        cwd,
        ...input,
        env: !A.contains(args, target)
          ? env
          : {
              ...env,
              GIT_CONFIG_COUNT: "2",
              GIT_CONFIG_KEY_0: `http.${target}.extraHeader`,
              GIT_CONFIG_VALUE_0: Str.concat("Authorization: Bearer ", Redacted.value(token)),
              GIT_CONFIG_KEY_1: "http.followRedirects",
              GIT_CONFIG_VALUE_1: "false"
            }
      })
      .pipe(Effect.mapError(() => failure(`Could not start git ${args[0]} for the mirror.`)))
    if (answer.code !== 0) return yield* failure(`git ${args[0]} failed with exit code ${answer.code}.`)
    return answer.stdout
  })
  yield* transfer(git)
}, Effect.scoped)
