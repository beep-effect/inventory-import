/**
 * Staging's PostgreSQL store for Better Auth: a Neon project of its own, a branch carrying the same migrations as the
 * integration stage's, and an uncached Hyperdrive in front of it, all protected from removal.
 *
 * **Details**
 *
 * Declared from the `Standby` phase on, before either Worker binds it, so the tables can be copied from D1 and read
 * back first (goals/better-auth-plugins, step 20). Protected: a plan that would delete or replace any of the three
 * stops before anything is applied, so neither a rollback nor a deploy without the phase variable can lose the
 * accounts it holds. Removing it on purpose is a deploy without `protect()` first.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Path from "effect/Path"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Neon from "@alchemy.run/neon"
import * as Alchemy from "alchemy"

import { StagingAuthStore, stagingAuthStoreVariable } from "../Stage.schema.ts"

/**
 * The Neon organization staging's project belongs to.
 *
 * @category constants
 */
export const stagingAuthNeonOrgVariable = "STAGING_AUTH_NEON_ORG"

/**
 * Where staging keeps Better Auth's tables at this deploy: the phase variable, D1 when unset.
 *
 * @category programs
 */
export const stagingAuthStorePhase = Config.schema(StagingAuthStore, stagingAuthStoreVariable).pipe(
  Config.withDefault(StagingAuthStore.Enum.D1)
)

/**
 * Declares staging's Neon project, its migrated branch and the uncached Hyperdrive in front of it, protected.
 *
 * @category programs
 */
export const stagingAuthStore = Effect.gen(function* () {
  const orgId = yield* Config.NonEmptyString(stagingAuthNeonOrgVariable)
  const path = yield* Path.Path
  const project = yield* Neon.Project("StagingAuthProject", { orgId, defaultBranchName: "staging-auth-root" })
  const branch = yield* Neon.Branch("StagingAuthBranch", {
    project,
    parentBranch: { branchId: project.defaultBranchId },
    initSource: "parent-data",
    migrations: path.resolve(import.meta.dirname, "../../auth-integration/postgres")
  })
  const connection = yield* Cloudflare.Hyperdrive.Connection("StagingAuthDatabase", {
    origin: branch.origin,
    caching: { disabled: true }
  })
  return { project, branch, connection }
}).pipe(Alchemy.RemovalPolicy.protect(), Effect.withSpan("StagingAuthStore.stack"))
