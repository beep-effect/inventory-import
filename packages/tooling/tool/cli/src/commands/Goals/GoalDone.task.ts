/**
 * `goals done <slug>`: whether a goal is complete as `main` holds it, never as the working tree does, since a branch
 * can say done before it merges. Fetches `origin main`, reads the goal's SPEC and PLAN from `origin/main`, and asks
 * GitHub for the open pull requests; `specLeft`, `planLeft` and `pullRequestsLeft` say what is left.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { GitHub } from "../Pr/GitHub.service.ts"
import { planLeft, pullRequestsLeft, specLeft, verdict } from "./GoalDone.rules.ts"
import type { GoalSlug } from "./GoalDone.schema.ts"
import { GoalDoneFinding } from "./GoalDone.schema.ts"

/**
 * What keeps a goal from complete on `main`, closed by the verdict. A fetch that fails and a GitHub that cannot be
 * asked are each a thing left, never a pass.
 *
 * @category programs
 */
export const goalsDone = Effect.fn("Goals.done")(function* (
  slug: GoalSlug
): Effect.fn.Return<ReadonlyArray<GoalDoneFinding>, never, Repo | GitHub> {
  const repo = yield* Repo
  const github = yield* GitHub
  const fetched = yield* Effect.result(repo.run("git", ["fetch", "--quiet", "origin", "main"]))
  if (Result.isFailure(fetched) || fetched.success.code !== 0) {
    const said = Result.isFailure(fetched) ? fetched.failure.message : yield* readLine(fetched.success.stderr)
    return verdict([GoalDoneFinding.cases.FetchFailed.make({ said })])
  }
  const onMain = Effect.fn("Goals.onMain")(function* (file: string): Effect.fn.Return<O.Option<string>> {
    const shown = yield* Effect.result(repo.run("git", ["show", `origin/main:goals/${slug}/${file}`]))
    return Result.isSuccess(shown) && shown.success.code === 0 ? O.some(shown.success.stdout) : O.none()
  })
  const spec = yield* onMain("SPEC.md")
  if (O.isNone(spec)) return verdict([GoalDoneFinding.cases.NotOnMain.make({})])
  const plan = yield* onMain("PLAN.md")
  const open = yield* Effect.result(github.openPullRequests)
  return verdict([
    ...specLeft(spec.value),
    ...O.match(plan, { onNone: () => [GoalDoneFinding.cases.NoPlan.make({})], onSome: planLeft }),
    ...Result.match(open, {
      onFailure: (failure) => A.of(GoalDoneFinding.cases.GitHubUnreachable.make({ said: failure.message })),
      onSuccess: (pulls) => pullRequestsLeft({ slug, open: pulls })
    })
  ])
})
