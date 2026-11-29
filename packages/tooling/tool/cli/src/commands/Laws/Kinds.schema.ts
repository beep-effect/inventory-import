/**
 * The registry of kinds: what the ending of a file in a package says the file is, which layer may hold it, which
 * layers may import it from another package, and, for an ending that names a block of a model, what declares that
 * block and what else its file may hold (goals/module-kinds, step 1; explorations/module-taxonomy, decisions 3 and 4).
 *
 * One record by ending. `laws block-files` reads every ending and layer from it, and `laws boundaries` reads who
 * imports a kind, of each import of a context's package. An ending that says what another
 * kind says is listed under `renamed`, so the refusal names the ending to write.
 *
 * Every package of the workspace has a layer (goals/module-kinds-everywhere, step 5; decisions 14 and 26 to 31): the
 * four of a context, and one each for the kernel, a driver, the client, the review kit, the infrastructure, the
 * ontology, a tool, an app and a library. A library's file may be named for its module, with no ending (decision 15),
 * and one vendored from beep-effect is not asked (decision 29). A file that waits for the step that renames it is
 * listed by its path under `waiting`.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

const $I = $RepoCliId.create("commands/Laws/Kinds.schema")

/**
 * A layer: what a package is to the registry. The first four are a context's, as its package's `beep.layer` names
 * them; the rest are the packages outside a context, each by its family (`layerOf`).
 *
 * @category schemas
 */
export const Layer = LiteralKit([
  "contract",
  "model",
  "host",
  "web",
  "kernel",
  "driver",
  "client",
  "review",
  "infra",
  "ontology",
  "tool",
  "app",
  "library"
]).pipe(
  $I.annoteSchema("Layer", {
    description:
      "What a package is to the registry: a layer of a context (contract, model, host, web), or the kernel, a driver, the client, the review kit, the infrastructure, the ontology, a tool, an app or a library"
  })
)

/**
 * The decoded value of `Layer`.
 *
 * @category models
 */
export type Layer = typeof Layer.Type

/**
 * Who imports a file from another package: a layer of a context, or the app that composes the contexts.
 *
 * @category schemas
 */
export const Importer = LiteralKit(["contract", "model", "host", "web", "app"]).pipe(
  $I.annoteSchema("Importer", { description: "A layer of a context, or the app that composes the contexts" })
)

/**
 * The decoded value of `Importer`.
 *
 * @category models
 */
export type Importer = typeof Importer.Type

const blockKinds = (description: string) =>
  S.Array(S.String).pipe(
    S.annotateKey({ description }),
    S.withConstructorDefault(Effect.succeed([])),
    S.withDecodingDefaultTypeKey(Effect.succeed([]))
  )

/**
 * One kind of file, as its ending names it.
 *
 * **Details**
 *
 * `block`, `alone`, `folder`, `holds` and `beside` are read by `laws block-files` and say nothing of a kind that names no block
 * of a model: such a kind leaves them at their starting values.
 *
 * @category schemas
 */
