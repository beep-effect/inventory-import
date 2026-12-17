/**
 * Without the patch, the deploy command cannot verify the retained resources in the plan it applies.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"

import * as Alchemy from "alchemy"
import { StackModuleLoader } from "alchemy/Alchemist/Entrypoint"
import * as AlchemyContext from "alchemy/AlchemyContext"
import * as Artifacts from "alchemy/Artifacts"
import * as Credentials from "alchemy/Auth/Credentials"
import * as Profile from "alchemy/Auth/Profile"
import { LoggingCli } from "alchemy/Cli/LoggingCli"
import { deployCommand } from "alchemy/Cli/commands/deploy"
import { UserInputError } from "alchemy/Cli/commands/errors"
import * as Interaction from "alchemy/Interaction"
import * as Provider from "alchemy/Provider"
import * as State from "alchemy/State"
import type { CreatedResourceState } from "alchemy/State/ResourceState"
import * as Platform from "alchemy/Util/PlatformServices"
import { vi } from "vitest"

type Props = { readonly revision: number }
type Attr = { readonly id: string }

const database = Alchemy.Resource<Alchemy.Resource<"Cloudflare.D1Database", Props, Attr>>("Cloudflare.D1Database")
const model = Alchemy.Resource<Alchemy.Resource<"Cloudflare.Worker", Props, Attr>>("Cloudflare.Worker")

/** Test fixture defect for an unexpected provider or process operation. */
class UnexpectedDeploymentAction extends S.TaggedError<UnexpectedDeploymentAction, { readonly brand: unique symbol }>()(
  "UnexpectedDeploymentAction",
  { message: S.String.pipe(S.annotateKey({ description: "What unexpected test operation was attempted" })) }
) {}

const unexpected = (message: string) => Effect.die(UnexpectedDeploymentAction.make({ message }))
const credentials = Layer.provide(Credentials.CredentialsStoreLive, Platform.PlatformServices)
const profiles = Layer.provide(Profile.ProfileStoreLive, Layer.mergeAll(credentials, Platform.PlatformServices))
const services = Layer.mergeAll(
  Layer.succeed(AlchemyContext.AlchemyContext, { dotAlchemy: ".", dev: false, adopt: false, updateStateStore: false }),
  Layer.succeed(Artifacts.ArtifactStore, Artifacts.createArtifactStore()),
  credentials,
  profiles,
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(() => unexpected("A synthetic deploy attempted an HTTP request"))
  ),
  Interaction.layerNonInteractive(),
  LoggingCli
).pipe(Layer.provideMerge(Platform.PlatformServices))

const priorState = ({
  fqn,
  resourceType
}: {
  readonly fqn: string
  readonly resourceType: string
}): CreatedResourceState => ({
  fqn,
  logicalId: fqn,
  resourceType,
  instanceId: fqn,
  providerVersion: 0,
  status: "created",
  namespace: undefined,
  downstream: [],
  bindings: [],
  removalPolicy: "protect",
  props: { revision: 1 },
  attr: { id: fqn }
})

/** An observed event, followed by the storage the command allows the resource to gain. */
const withAdditions = (event: string) => (additions: ReadonlyArray<string> | undefined) =>
  A.join([event, ...A.flatten(A.fromNullishOr(additions))], " ")

