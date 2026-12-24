/**
 * Names the database and sign-in settings the infrastructure stack binds to the model Worker. Both Workers use the
 * same database and signing secret, and agree on whether cookies require HTTPS. The dedicated authentication trial
 * also receives an uncached Hyperdrive binding. Where the stack names operators, both Workers read the same operator
 * list, so the model's Worker knows a named operator's own session. Bundled Workers read their bindings from the
 * execution environment.
 * In local development both Workers receive the same OTLP endpoint and headers. Where the stack is given a GitHub
 * token for the knowledge model, the model's Worker alone reads the repository with it.
 *
 * **Details**
 *
 * decision: 2026-11-27-model-database-declaration
 * decision: 2026-12-16-the-models-worker-reads-the-operator-list-itself
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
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
import { knowledgeGitHubSettings } from "@inventory/knowledge-host/KnowledgeGitHub"

import { $I } from "./internal/identity.ts"

/**
 * The binding the site's D1 database is under, on this Worker as on the site's.
 *
 * @category constants
 */
export const databaseBinding = "DB"

/**
 * The setting the site's signing secret is under, on this Worker as on the site's.
 *
 * @category constants
 */
export const secretBinding = "BETTER_AUTH_SECRET"

/**
 * The setting the key that signs the models' receipts is under: a secret the stack makes on the first deploy and keeps
 * in its state, so a member's read can wait for a write the server's Api took.
 *
 * @category constants
 */
export const receiptKeyBinding = "RECEIPT_KEY"

/**
 * The setting that says whether the site's cookie is a Secure one: `"true"` or `"false"`.
 *
 * @category constants
 */
export const secureCookiesBinding = "BETTER_AUTH_SECURE_COOKIES"

/**
 * The setting the stage's named operators are under: a comma-separated list of emails, the same list the site's
 * Worker reads, so the access model's `AdminSession` finds the operators the site does.
 *
 * @category constants
 */
export const operatorsBinding = "AUTH_OPERATOR_EMAILS"

/**
 * The bindings the stack hands this Worker, under the names this Worker reads: the stack gives the values, never the
 * names, so a binding cannot be renamed on one side only.
 *
 * **Example** (In the stack, as it yields the Worker)
 *
 * ```ts
 * import { modelWorkerEnv } from "./Bindings.rules.ts"
 *
 * const env = modelWorkerEnv({ database: "inventory", secret: "example", receiptKey: "example", secureCookies: true })
 * env.BETTER_AUTH_SECURE_COOKIES // => "true"
 * ```
 *
 * @category constructors
 */
export const modelWorkerEnv = (bound: {
  readonly database: Cloudflare.WorkerBindingResource
  readonly secret: Cloudflare.WorkerBindingResource
  readonly receiptKey: Cloudflare.WorkerBindingResource
  readonly secureCookies: boolean
  readonly retainedCopy?: boolean
  readonly authDatabase?: Cloudflare.Hyperdrive.Connection
  readonly operators?: Redacted.Redacted<string>
  readonly localTelemetry?: {
    readonly endpoint: Redacted.Redacted<string>
    readonly headers?: Redacted.Redacted<string>
  }
  readonly ai?: {
    readonly model: string
    readonly fallbackModels: string
    readonly key?: Cloudflare.WorkerBindingResource
  }
  readonly catalogue?: Cloudflare.WorkerBindingResource
  readonly scoreKey?: Cloudflare.WorkerBindingResource
  readonly channelToken?: Cloudflare.WorkerBindingResource
  readonly noticeKey?: Cloudflare.WorkerBindingResource
  readonly knowledge?: {
    readonly token: Cloudflare.WorkerBindingResource
    readonly organization: string
  }
}): Cloudflare.WorkerBindingProps => ({
  // The repository the knowledge model reads its evidence, probes and plans from, read by `knowledgeGitHubSource`.
  ...O.match(O.fromUndefinedOr(bound.knowledge), {
    onNone: () => ({}),
    onSome: ({ token, organization }) => ({
      [knowledgeGitHubSettings.token]: token,
      [knowledgeGitHubSettings.organization]: organization,
      [knowledgeGitHubSettings.owner]: "beep-effect",
      [knowledgeGitHubSettings.repo]: "inventory-import"
    })
  }),
  // The model a suggestion pass asks: the same ids and key the site is given, read by `aiSettings`.
  ...O.match(O.fromUndefinedOr(bound.ai), {
    onNone: () => ({}),
    onSome: ({ model, fallbackModels, key }) => ({
      AI_MODEL: model,
      AI_FALLBACK_MODELS: fallbackModels,
      ...R.getSomes({ OPENROUTER_API_KEY: O.fromUndefinedOr(key) })
    })
  }),
  // Staging alone binds the private Git Worker for organization import history.
  ...R.getSomes({ CATALOGUE: O.fromUndefinedOr(bound.catalogue) }),
  // The key the Decider scores a model fix with, read by `DeciderFromSettings`; none, and no fix shows a score.
  ...R.getSomes({ TYPESAFE_AI_API_KEY: O.fromUndefinedOr(bound.scoreKey) }),
  // The token the team channel's notice is posted with, read by `TeamChannelFromSettings`; none, and no channel is told.
  ...R.getSomes({ DISCORD_BOT_TOKEN: O.fromUndefinedOr(bound.channelToken) }),
  ...(bound.retainedCopy === true ? { AUTH_RETAINED_COPY: "true" } : {}),
  // The key import and membership notices are sent with, read by `NoticeMailersFromSettings`; none, and none is sent.
  ...R.getSomes({ NOTICE_RESEND_KEY: O.fromUndefinedOr(bound.noticeKey) }),
  ...R.getSomes({ AUTH_DATABASE: O.fromUndefinedOr(bound.authDatabase) }),
  ...R.getSomes({ [operatorsBinding]: O.fromUndefinedOr(bound.operators) }),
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
  [receiptKeyBinding]: bound.receiptKey,
  [secureCookiesBinding]: bound.secureCookies ? "true" : "false"
})

/**
 * The bindings the stack gives the model's Worker, by name: none unless the stack provides them, as it does when it
 * declares the Worker.
 *
 * @category services
 */
export const ModelWorkerEnv = Context.Reference<Cloudflare.WorkerBindingProps>($I.id("ModelWorkerEnv"), {
  defaultValue: () => ({})
})

/**
 * The name the stack gives the model's Worker: on a personal stage a fixed one, so a restart of `bun run dev` finds
 * the Durable Objects' records where the last start left them; none, and Alchemy makes its own.
 *
 * @category services
 */
export const ModelWorkerName = Context.Reference<O.Option<string>>($I.id("ModelWorkerName"), {
  defaultValue: O.none
})

/**
 * The Worker's props with the stack's bindings as its `env`, and the name the stack gives it, if any.
 *
 * @category constructors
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
 * @category getters
 */
export const boundDatabase = (env: R.ReadonlyRecord<string, unknown>) =>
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
