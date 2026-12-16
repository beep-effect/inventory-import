/**
 * Read merged pull request metadata for an enrolled repository and project only the opener claims.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LocalEnrollment } from "@beep/agent-record-model/LocalEnrollment"
import { PullEvidence } from "@beep/agent-record-model/PullEvidence"
import { jsonCollection } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { findFooter, readTwin } from "./Provenance.rules.ts"

const reply = jsonCollection(S.Tuple([S.String, S.NullOr(S.String), S.NullOr(S.String), S.String]))

/**
 * The inference process consumes this projection, never PR descriptions or footer titles.
 *
 * @category programs
 */
export const openerClaims = Effect.fn("pr.openerClaims")(function* (input: {
  readonly repository: string
  readonly enrollment: string
}): Effect.fn.Return<string, RepoError | S.SchemaError, Repo> {
  const repo = yield* Repo
  const local = yield* repo.json(LocalEnrollment)(input.enrollment)
  if (!A.some(local.repositories, (one) => one.repository === input.repository))
    return yield* RepoError.make({ path: "enrollment", message: "Repository is outside enrollment." })
  const response = yield* repo.run("gh", [
    "api",
    "--hostname",
    "github.com",
    "--paginate",
    "repos/" + input.repository + "/pulls?state=closed&base=main&per_page=100",
    "--jq",
    '.[] | select(.merged_at != null and .base.ref == "main") | [.merge_commit_sha,.head.repo.full_name,.head.ref,(.body // "")] | @json'
  ])
  if (response.code !== 0)
    return yield* RepoError.make({ path: "gh", message: "Merged pull request evidence is unavailable." })
  // gh projects each page separately and rejects --slurp together with --jq.
  const lines = A.filter(Str.split(response.stdout, "\n"), Str.isNonEmpty)
  const rows = yield* reply.FromJson.decodeEffect(`[${A.join(lines, ",")}]`)
  const evidence = yield* Effect.forEach(
    rows,
    ([merge, headRepository, headBranch, body]) => {
      const footer = O.flatMap(findFooter(body), readTwin)
      const claims = O.match(footer, {
        onNone: () => [],
        onSome: (value) =>
          A.flatMap(value.sessions, (s) =>
            s.role === "Opened" && s.harness !== "Unknown" && O.isSome(s.sessionId)
              ? [{ harness: s.harness, sessionId: s.sessionId.value }]
              : []
          )
      })
      return PullEvidence.decodeEffect({
        merge,
        ...(headRepository === null ? {} : { headRepository }),
        ...(headBranch === null ? {} : { headBranch }),
        claims
      })
    },
    { concurrency: 1 }
  )
  return yield* PullEvidence.Collection.FromJson.encodeEffect(evidence)
})
