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
export interface AppRepositoryShape {
  readonly source: (pin: { readonly app: AppId; readonly version: AppVersion }) => History<string>
  readonly create: (app: AppId) => History<void>
  readonly commit: (input: {
    readonly app: AppId
    readonly branch: AppBranch
    readonly definition: WorkflowDefinition
    readonly source?: string
  }) => History<AppVersion, DefinitionRefused | VersionTaken>
  readonly head: (input: { readonly app: AppId; readonly branch: AppBranch }) => History<AppVersion>
  readonly read: (input: { readonly app: AppId; readonly version: AppVersion }) => History<WorkflowDefinition>
  readonly draft: (input: { readonly app: AppId; readonly branch: AppBranch }) => History<AppVersion>
  readonly publish: (input: { readonly app: AppId; readonly branch: AppBranch }) => History<AppVersion>
  readonly revert: (input: { readonly app: AppId; readonly version: AppVersion }) => History<AppVersion>
  readonly lookup: (input: {
    readonly app: AppId
    readonly id: string
    readonly version: number
  }) => History<WorkflowDefinition, DefinitionNotFound>
  readonly exportHistory: (input: { readonly app: AppId; readonly mirror: URL }) => History<void>
}

/**
 * The history of each app, independent of its records.
 *
 * @category services
 */
export class AppRepository extends Context.Service<AppRepository, AppRepositoryShape>()($I.id("AppRepository")) {}
