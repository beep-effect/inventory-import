/**
 * Verify a preview or staging deployment and provision the named operator through Cloudflare D1.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as HttpClient from "effect/http/HttpClient"

import { Credentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"
import * as Workers from "@distilled.cloud/cloudflare/workers"
import { hashPassword } from "better-auth/crypto"

import type { CommandFailed } from "../../Cli.errors.ts"
import { failed, holds } from "../Auth/TrialSite.task.ts"
import { confirmTrialD1Database, readStage } from "../Auth/TrialStageDb.task.ts"
import { SeedAuthStore, type SeedDeployment, SeedModelBinding, SeedOperatorStanding } from "./Seed.schema.ts"
import { SeedProvisioning, type SeedProvisioningShape } from "./SeedProvisioning.service.ts"

const userId = "usr_seed_operator"
const accountId = "acc_seed_operator"
const missingRoster = "The deployed Workers must both bind the stage's D1 roster."

type CloudflareRead = Credentials | HttpClient.HttpClient
type WorkerBindings = Workers.ScriptsScriptAndVersionSettingsGetResponseBindingsList
type SeedTarget = { readonly deployment: SeedDeployment; readonly cloudAccount: string }

/** Refuse deployments whose sign-in store cannot be provisioned by this seed. @category programs */
export const requireSeedD1 = (deployment: SeedDeployment): Effect.Effect<void, CommandFailed> =>
  holds({
    ok: !SeedAuthStore.is.Postgres(deployment.seedAuthStore),
    message: "Staging uses PostgreSQL for sign-in. The seed needs an approved provisioner for that store."
  })

/** Check that the expected workers.dev address belongs to the account and is enabled. */
const verifyRoute = Effect.fnUntraced(function* (
  input: SeedTarget
): Effect.fn.Return<void, CommandFailed, CloudflareRead> {
  const { deployment, cloudAccount } = input
  const scriptName = deployment.seedSiteWorker
  const domain = yield* Workers.getSubdomain({ accountId: cloudAccount }).pipe(
    readStage("Cloudflare could not confirm the seed account's workers.dev address.")
  )
  yield* holds({
    ok: deployment.url.href === `https://${scriptName}.${domain.subdomain}.workers.dev/`,
    message: "The seed site address does not match the Worker in the stage's Cloudflare account."
  })
  const route = yield* Workers.getScriptSubdomain({ accountId: cloudAccount, scriptName }).pipe(
    readStage("Cloudflare could not confirm the seed site's workers.dev route.")
  )
  yield* holds({ ok: route.enabled, message: "The seed site's workers.dev route is disabled." })
})

/** Read the deployed bindings while preserving an omitted binding list. */
const readBindings = (input: {
  readonly accountId: string
  readonly scriptName: string
}): Effect.Effect<O.Option<WorkerBindings>, CommandFailed, CloudflareRead> =>
  Workers.getScriptScriptAndVersionSetting(input).pipe(
    readStage("Cloudflare could not confirm the seed stage's Worker bindings."),
    Effect.map((settings) => O.fromNullishOr(settings.bindings))
  )

/** Check the store and operator bindings in their original failure order. */
const verifyWorkerBindings = Effect.fnUntraced(function* (input: {
  readonly bindings: WorkerBindings
  readonly rosterId: string
}): Effect.fn.Return<void, CommandFailed> {
  const { bindings, rosterId } = input
  yield* holds({
    ok: !A.some(bindings, (binding) => binding.name === "AUTH_DATABASE"),
    message: "A deployed Worker binds PostgreSQL for sign-in. The D1 seed cannot provision its operator."
  })
  yield* holds({
    ok: A.some(
      bindings,
      (binding) => binding.type === "d1" && binding.name === "DB" && binding.databaseId === rosterId
    ),
    message: missingRoster
  })
  yield* holds({
    ok: A.some(bindings, (binding) => binding.name === "AUTH_OPERATOR_EMAILS"),
    message: "A deployed Worker has no operator list. Deploy with SEED_OPERATOR_EMAIL before seeding."
  })
})

/** Resolve the private model from the first MODEL binding and read both Workers' settings. */
const verifyBindings = Effect.fnUntraced(function* (
  input: SeedTarget
): Effect.fn.Return<void, CommandFailed, CloudflareRead> {
  const { deployment, cloudAccount } = input
  const site = yield* readBindings({ accountId: cloudAccount, scriptName: deployment.seedSiteWorker })
  const model = site.pipe(
    O.flatMap((bindings) => A.findFirst(bindings, (binding) => binding.name === "MODEL")),
    O.flatMap(SeedModelBinding.decodeOption)
  )
  if (O.isNone(model)) return yield* failed("The deployed site has no private model binding.")
  const modelBindings = yield* readBindings({ accountId: cloudAccount, scriptName: model.value.service })
  for (const bindings of [site, modelBindings]) {
    yield* bindings.pipe(
      O.match({
        onNone: () => Effect.fail(failed(missingRoster)),
        onSome: (bindings) => verifyWorkerBindings({ bindings, rosterId: deployment.seedRosterId })
      })
    )
  }
})