const fixture = (options: {
  readonly reconciled: Ref.Ref<ReadonlyArray<string>>
  readonly retainModel: boolean
  readonly protectModel: boolean
  readonly offerModelAdoption: boolean
  readonly observe: (event: string) => Effect.Effect<void>
  readonly workerRefusal: O.Option<Provider.ProviderError>
  readonly workerCannotVerify?: boolean
  readonly modelRevision: number
}) => {
  const reconcile = ({
    fqn,
    retainPhysical,
    retainPhysicalAdditions
  }: {
    readonly fqn: string
    readonly retainPhysical?: boolean
    readonly retainPhysicalAdditions?: ReadonlyArray<string>
  }) =>
    Ref.update(options.reconciled, (applied) => [...applied, fqn]).pipe(
      Effect.andThen(options.observe(withAdditions(`reconcile ${fqn} ${retainPhysical}`)(retainPhysicalAdditions))),
      Effect.as({ id: fqn })
    )
  const verified = ({
    output,
    additions
  }: {
    readonly output: Attr
    readonly additions?: ReadonlyArray<string> | undefined
  }) => options.observe(withAdditions(`verify ${output.id}`)(additions))
  const read = ({ output }: { readonly output: Attr | undefined }) => Effect.succeed(output)
  const readModel = options.offerModelAdoption ? () => Effect.succeed({ id: "ModelWorker" }) : read
  const remove = () => unexpected("A protected resource was removed")
  const order = {
    Database: priorState({ fqn: "Database", resourceType: database.Type }),
    ...(options.retainModel ? { ModelWorker: priorState({ fqn: "ModelWorker", resourceType: model.Type }) } : {})
  }
  return Alchemy.Stack(
    "inventory",
    {
      providers: Layer.mergeAll(
        Provider.succeed(database, {
          read,
          reconcile,
          delete: remove,
          verifyPhysicalRetention: (output) => verified({ output })
        }),
        Provider.succeed(model, {
          read: readModel,
          reconcile,
          delete: remove,
          ...(options.workerCannotVerify === true
            ? {}
            : {
                verifyPhysicalRetention: (output, additions) =>
                  O.match(options.workerRefusal, {
                    onNone: () => verified({ output, additions }),
                    onSome: Effect.fail
                  })
              })
        })
      ),
      state: State.inMemoryState({ inventory: { staging: order } })
    },
    Effect.gen(function* () {
      yield* database("Database", { revision: 2 }).pipe(Alchemy.RemovalPolicy.protect())
      yield* model("ModelWorker", { revision: options.modelRevision }).pipe(
        Alchemy.RemovalPolicy.protect(options.protectModel)
      )
    })
  )
}

const knownRetentionRefusal = (reason: ConstructorParameters<typeof Provider.PhysicalRetentionError>[0]["reason"]) =>
  "PhysicalRetentionError" in Provider
    ? new Provider.PhysicalRetentionError({ reason })
    : new UserInputError({ message: "The provider has no physical retention error class" })

const run = Command.runWith(deployCommand, { version: "0.0.0", renderErrors: false })
type Run = ReturnType<typeof run>
type TestServices = Exclude<Effect.Services<Run>, Scope.Scope>
const args = ({ model, extra }: { readonly model: string; readonly extra: ReadonlyArray<string> }) => [
  "--stage",
  "staging",
  "--yes",
  "--retain-protected-resource",
  "Database=Cloudflare.D1Database",
  "--retain-protected-resource",
  model,
  ...extra,
  "--config",
  import.meta.filename
]

