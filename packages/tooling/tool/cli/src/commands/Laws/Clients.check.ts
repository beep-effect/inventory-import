/**
 * Reads the callers and tests of the outside clients from the repository root.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { clientFindings } from "./Clients.rules.ts"
import { outsideClients } from "./Clients.schema.ts"

/**
 * Leaves absent files out of the inputs so the law can name each gap in one run.
 *
 * @category programs
 */
export const clients = Effect.fn("Clients.clients")(function* (): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const files = A.flatMap(outsideClients, (client) => [...client.importedBy, client.test])
  const read = Effect.fn("Clients.read")(function* (
    file: string
  ): Effect.fn.Return<O.Option<readonly [string, string]>, RepoError> {
    const path = repo.join(repo.root, file)
    if (!(yield* repo.exists(path))) return O.none()
    return O.some([file, yield* repo.text(path)] as const)
  })
  const entries = yield* Effect.forEach(files, read, { concurrency: 1 })
  const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const workspaces = yield* repo.workspaces
  const dependencies = A.flatMap(
    [root, ...A.map(workspaces, (workspace) => workspace.manifest)],
    Manifest.dependencyNames
  )
  return clientFindings(R.fromEntries(A.getSomes(entries)), dependencies)
})
