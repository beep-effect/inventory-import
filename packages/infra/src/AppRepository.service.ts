/**
 * A separate Git history for each app. Record data lives outside this service.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { WorkflowDefinition } from "@beep/workflow/WorkflowDefinition"
import type { DefinitionNotFound, DefinitionRefused, VersionTaken } from "@beep/workflow/WorkflowErrors"

import type { AppBranch, AppId, AppVersion, HistoryUnavailable } from "./AppHistory.schema.ts"
import { $I } from "./internal/identity.ts"

type History<A, E = never> = Effect.Effect<A, HistoryUnavailable | E>

/**
 * Operations on the published branch and its drafts.
 *
 * @category services
 */
export class AppRepository extends Context.Service<
  AppRepository,
  {
    readonly create: (app: AppId) => History<void>
    readonly commit: (
      app: AppId,
      branch: AppBranch,
      definition: WorkflowDefinition
    ) => History<AppVersion, DefinitionRefused | VersionTaken>
    readonly head: (app: AppId, branch: AppBranch) => History<AppVersion>
    readonly read: (app: AppId, version: AppVersion) => History<WorkflowDefinition>
    readonly draft: (app: AppId, branch: AppBranch) => History<AppVersion>
    readonly publish: (app: AppId, branch: AppBranch) => History<AppVersion>
    readonly revert: (app: AppId, version: AppVersion) => History<AppVersion>
    readonly lookup: (app: AppId, id: string, version: number) => History<WorkflowDefinition, DefinitionNotFound>
    readonly exportHistory: (app: AppId, mirror: URL) => History<void>
  }
>()($I.id("AppRepository")) {}