/** Compare Alchemy output with the live Worker route and the live auth and roster bindings. */
const verify = Effect.fnUntraced(function* (input: SeedTarget): Effect.fn.Return<void, CommandFailed, CloudflareRead> {
  yield* requireSeedD1(input.deployment)
  yield* verifyRoute(input)
  yield* verifyBindings(input)
  yield* confirmTrialD1Database({ accountId: input.cloudAccount, databaseId: input.deployment.seedRosterId })
})

/** Capture the verified target and Cloudflare services for the operator provisioner. @category programs */
export const makeProvisioner = Effect.fnUntraced(function* (
  input: SeedTarget
): Effect.fn.Return<SeedProvisioningShape, CommandFailed, CloudflareRead> {
  yield* verify(input)
  const client = yield* HttpClient.HttpClient
  const credentials = yield* Credentials
  const target = { accountId: input.cloudAccount, databaseId: input.deployment.seedRosterId }

  const ensureOperator: SeedProvisioningShape["ensureOperator"] = Effect.fnUntraced(
    function* (operator): Effect.fn.Return<void, CommandFailed> {
      const email = Redacted.value(operator.email)
      const provision = Effect.gen(function* () {
        const standing = Effect.gen(function* () {
          const result = yield* D1.queryDatabase({
            ...target,
            sql: `SELECT
                (SELECT count(*) FROM "user" WHERE id = ?1 OR lower(email) = ?2) AS users,
                (SELECT count(*) FROM account WHERE id = ?3 OR userId = ?1 OR
                  (providerId = 'credential' AND accountId = ?1)) AS accounts,
                (SELECT count(*) FROM "user" AS u JOIN account AS a ON a.userId = u.id
                  WHERE u.id = ?1 AND u.email = ?2 AND u.emailVerified = 1 AND a.id = ?3
                    AND a.accountId = u.id AND a.providerId = 'credential' AND length(a.password) > 0
                    AND NOT EXISTS (SELECT 1 FROM member WHERE userId = u.id)) AS ready`,
            params: [userId, email, accountId]
          }).pipe(readStage("Could not read the reserved operator in D1."))
          const rows = A.findFirst(result.result, (statement) => statement.success === true)
          if (O.isNone(rows)) return yield* failed("D1 did not acknowledge the operator read.")
          const [status] = yield* SeedOperatorStanding.decode(rows.value.results).pipe(
            readStage("D1 did not return the expected operator standing.")
          )
          return status
        })
        const before = yield* standing
        const ready = ({ users, accounts, ready }: SeedOperatorStanding) => users === 1 && accounts === 1 && ready === 1
        if (ready(before)) return
        yield* holds({
          ok: before.users === 0 && before.accounts === 0,
          message:
            "The configured operator address or reserved operator ids already belong to a different or incomplete account."
        })

        const passwordHash = yield* Effect.tryPromise({
          try: () => operator.password.pipe(Redacted.value, hashPassword),
          catch: () => failed("Could not prepare the operator's password hash.")
        })
        // D1 runs both inserts in one batch. Collision with another identity fails a constraint
        // and rolls the batch back. Read back even if another seed run won the insert.
        const inserted = yield* D1.queryDatabase({
          ...target,
          batch: [
            {
              sql: `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
                  SELECT CASE WHEN EXISTS (SELECT 1 FROM "user" WHERE lower(email) = ?2)
                    OR EXISTS (SELECT 1 FROM account WHERE id = ?3 OR userId = ?1 OR
                      (providerId = 'credential' AND accountId = ?1))
                    THEN NULL ELSE ?1 END, 'Seed Operator', ?2, 1,
                    strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
              params: [userId, email, accountId]
            },
            {
              sql: `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
                  VALUES (?, ?, 'credential', ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
              params: [accountId, userId, userId, passwordHash]
            }
          ]
        }).pipe(readStage("D1 could not insert the reserved operator and credential."), Effect.result)
        const after = yield* standing
        if (ready(after)) return
        if (Result.isFailure(inserted)) return yield* inserted.failure
        return yield* failed("D1 did not confirm the verified operator and its credential after insertion.")
      })
      yield* provision.pipe(
        Effect.provideService(HttpClient.HttpClient, client),
        Effect.provideService(Credentials, credentials)
      )
    }
  )
  return SeedProvisioning.of({ ensureOperator })
})

/** Build the seed provisioner with the stage's deploy credentials and verified D1 roster. @category layers */
export const seedD1Layer = (input: SeedTarget): Layer.Layer<SeedProvisioning, CommandFailed, CloudflareRead> =>
  makeProvisioner(input).pipe(Layer.effect(SeedProvisioning))
