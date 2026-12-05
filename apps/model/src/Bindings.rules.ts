/**
 * What the model's Worker is bound to beyond its own Durable Objects, as the stack hands it: the site's D1 database
 * (`DB`), the site's sign-in secret (`BETTER_AUTH_SECRET`) and whether the site's cookie is a Secure one
 * (`BETTER_AUTH_SECURE_COOKIES`). The database stays declared in the stack (Benjamin, 2026-11-27, "Stay in
 * packages/infra"), which binds it to both Workers, so this app never declares it and never imports the stack: the
 * stack provides `ModelWorkerEnv` when it yields the Worker (`packages/infra/src/Inventory.stack.ts`). A Worker started
 * from its bundle reads its bindings from its own `env`, not from these props, so there the reference keeps its empty
 * default. The dedicated authentication trial also binds its uncached Hyperdrive connection as `AUTH_DATABASE`.
 * Local development gives Alchemy's runtime the same explicit OTLP endpoint and headers as the site's Worker.
 *
 * The one thing not to break: the names here are the names the stack binds, and the names the Worker reads
 * (`boundDatabase` and `SignIn.layer.ts`'s settings). A name that differs reads nothing, and every call fails, so the stack
 * names none of them: it hands its values to `modelWorkerEnv`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"

import type * as Cloudflare from "@alchemy.run/cloudflare"
import type { D1Database } from "@cloudflare/workers-types"

import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "./internal/identity.ts"

/** The binding the site's D1 database is under, on this Worker as on the site's. */
export const databaseBinding = "DB"

/** The setting the site's signing secret is under, on this Worker as on the site's (`SignIn.layer.ts` reads it). */
export const secretBinding = "BETTER_AUTH_SECRET"

/** The setting that says whether the site's cookie is a Secure one (`SignIn.layer.ts` reads it): `"true"` or `"false"`. */
export const secureCookiesBinding = "BETTER_AUTH_SECURE_COOKIES"

/**
 * The bindings the stack hands this Worker, under the names this Worker reads: the stack gives the values, never the
 * names, so a binding cannot be renamed on one side only.
 *
 * **Example** (In the stack, as it yields the Worker)
 *
 * ```ts broken
 * ModelWorker.pipe(
 *   Effect.provideService(ModelWorkerEnv, modelWorkerEnv({ database, secret: signInSecret.text, secureCookies: !dev }))
 * )
 * ```
 *
 * @category constructors
 */
export const modelWorkerEnv = (bound: {
  readonly database: Cloudflare.WorkerBindingResource
  readonly secret: Cloudflare.WorkerBindingResource
  readonly secureCookies: boolean
  readonly authDatabase?: Cloudflare.Hyperdrive.Connection
  readonly localTelemetry?: {
    readonly endpoint: Redacted.Redacted<string>
    readonly headers?: Redacted.Redacted<string>
  }
}): Cloudflare.WorkerBindingProps => ({
  ...R.getSomes({ AUTH_DATABASE: O.fromUndefinedOr(bound.authDatabase) }),
  ...O.match(O.fromUndefinedOr(bound.localTelemetry), {
    onNone: () => ({}),
    onSome: ({ endpoint, headers }) => ({
      OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
      OTEL_SERVICE_NAME: "inventory-model",
      ...R.getSomes({ OTEL_EXPORTER_OTLP_HEADERS: O.fromUndefinedOr(headers) })
    })
  }),
  [databaseBinding]: bound.database,
  [secretBinding]: bound.secret,
  [secureCookiesBinding]: bound.secureCookies ? "true" : "false"
})

/**
 * The bindings the stack gives the model's Worker, by name: none unless the stack provides them, as it does when it
 * declares the Worker.
 *
 * @category references
 */
export const ModelWorkerEnv = Context.Reference<Cloudflare.WorkerBindingProps>($I.id("ModelWorkerEnv"), {
  defaultValue: () => ({})
})

/**
 * The name the stack gives the model's Worker: on a personal stage a fixed one, so a restart of `bun run dev` finds
 * the Durable Objects' records where the last start left them; none, and Alchemy makes its own.
 *
 * @category references
 */
export const ModelWorkerName = Context.Reference<O.Option<string>>($I.id("ModelWorkerName"), {
  defaultValue: O.none
})

/**
 * The Worker's props with the stack's bindings as its `env`, and the name the stack gives it, if any.
 *
 * @category behaviour
 */
export const bindingsFromStack = Effect.fnUntraced(function* <Props extends object>(
  props: Props
): Effect.fn.Return<Props & { readonly env: Cloudflare.WorkerBindingProps; readonly name?: string }> {
  const env = yield* ModelWorkerEnv
  const name = yield* ModelWorkerName
  return { ...props, env, ...O.match(name, { onNone: () => ({}), onSome: (given) => ({ name: given }) }) }
})

/** A D1 binding as workerd hands it: an object that prepares statements and runs a batch. */
const isD1Database = (binding: unknown): binding is D1Database =>
  P.hasProperty(binding, "prepare") &&
  P.isFunction(binding.prepare) &&
  P.hasProperty(binding, "batch") &&
  P.isFunction(binding.batch)

/**
 * The site's D1 database from the Worker's `env`, read in each execution, since a Worker's `env` is filled once it
 * runs. A Worker the stack did not bind it to has none: a fault of the deploy, not of the request, so the call ends
 * as a 500.
 *
 * @category behaviour
 */
export const boundDatabase = (env: Readonly<Record<string, unknown>>) =>
  Effect.suspend(() =>
    R.get(env, databaseBinding).pipe(
      O.filter(isD1Database),
      O.match({
        onNone: () =>
          Effect.die(Invariant.make({ message: `The model's Worker has no D1 database bound as ${databaseBinding}.` })),
        onSome: Effect.succeed
      })
    )
  )