layer(services)("retention on the applied Alchemy plan", (it) => {
  it.effect(
    "applies the checked update while the existing protected model Worker requires no changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<Run>, TestServices> {
      const reconciled = yield* Ref.make<ReadonlyArray<string>>([])
      const events = yield* Ref.make<ReadonlyArray<string>>([])
      yield* run(args({ model: "ModelWorker=Cloudflare.Worker", extra: [] })).pipe(
        Effect.provideService(StackModuleLoader, {
          import: vi.fn<StackModuleLoader["import"]>().mockResolvedValue({
            default: fixture({
              reconciled,
              retainModel: true,
              protectModel: true,
              offerModelAdoption: false,
              modelRevision: 1,
              workerRefusal: O.none(),
              observe: (event) => Ref.update(events, (seen) => [...seen, event])
            })
          })
        }),
        Effect.scoped
      )
      const applied = yield* Ref.get(reconciled)
      expect(applied).toEqual(["Database"])
      const sequence = yield* Ref.get(events)
      expect(sequence).toEqual(["verify Database", "verify ModelWorker", "reconcile Database true"])
    })
  )

  it.effect(
    "gives each retained resource the additions its own flags name, at the check and at the update",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<Run>, TestServices> {
      const reconciled = yield* Ref.make<ReadonlyArray<string>>([])
      const events = yield* Ref.make<ReadonlyArray<string>>([])
      const extra = ["--allow-added-storage", "ModelWorker=First.Domain", "--allow-added-storage", "ModelWorker=Second"]
      yield* run(args({ model: "ModelWorker=Cloudflare.Worker", extra })).pipe(
        Effect.provideService(StackModuleLoader, {
          import: vi.fn<StackModuleLoader["import"]>().mockResolvedValue({
            default: fixture({
              reconciled,
              retainModel: true,
              protectModel: true,
              offerModelAdoption: false,
              modelRevision: 2,
              workerRefusal: O.none(),
              observe: (event) => Ref.update(events, (seen) => [...seen, event])
            })
          })
        }),
        Effect.scoped
      )
      const sequence = yield* Ref.get(events)
      expect(A.take(sequence, 2)).toEqual(["verify Database", "verify ModelWorker First.Domain Second"])
      expect(A.sort(A.drop(sequence, 2), Order.String)).toEqual([
        "reconcile Database true",
        "reconcile ModelWorker true First.Domain Second"
      ])
    })
  )

  const requiredWorker = "ModelWorker=Cloudflare.Worker"
  const privateProviderMessage = "synthetic credentials must not be rendered"
  const base = {
    retainModel: true,
    protectModel: true,
    offerModelAdoption: false,
    modelRevision: 1,
    required: requiredWorker,
    extra: [],
    observe: () => Effect.void,
    workerRefusal: O.none<Provider.ProviderError>(),
    refusal: "The deploy plan must keep the existing protected resource"
  }
  it.effect.each([
    { ...base, description: "creation of a missing Worker", retainModel: false },
    {
      ...base,
      description: "cold adoption of a Worker",
      retainModel: false,
      offerModelAdoption: true,
      extra: ["--adopt"]
    },
    { ...base, description: "a Worker without protection", protectModel: false },
    {
      ...base,
      description: "an unchanged Worker whose physical identity has changed",
      workerRefusal: O.some(knownRetentionRefusal("identityChanged")),
      refusal:
        "Cannot verify the existing physical resource 'ModelWorker'. The retained resource's physical identity has changed."
    },
    {
      ...base,
      description: "an unchanged Worker with a missing script",
      workerRefusal: O.some(knownRetentionRefusal("resourceMissing")),
      refusal: "Cannot verify the existing physical resource 'ModelWorker'. The retained resource is missing."
    },
    {
      ...base,
      description: "an unchanged Worker with unverifiable namespace IDs",
      workerRefusal: O.some(knownRetentionRefusal("namespacesUnverified")),
      refusal:
        "Cannot verify the existing physical resource 'ModelWorker'. The retained storage namespace identities could not be verified."
    },
    {
      ...base,
      description: "an unknown provider error using its tag alone",
      workerRefusal: O.some(new UserInputError({ message: privateProviderMessage })),
      refusal: "Cannot verify the existing physical resource 'ModelWorker'. UserInputError Nothing was applied."
    },
    {
      ...base,
      description: "an unchanged Worker whose provider lacks verification",
      workerCannotVerify: true,
      refusal: "The provider cannot verify physical retention of 'ModelWorker'"
    },
    { ...base, description: "a different resource name", required: "OtherWorker=Cloudflare.Worker" },
    { ...base, description: "a different resource type", required: "ModelWorker=Cloudflare.D1Database" },
    {
      ...base,
      description: "an addition to a resource the deploy does not retain",
      extra: ["--allow-added-storage", "OtherWorker=First.Domain"],
      refusal: "Use FQN=name for --allow-added-storage"
    },
    {
      ...base,
      description: "an addition without a name",
      extra: ["--allow-added-storage", "ModelWorker="],
      refusal: "Use FQN=name for --allow-added-storage"
    },
    {
      ...base,
      description: "drift repair before the plan",
      extra: ["--detect-drift"],
      refusal: "Use --detect-drift separately"
    }
  ])(
    "refuses $description before reconciling resources",
    Effect.fnUntraced(function* ({
      required,
      extra,
      refusal,
      ...options
    }): Effect.fn.Return<void, never, TestServices> {
      const reconciled = yield* Ref.make<ReadonlyArray<string>>([])
      const result = yield* run(args({ model: required, extra })).pipe(
        Effect.provideService(StackModuleLoader, {
          import: vi
            .fn<StackModuleLoader["import"]>()
            .mockResolvedValue({ default: fixture({ ...options, reconciled }) })
        }),
        Effect.scoped,
        Effect.result
      )
      assertFailure(
        Result.mapError(
          result,
          (error) =>
            error instanceof UserInputError &&
            Str.includes(refusal)(error.message) &&
            !Str.includes(privateProviderMessage)(error.message)
        ),
        true
      )
      const applied = yield* Ref.get(reconciled)
      expect(applied).toEqual([])
    })
  )
})
