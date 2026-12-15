/**
 * Private preview service. Only the host receives the Artifacts namespace and loader.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { ArtifactsRepo, Fetcher, WorkerLoader, AbortSignal as WorkerSignal } from "@cloudflare/workers-types"

import { HistoryUnavailable } from "../AppHistory.schema.ts"
import type { SandboxExecutor } from "../AppLoader.service.ts"
import { AppLoader } from "../AppLoader.service.ts"
import type { AppRepositoryShape } from "../AppRepository.service.ts"
import { PublishedApp, SandboxLimits, SandboxRefused } from "../AppSandbox.schema.ts"

interface Bindings {
  readonly APP_HISTORY: { readonly get: (name: string) => Promise<ArtifactsRepo & Disposable> }
  readonly LOADER: WorkerLoader
  readonly CATALOGUE: Fetcher
}

const limits = SandboxLimits.make({ cpuMs: 10, subRequests: 2, timeMs: 3000 })

// A draft commit is not a publication. Traverse from main, then read only by immutable hash.
const repositoryFor = (namespace: Bindings["APP_HISTORY"]): Pick<AppRepositoryShape, "source"> => {
  const source: AppRepositoryShape["source"] = ({ app, version }) =>
    Effect.scoped(
      Effect.gen(function* () {
        const unavailable = () => HistoryUnavailable.make({ app })
        const repo = yield* Effect.acquireDisposable(
          Effect.tryPromise({ try: () => namespace.get(app), catch: unavailable })
        )
        let offset = 0
        while (true) {
          const page = yield* Effect.tryPromise({
            try: () => repo.log({ ref: "main", offset, limit: 100 }),
            catch: unavailable
          })
          if (A.isReadonlyArrayEmpty(page)) return yield* unavailable()
          if (A.some(page, (entry) => entry.hash === version)) break
          offset += page.length
        }
        const blob = yield* Effect.tryPromise({
          try: () => repo.readFile({ ref: version, path: "app.mjs" }),
          catch: unavailable
        })
        const content = yield* Effect.fromOption(O.fromNullishOr(blob), unavailable)
        return yield* Effect.tryPromise({ try: () => content.text(), catch: unavailable })
      })
    )
  return { source }
}

// Workers and Node declare different listener signatures for the same platform signal.
const isWorkerSignal = (value: unknown): value is WorkerSignal => value instanceof AbortSignal

const executorFor = ({ LOADER, CATALOGUE }: Bindings): SandboxExecutor => ({
  execute: ({ key, source, limits }) =>
    Effect.scoped(
      Effect.gen(function* () {
        const signal = yield* Effect.abortSignal
        if (!isWorkerSignal(signal)) return yield* SandboxRefused.make({})
        const result = yield* Effect.tryPromise({
          try: () => {
            const worker = LOADER.get(key, () => ({
              compatibilityDate: "2026-11-01",
              limits: { cpuMs: limits.cpuMs, subRequests: limits.subRequests },
              mainModule: "app.mjs",
              modules: { "app.mjs": { js: source } },
              globalOutbound: null,
              env: { CATALOGUE }
            }))
            const guest = worker.getEntrypoint(undefined, {
              limits: { cpuMs: limits.cpuMs, subRequests: limits.subRequests }
            })
            return guest.fetch("https://sandbox.test/", { signal })
          },
          catch: () => SandboxRefused.make({})
        })
        return yield* Effect.tryPromise({ try: () => result.text(), catch: () => SandboxRefused.make({}) })
      })
    )
})

const handle = Effect.fn("AppLoader.handle")(function* (
  request: Request
): Effect.fn.Return<Response, SandboxRefused | S.SchemaError, AppLoader> {
  if (request.method !== "POST") return new Response(null, { status: 405 })
  const loader = yield* AppLoader
  const url = new URL(request.url)
  if (url.pathname === "/published") {
    const pin = yield* S.decodeUnknownEffect(PublishedApp)({
      app: url.searchParams.get("app"),
      version: url.searchParams.get("version")
    })
    const body = yield* loader.published(pin)
    return new Response(body)
  }
  if (url.pathname !== "/agent") return new Response(null, { status: 404 })
  const source = yield* Effect.tryPromise({ try: () => request.text(), catch: () => SandboxRefused.make({}) })
  const body = yield* loader.agent(source)
  return new Response(body)
})

/**
 * Runs one pinned publication or agent module for a trusted preview caller.
 *
 * @category constants
 */
export default {
  fetch(request: Request, env: Bindings) {
    const response = handle(request).pipe(
      Effect.provideService(
        AppLoader,
        AppLoader.make({ repository: repositoryFor(env.APP_HISTORY), executor: executorFor(env), limits })
      ),
      Effect.catchCause(() => Effect.succeed(new Response("Refused", { status: 422 })))
    )
    return Effect.runPromise(response)
  }
}
