/**
 * Read-only previews resolve the branch once and serve the definition at that commit.
 * The caller supplies the authorized app and branch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type * as Artifacts from "@alchemy.run/cloudflare/Artifacts"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { WorkflowDefinition } from "@beep/workflow/WorkflowDefinition"

import type { AppBranch, AppId } from "./AppHistory.schema.ts"
import { AppVersion, HistoryUnavailable } from "./AppHistory.schema.ts"
import { AppRepository } from "./AppRepository.service.ts"

const preview = Effect.fn("AppPreview.response")(function* ({
  app,
  branch,
  version,
  definition
}: {
  readonly app: AppId
  readonly branch: AppBranch
  readonly version: AppVersion
  readonly definition: WorkflowDefinition
}): Effect.fn.Return<Response, S.SchemaError> {
  const body = yield* WorkflowDefinition.FromJson.encodeEffect(definition)
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
      "Content-Location": `/apps/${app}/preview/${branch}`,
      ETag: `"${version}"`
    }
  })
})

/**
 * Serve a draft or the published workflow from the Git host.
 *
 * @category programs
 */
export const repositoryPreview = Effect.fn("AppPreview.repository")(function* ({
  app,
  branch
}: {
  readonly app: AppId
  readonly branch: AppBranch
}): Effect.fn.Return<Response, S.SchemaError | HistoryUnavailable, AppRepository> {
  const repository = yield* AppRepository
  const version = yield* repository.head({ app, branch })
  const definition = yield* repository.read({ app, version })
  return yield* preview({ app, branch, version, definition })
})

/**
 * Serve the same preview from the Worker's APP_HISTORY namespace without Git credentials.
 *
 * @category programs
 */
export const bindingPreview = Effect.fn("AppPreview.binding")(function* ({
  namespace,
  app,
  branch
}: {
  readonly namespace: Artifacts.ReadNamespaceClient
  readonly app: AppId
  readonly branch: AppBranch
}): Effect.fn.Return<Response, S.SchemaError | HistoryUnavailable | Artifacts.ArtifactsError, RuntimeContext> {
  const repo = yield* namespace.get(app)
  const commits = yield* repo.log({ ref: `refs/heads/${branch}`, limit: 1 })
  const unavailable = () => HistoryUnavailable.make({ app })
  const commit = yield* Effect.fromOption(A.head(commits), unavailable)
  const version = yield* S.decodeEffect(AppVersion)(commit.hash)
  const blob = yield* repo.readFile({ ref: version, path: "active.json" })
  const content = yield* Effect.fromOption(O.fromNullishOr(blob), unavailable)
  const json = yield* Effect.tryPromise({ try: () => content.text(), catch: unavailable })
  const definition = yield* WorkflowDefinition.FromJson.decodeEffect(json)
  return yield* preview({ app, branch, version, definition })
})