export class Kind extends S.Opaque<Kind, { readonly brand: unique symbol }>()(
  S.Struct({
    declares: S.String.pipe(S.annotateKey({ description: "What a file of the kind declares, in a few words" })),
    heldBy: S.Array(Layer).pipe(S.annotateKey({ description: "The layers whose packages may hold a file of it" })),
    importedBy: S.Array(Importer).pipe(
      S.annotateKey({ description: "Who may import a file of it from another package" })
    ),
    block: S.String.pipe(
      S.annotateKey({ description: "What declares the block the ending names, as a reader writes it: Domain.View" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    alone: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a file with the ending must declare that block" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    folder: S.String.pipe(
      S.annotateKey({ description: "The folder a module's files of the kind take when it has more than five" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    elsewhere: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description: "What a file of it declares in a layer where the ending means another thing, by that layer"
      }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    holds: blockKinds("The kinds of block a file with the ending may hold, whatever else it declares"),
    beside: blockKinds("The kinds of block it may hold only when it declares the block its ending names")
  }).pipe($I.annoteSchema("Kind", { description: "One kind of file: what it declares, who holds it, who imports it" }))
) {}

const everyone: ReadonlyArray<Importer> = ["contract", "model", "host", "web", "app"]
const serverSide: ReadonlyArray<Importer> = ["model", "host", "app"]
const screens: ReadonlyArray<Importer> = ["web", "app"]
const words: ReadonlyArray<Layer> = ["contract", "model"]
/** The layers outside a context. Boundaries asks no import of their files by kind, so who imports one is everyone. */
const outside: ReadonlyArray<Layer> = [
  "kernel",
  "driver",
  "client",
  "review",
  "infra",
  "ontology",
  "tool",
  "app",
  "library"
]
/** A kind every package may hold but a context's host and web: schemas and functions that ask for no service. */
const plain: ReadonlyArray<Layer> = [...words, ...outside]

/** A block of a model that a file of its own ending holds alone: a view, a query, a policy. */
const placed = (
  kind: string,
  block: string,
  importedBy: ReadonlyArray<Importer>,
  beside: ReadonlyArray<string> = []
): Kind =>
  Kind.make({
    declares: `one ${block}`,
    heldBy: ["model"],
    importedBy,
    block: O.some(block),
    alone: true,
    holds: [kind],
    beside
  })

/** What a command's file holds beside it: its events and its rejections. */
const itsCommands = ["command", "event", "rejection"]

/**
 * What a decider's file holds beside its aggregate or decision: a rejection, and nothing else. A command is in its
 * own `.command.ts` and an event in its own `.event.ts` (explorations/module-taxonomy, decisions 1 and 20).
 */
const itsRejections = ["rejection"]

/**
 * The kinds, by ending.
 *
 * @category constants
 */
export const kinds: Readonly<Record<string, Kind>> = {
  // Words: what both sides of the wire name.
  id: Kind.make({ declares: "branded id schemas", heldBy: [...words, "kernel"], importedBy: everyone }),
  schema: Kind.make({ declares: "value schemas", heldBy: plain, importedBy: everyone }),
  read: Kind.make({ declares: "what an endpoint answers", heldBy: ["contract"], importedBy: everyone }),
  payload: Kind.make({ declares: "what an endpoint takes", heldBy: ["contract"], importedBy: everyone }),
  contract: Kind.make({
    declares: "the context's HTTP groups; in an app, the Api that joins them",
    heldBy: ["contract", "app"],
    importedBy: everyone
  }),
  rejection: Kind.make({
    declares: "a failure several callers handle",
    heldBy: words,
    importedBy: everyone,
    block: O.some("Domain.Rejection"),
    holds: ["rejection"]
  }),
  // A command and an external system are kept for their block in a contract as in a model (decision 32). A tool's
  // `.command.ts` is a command of the terminal, which the same word names (decision 27).
  command: Kind.make({
    declares: "one Domain.Command, its events and its rejections",
    heldBy: [...words, "tool"],
    elsewhere: { tool: "one command of the terminal: its flags and the Effect it runs" },
    importedBy: everyone,
    block: O.some("Domain.Command"),
    alone: true,
    folder: O.some("commands"),
    holds: itsCommands
  }),
  // An event and its `evolve`, one event to a file (decision 1 as replaced).
  event: Kind.make({
    declares: "one Domain.Event and what it makes of a state",
    heldBy: ["model"],
    importedBy: everyone,
    block: O.some("Domain.Event"),
    alone: true,
    folder: O.some("events"),
    holds: ["event"]
  }),
  state: Kind.make({
    declares: "the tagged union of the states a subject is in, with the pure functions over it",
    heldBy: ["model", "web"],
    importedBy: everyone
  }),
  transition: Kind.make({ declares: "the rules of a step, each by its name", heldBy: ["model"], importedBy: everyone }),
  union: Kind.make({ declares: "one tagged union, the file named for it", heldBy: ["model"], importedBy: everyone }),
  sealed: Kind.make({ declares: "one Domain.Sealed value", heldBy: ["model"], importedBy: everyone }),
  // Deciders: pure, run by the screen and the server alike.
  // An Effect that needs nothing provided, and a tagged error beside the function that returns it, are both a rule's
  // (decision 32).
  rules: Kind.make({ declares: "functions that ask for no service", heldBy: plain, importedBy: everyone }),
  aggregate: Kind.make({
    declares: "one Domain.Aggregate",
    heldBy: ["model"],
    importedBy: everyone,
    block: O.some("Domain.Aggregate"),
    holds: ["aggregate"],
    beside: itsRejections
  }),
  decision: Kind.make({
    declares: "one Domain.Decision",
    heldBy: ["model"],
    importedBy: everyone,
    block: O.some("Domain.Decision"),
    holds: ["decision"],
    beside: itsRejections
  }),
  // A handler's own default. Never a `.context.ts`: the model's proofs read every one of those, and a default
  // imports the rule it defaults to (Benjamin, 2026-11-26 and 2026-11-27).
  reference: Kind.make({
    declares: "one Context.Reference and its default",
    heldBy: ["model"],
    importedBy: everyone
  }),
  context: Kind.make({
    declares: "one Domain.RequestContext",
    heldBy: ["model"],
    importedBy: everyone,
    block: O.some("Domain.RequestContext"),
    holds: ["context"]
  }),
  model: Kind.make({
    declares: "the Domain.Model, and the Layer that merges its blocks' Lives",
    heldBy: ["model"],
    importedBy: everyone,
    block: O.some("Domain.Model"),
    holds: ["model"],
    beside: ["relation"]
  }),
  middleware: Kind.make({
    declares: "one RpcMiddleware.Service",
    heldBy: ["model", "kernel"],
    elsewhere: { kernel: "one HttpApiMiddleware" },
    importedBy: everyone,
    block: O.some("RpcMiddleware.Service"),
    alone: true,
    holds: ["middleware"]
  }),
  api: placed("api", "Domain.Api", everyone),
  // Reads: what a client asks a model.
  view: placed("view", "Domain.View", everyone, ["event"]),
  query: placed("query", "Domain.Query", everyone),
  stream: placed("stream", "Domain.Stream", everyone, ["event"]),
  // What a model does after the fact, and what it calls. Never loaded by a screen.
  projection: placed("projection", "Domain.Projection", serverSide),
  policy: placed("policy", "Domain.Policy", serverSide),
  saga: placed("saga", "Domain.Saga", serverSide, ["rejection"]),
  rewrite: placed("rewrite", "Domain.Rewrite", serverSide),
  compaction: placed("compaction", "Domain.Compaction", serverSide),
  external: Kind.make({
    declares: "one Domain.ExternalSystem",
    heldBy: words,
    importedBy: serverSide,
    block: O.some("Domain.ExternalSystem"),
    alone: true,
    holds: ["external"]
  }),
  // Edges: what reaches outside, and what stands in for it. Never loaded by a screen.
  port: Kind.make({
    declares: "one Context.Service the model asks for",
    heldBy: [...words, "kernel"],
    importedBy: serverSide,
    block: O.some("Context.Service")
  }),
  ports: Kind.make({ declares: "the context's ports, as one type", heldBy: ["model"], importedBy: serverSide }),
  handler: Kind.make({ declares: "what a group of endpoints does", heldBy: ["model"], importedBy: serverSide }),
  handlers: Kind.make({
    declares: "every handler of the context; in an app, of the app",
    heldBy: ["model", "app"],
    importedBy: serverSide
  }),
  memory: Kind.make({ declares: "the ports' in-memory twins", heldBy: ["model"], importedBy: serverSide }),
  adapter: Kind.make({ declares: "a port's Layer over a driver", heldBy: ["host"], importedBy: ["host", "app"] }),
  http: Kind.make({ declares: "the context's endpoints, served", heldBy: ["host"], importedBy: ["app"] }),
  "test-layer": Kind.make({ declares: "a Layer for tests", heldBy: ["host", "driver"], importedBy: ["app"] }),
  // A model run on a platform, and what runs beside it (decision 10a).
  host: Kind.make({ declares: "a model run on a platform", heldBy: ["host", "app"], importedBy: ["app"] }),
  cron: Kind.make({ declares: "what a host runs on a schedule", heldBy: ["host"], importedBy: ["app"] }),
  singleton: Kind.make({ declares: "what a host runs once across its nodes", heldBy: ["host"], importedBy: ["app"] }),
  // The other surfaces of an Api, each named for its Api (decision 10b); `.http.ts` is the first.
  cli: Kind.make({ declares: "an Api as commands of a terminal", heldBy: ["host"], importedBy: ["app"] }),
  toolkit: Kind.make({ declares: "an Api as tools of an assistant", heldBy: ["host"], importedBy: ["app"] }),
  mcp: Kind.make({ declares: "an Api served over MCP", heldBy: ["host"], importedBy: ["app"] }),
  route: Kind.make({ declares: "one HTTP route outside an Api", heldBy: ["host", "app"], importedBy: ["app"] }),
  config: Kind.make({
    declares: "settings read through Effect Config, named for their subject",
    heldBy: ["host", "app"],
    importedBy: ["host", "app"]
  }),
  // Screens.
  screen: Kind.make({ declares: "one React screen", heldBy: ["web", "app"], importedBy: screens }),
  atoms: Kind.make({
    declares: "atoms",
    heldBy: ["web", "client", "review", "app", "library"],
    importedBy: screens
  }),
  controller: Kind.make({ declares: "a screen's controller", heldBy: ["web", "client"], importedBy: screens }),
  machine: Kind.make({ declares: "a state machine", heldBy: ["web"], importedBy: screens }),
  keys: Kind.make({ declares: "reactivity keys", heldBy: ["web"], importedBy: screens }),
  runtime: Kind.make({
    declares: "the context's atom runtime; in the client and an app, the runtime every context's is built on",
    heldBy: ["web", "client", "app"],
    importedBy: screens
  }),
  // The kinds of the packages outside a context (decisions 26 to 31). No package of a context holds one, so
  // `boundaries` asks no import of them.
  service: Kind.make({
    declares: "one Context.Service and the Layer that makes it",
    heldBy: ["kernel", "driver", "infra", "ontology", "tool", "app"],
    importedBy: everyone
  }),
  errors: Kind.make({
    declares: "the tagged errors a package fails with",
    heldBy: ["kernel", "driver", "tool", "library"],
    importedBy: everyone
  }),
  layer: Kind.make({
    declares: "one Layer that provides what others ask for, named for what it provides",
    heldBy: ["app"],
    importedBy: everyone
  }),
  main: Kind.make({
    declares: "a process's entry: it wires the Layers and runs",
    heldBy: ["tool", "app"],
    importedBy: everyone
  }),
  stack: Kind.make({ declares: "one Alchemy stack, or an entry of one", heldBy: ["infra"], importedBy: everyone }),
  data: Kind.make({
    declares: "a table of constants",
    heldBy: ["review", "ontology", "tool", "app"],
    importedBy: everyone
  }),
  vocab: Kind.make({
    declares: "a vocabulary, as one registry value",
    heldBy: ["kernel", "library"],
    importedBy: everyone
  }),
  component: Kind.make({
    declares: "React components that are no screen",
    heldBy: ["review", "app", "library"],
    importedBy: everyone
  }),
  hook: Kind.make({
    declares: "a function a framework calls back: a React hook, a Better Auth hook",
    heldBy: ["driver", "review"],
    importedBy: everyone
  }),
  browser: Kind.make({
    declares: "a browser API, as calls that answer an Option or an Effect",
    heldBy: ["client"],
    importedBy: everyone
  }),
  check: Kind.make({
    declares: "one check of the repository: its finding's schema, the Effect that reports and its sentence",
    heldBy: ["tool"],
    importedBy: everyone
  }),
  task: Kind.make({
    declares: "the Effects a command of the terminal runs, with the schemas of what they report",
    heldBy: ["tool"],
    importedBy: everyone
  })
}

/**
 * Endings that say what a kind above says, each with that kind's ending: a file with one is renamed.
 *
 * @category constants
 */
export const renamed: Readonly<Record<string, string>> = { store: "port", gateway: "port", hooks: "hook" }

/**
 * The layer a family's packages are, for a family whose packages are all one layer. A context's package says its own
 * (`beep.layer`), and so do the two of `ui-system`: the review kit takes endings and `ui` is a library.
 */
const families: Readonly<Record<string, Layer>> = {
  kernel: "kernel",
  drivers: "driver",
  "web-kit": "client",
  infra: "infra",
  ontology: "ontology",
  tooling: "tool",
  foundation: "library"
}

/**
 * The layer of a workspace, from its folder and the `beep` block of its `package.json`: an app by its folder, then
 * the layer the package says, then its family's. None for a workspace the registry does not ask (the root, the
 * scratchpad).
 *
 * @category rules
 */
export const layerOf = ({
  dir,
  family,
  layer
}: {
  readonly dir: string
  readonly family: string | undefined
  readonly layer: string | undefined
}): O.Option<Layer> =>
  /(^|\/)apps\//.test(`${dir}/`)
    ? O.some<Layer>("app")
    : O.orElse(S.decodeUnknownOption(Layer)(layer), () =>
        O.flatMap(O.fromNullishOr(family), (name) => R.get(families, name))
      )

/**
 * The first line of a file vendored from beep-effect, which `vendor check` holds to its upstream name and text. Such
 * a file is not asked (decision 29).
 *
 * @category rules
 */
export const isVendored = (source: string): boolean => Str.startsWith("// Vendored from beep-effect ")(source)

/**
 * The files that wait for the step that renames them, each by its path with that step
 * (goals/module-kinds-everywhere, steps 6 to 10). A step takes its lines out; step 15 takes the table out.
 *
 * @category constants
 */
export const waiting: Readonly<Record<string, string>> = {
  "apps/inventory/src/api/v1/Api.ts": "step 9",
  "apps/inventory/src/api/v1/Document.ts": "step 9",
  "apps/inventory/src/api/v1/Version.ts": "step 9",
  "apps/inventory/src/server/AddressLimit.ts": "step 9",
  "apps/inventory/src/server/App.ts": "step 9",
  "apps/inventory/src/server/Model.ts": "step 9",
  "apps/inventory/src/server/ModelRoute.ts": "step 9",
  "apps/inventory/src/server/Models.ts": "step 9",
  "apps/inventory/src/server/Observability.ts": "step 9",
  "apps/inventory/src/server/RequestTelemetry.ts": "step 9",
  "apps/inventory/src/server/SameOrigin.ts": "step 9",
  "apps/inventory/src/server/Settings.ts": "step 9",
  "apps/inventory/src/server/Telemetry.ts": "step 9",
  "apps/inventory/src/server/handlers.ts": "step 9",
  "apps/inventory/src/server/security.ts": "step 9",
  "apps/inventory/src/server/worker.ts": "step 9",
  "apps/inventory/src/web/App.tsx": "step 9",
  "apps/inventory/src/web/Root.tsx": "step 9",
  "apps/inventory/src/web/Workspace.tsx": "step 9",
  "apps/inventory/src/web/components/app/AppShell.tsx": "step 9",
  "apps/inventory/src/web/components/app/AppSidebar.tsx": "step 9",
  "apps/inventory/src/web/components/app/BrandMark.tsx": "step 9",
  "apps/inventory/src/web/components/app/SignedIn.tsx": "step 9",
  "apps/inventory/src/web/components/app/ThemeToggle.tsx": "step 9",
  "apps/inventory/src/web/lib/actor.ts": "step 9",
  "apps/inventory/src/web/lib/api.ts": "step 9",
  "apps/inventory/src/web/lib/devtools.ts": "step 9",
  "apps/inventory/src/web/lib/form.ts": "step 9",
  "apps/inventory/src/web/lib/models.ts": "step 9",
  "apps/inventory/src/web/lib/ofThisPage.ts": "step 9",
  "apps/inventory/src/web/lib/otlp.ts": "step 9",
  "apps/inventory/src/web/lib/root.ts": "step 9",
  "apps/inventory/src/web/lib/runtime.ts": "step 9",
  "apps/inventory/src/web/lib/settings.ts": "step 9",
  "apps/inventory/src/web/lib/telemetry.ts": "step 9",
  "apps/inventory/src/web/lib/traceContext.ts": "step 9",
  "apps/inventory/src/web/main.tsx": "step 9",
  "apps/inventory/src/web/pages/ActivityPage.tsx": "step 9",
  "apps/inventory/src/web/pages/GridGallery.tsx": "step 9",
  "apps/inventory/src/web/pages/ReviewGallery.tsx": "step 9",
  "apps/inventory/src/web/pages/gallery/JobsReview.tsx": "step 9",
  "apps/inventory/src/web/preload.ts": "step 9",
  "apps/model/src/Address.ts": "step 9",
  "apps/model/src/BackfillWait.ts": "step 9",
  "apps/model/src/Bindings.ts": "step 9",
  "apps/model/src/Database.ts": "step 9",
  "apps/model/src/ModelRoutes.ts": "step 9",
  "apps/model/src/ModelWorker.ts": "step 9",
  "apps/model/src/Models.ts": "step 9",
  "apps/model/src/Retention.ts": "step 9",
  "apps/model/src/Session.ts": "step 9",
  "apps/model/src/SignIn.ts": "step 9",
  "apps/model/src/Telemetry.ts": "step 9",
  "apps/model/src/UsageHost.ts": "step 9",
  "packages/drivers/better-auth/src/BetterAuth.config.ts": "step 6",
  "packages/drivers/better-auth/src/BetterAuth.hooks.ts": "step 6",
  "packages/drivers/better-auth/src/index.ts": "step 6",
  "packages/drivers/d1/src/index.ts": "step 6",
  "packages/drivers/openrouter/src/OpenRouter.config.ts": "step 6",
  "packages/drivers/openrouter/src/index.ts": "step 6",
  "packages/foundation/modeling/csv/src/Csv.codec.ts": "step 10",
  "packages/foundation/modeling/vocabulary/src/Pointer.mark.ts": "step 10",
  "packages/foundation/modeling/xlsx/src/Xlsx.codec.ts": "step 10",
  "packages/infra/src/InfraStage.context.ts": "step 8",
  "packages/infra/src/OpReferences.secrets.ts": "step 8",
  "packages/kernel/src/Actor.context.ts": "step 6",
  "packages/kernel/src/Agent.context.ts": "step 6",
  "packages/kernel/src/Terms.pointer.ts": "step 6",
  "packages/kernel/src/index.ts": "step 6",
  "packages/ontology/src/Enrolled.ts": "step 8",
  "packages/ontology/src/Generated.ts": "step 8",
  "packages/ontology/src/Lift.ts": "step 8",
  "packages/ontology/src/Project.ts": "step 8",
  "packages/ontology/src/Reason.ts": "step 8",
  "packages/ontology/src/Thread.ts": "step 8",
  "packages/ontology/src/Turtle.ts": "step 8",
  "packages/ontology/src/Write.ts": "step 8",
  "packages/review/src/ReviewRegion.types.ts": "step 7",
  "packages/review/src/ReviewWords.words.ts": "step 7",
  "packages/tooling/tool/cli/src/bin.ts": "step 8",
  "packages/tooling/tool/cli/src/commands/Check/CheckRunner.ts": "step 8",
  "packages/tooling/tool/cli/src/commands/Scratch/Scratch.config.ts": "step 8",
  "packages/tooling/tool/cli/src/commands/Scratch/Scratch.templates.ts": "step 8",
  "packages/ui/src/Dates.format.ts": "step 10",
  "packages/ui/src/Json.codec.ts": "step 10",
  "packages/ui/src/ProposalSource.words.ts": "step 10",
  "packages/ui/src/SaveFile.browser.ts": "step 10",
  "packages/ui/src/TextWidth.measure.ts": "step 10",
  "packages/ui/src/Theme.provider.tsx": "step 10"
}

/**
 * What the registry says of one file a layer holds.
 *
 * @category schemas
 */
export const Placement = S.TaggedUnion({
  Held: {},
  NoEnding: {},
  Unknown: { ending: S.String.pipe(S.annotateKey({ description: "The file's ending, which names no kind" })) },
  Renamed: {
    ending: S.String.pipe(S.annotateKey({ description: "The file's ending, which says what another kind says" })),
    to: S.String.pipe(S.annotateKey({ description: "That kind's ending" }))
  },
  WrongLayer: {
    ending: S.String.pipe(S.annotateKey({ description: "The file's ending, a kind its layer does not hold" })),
    heldBy: S.Array(Layer).pipe(S.annotateKey({ description: "The layers that hold the kind" }))
  }
}).pipe($I.annoteSchema("Placement", { description: "Whether a layer holds a file, by the kind its ending names" }))

/**
 * The decoded value of `Placement`.
 *
 * @category models
 */
export type Placement = typeof Placement.Type

/**
 * The word before a file's extension, when its name has one: `view` of `Thing.view.ts`, and of `Thing.view.mts`.
 *
 * @category rules
 */
export const endingOf = (file: string): O.Option<string> =>
  O.flatMap(Str.match(/\.([a-z-]+)\.(m|c)?tsx?$/)(A.lastNonEmpty(Str.split("/")(file))), (found) => A.get(found, 1))

/**
 * What the registry says of a file a layer holds. A file under `internal/` is its package's own and is not asked, and
 * neither is one that waits for its step. A library's file with no ending is named for its module and is held.
 *
 * @category rules
 */
export const place = ({ file, layer }: { readonly file: string; readonly layer: Layer }): Placement =>
  Str.includes("/internal/")(file) || R.has(waiting, file)
    ? Placement.cases.Held.make({})
    : O.match(endingOf(file), {
        onNone: () => (layer === "library" ? Placement.cases.Held.make({}) : Placement.cases.NoEnding.make({})),
        onSome: (ending) =>
          O.match(R.get(renamed, ending), {
            onSome: (to) => Placement.cases.Renamed.make({ ending, to }),
            onNone: () =>
              O.match(R.get(kinds, ending), {
                onNone: () => Placement.cases.Unknown.make({ ending }),
                onSome: (kind) =>
                  A.contains(kind.heldBy, layer)
                    ? Placement.cases.Held.make({})
                    : Placement.cases.WrongLayer.make({ ending, heldBy: kind.heldBy })
              })
          })
      })
