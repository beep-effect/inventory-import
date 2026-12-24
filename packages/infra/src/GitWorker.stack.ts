/**
 * Staging's Git stack entry declares the Worker and serves as its bundle entry. Only the source mirror accepts
 * Git requests. The deploy credential grants no access to another repository, the management API or internal
 * hashing. Without that credential the Git Worker has no public address.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Mac from "effect/crypto/Mac"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import * as Cloudflare from "@alchemy.run/cloudflare"
import { BlobStoreR2 } from "@alchemy.run/git/BlobStoreR2"
import { Engine } from "@alchemy.run/git/Engine"
import { HasherInline } from "@alchemy.run/git/Hasher/Hasher"
import { RegistryDurableObject } from "@alchemy.run/git/RegistryObject"
import { ApiHandlersLive, GIT_WORKER_OPTIONS, Handlers, ReposDurableObject } from "@alchemy.run/git/Server"
import * as Alchemy from "alchemy"
import type { WorkerBuildOptions } from "alchemy/Workers/Workerd/Bundle"

import { catalogueGit } from "./internal/catalogueGit.ts"
import { $I } from "./internal/identity.ts"

/**
 * The credential supplied at declaration time for staging mirror access.
 *
 * @category services
 */
export const MirrorCredential = Context.Reference<O.Option<Redacted.Redacted<string>>>($I.id("MirrorCredential"), {
  defaultValue: O.none
})

// Worker props also run inside the bundle, where the deployment context is absent.
const development = Effect.serviceOption(Alchemy.AlchemyContext).pipe(
  Effect.map((context) => O.exists(context, (value) => value.dev))
)
const objects = Effect.gen(function* () {
  const dev = yield* development
  return yield* Cloudflare.R2.Bucket("GitObjects", { forceDestroy: dev }).pipe(Alchemy.RemovalPolicy.protect(!dev))
})
const validToken = S.is(S.String.check(S.isPattern(/^[A-Za-z0-9_-]{32,}$/)))
const validCredential = (token: Redacted.Redacted<string>) => token.pipe(Redacted.value, validToken)
const bearer = "Bearer "
const encoder = new TextEncoder()

const mirror = { owner: "beep-effect", repo: "inventory-import" }

// A name in the registry is allocated only on authenticated discovery. A concurrent creator owns the same mirror.
const mirrorRoutes = Layer.unwrap(
  Effect.gen(function* () {
    const { protocol } = yield* Handlers
    const git = yield* Engine
    const prepare = git.repositories.get(mirror).pipe(
      Effect.asVoid,
      Effect.catchTag("RepoNotFound", () =>
        git.repositories.create({ owner: mirror.owner, name: mirror.repo }).pipe(
          Effect.asVoid,
          Effect.catchTag("RepoAlreadyExists", () => Effect.void)
        )
      )
    )
    const advertise = Effect.gen(function* () {
      const ready = yield* Effect.result(prepare)
      if (Result.isFailure(ready)) return HttpServerResponse.empty({ status: 503 })
      return yield* protocol.infoRefs()
    })
    return Layer.mergeAll(
      HttpRouter.add("GET", "/:owner/:repo/info/refs", advertise),
      HttpRouter.add("POST", "/:owner/:repo/git-upload-pack", protocol.uploadPack()),
      HttpRouter.add("POST", "/:owner/:repo/git-receive-pack", protocol.receivePack())
    )
  })
)

const gitServices = ApiHandlersLive.pipe(
  Layer.provideMerge(ReposDurableObject),
  Layer.provideMerge(RegistryDurableObject),
  Layer.provide(HasherInline),
  Layer.provideMerge(BlobStoreR2(objects)),
  Layer.provide(Cloudflare.R2.ReadWriteBucketBinding)
)

const mirrorPath = `/${mirror.owner}/${mirror.repo}.git`
const authorized = ({
  request,
  token
}: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly token: Redacted.Redacted<string>
}) => {
  const authorization = Headers.get(request.headers, "authorization")
  if (O.isNone(authorization) || !Str.startsWith(authorization.value, bearer)) return false
  const supplied = Str.slice(bearer.length)(authorization.value)
  return Mac.timingSafeEqual(encoder.encode(supplied), encoder.encode(Redacted.value(token)))
}

const mirrorOperations = [
  `GET ${mirrorPath}/info/refs?service=git-upload-pack`,
  `GET ${mirrorPath}/info/refs?service=git-receive-pack`,
  `POST ${mirrorPath}/git-upload-pack`,
  `POST ${mirrorPath}/git-receive-pack`
]
const mirrorRequest = (request: HttpServerRequest.HttpServerRequest) =>
  O.exists(HttpServerRequest.toURL(request), ({ pathname, search }) =>
    A.contains(mirrorOperations, `${request.method} ${pathname}${search}`)
  )

const runtime = Effect.gen(function* () {
  const services = yield* Layer.build(gitServices)
  const serve = yield* HttpRouter.toHttpEffect(mirrorRoutes.pipe(Layer.provide(Layer.succeedContext(services))))
  const fetch = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const env = yield* Cloudflare.WorkerEnvironment
    const credential = yield* Config.Redacted("GIT_MIRROR_TOKEN").pipe(
      Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(env)),
      Effect.option
    )
    if (
      !mirrorRequest(request) ||
      !O.exists(credential, (token) => validCredential(token) && authorized({ request, token }))
    ) {
      return HttpServerResponse.empty({ status: 404 })
    }
    return yield* serve
  })
  return {
    fetch: Effect.scoped(fetch),
    catalogue: (input: unknown) => catalogueGit(input).pipe(Effect.provideContext(services))
  }
})

// This Worker has its own Rolldown build, independent of the site's Vite build. Check every emitted chunk,
// including lazy imports and dependencies left external by the bundler.
const build: WorkerBuildOptions = {
  input: {
    plugins: [
      {
        name: "inventory:git-worker-providers",
        generateBundle(_options, bundle) {
          const provider = Str.match(
            /@(?:alchemy\.run[\\/](?:aws|kubernetes)|distilled\.cloud[\\/]anthropic)(?![\w.-])/u
          )
          for (const file of R.values(bundle)) {
            if (file.type !== "chunk") continue
            const inputs = [...file.moduleIds, ...file.imports, ...file.dynamicImports, file.code]
            if (A.some(inputs, (input) => O.isSome(provider(input)))) {
              this.error(`Git Worker chunk ${file.fileName} includes an AWS, Kubernetes or Anthropic provider.`)
            }
          }
          this.info("Checked the Git Worker for AWS, Kubernetes and Anthropic provider runtimes.")
        }
      }
    ]
  }
}

/**
 * Host the registry, repository objects and R2 packs together. Only staging publishes the source mirror.
 *
 * @category programs
 */
export default class GitWorker extends Cloudflare.Worker<GitWorker>()(
  "GitWorker",
  Effect.gen(function* () {
    const configured = yield* MirrorCredential
    const credential = O.filter(configured, validCredential)
    const dev = yield* development
    return {
      ...GIT_WORKER_OPTIONS,
      main: import.meta.url,
      build,
      ...(dev ? {} : { name: "inventory-git-staging" }),
      workersDev: O.isSome(credential),
      dev: { port: 1341 },
      env: {
        ...GIT_WORKER_OPTIONS.env,
        ...O.match(credential, {
          onNone: () => ({}),
          onSome: (token) => ({ GIT_MIRROR_TOKEN: token })
        })
      }
    }
  }),
  runtime
) {}
