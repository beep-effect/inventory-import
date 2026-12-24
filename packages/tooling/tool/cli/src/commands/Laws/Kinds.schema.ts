/**
 * The registry of kinds: what the ending of a file in a package says the file is, which layer may hold it, which
 * layers may import it from another package, and, for an ending that names a block of a model, what declares that
 * block and what else its file may hold.
 *
 * **Details**
 *
 * One record by ending. `laws block-files` reads every ending and layer from it, and `laws boundaries` reads who
 * imports a kind, of each import of a context's package. An ending that says what another
 * kind says is listed under `renamed`, so the refusal names the ending to write.
 *
 * Every package of the workspace has a layer: the
 * four of a context, and one each for the kernel, a driver, the client, the review kit, the infrastructure, the
 * ontology, a tool, an app and a library. A library's file may be named for its module, with no ending,
 * but a UI library's (the kit's and the form package's) since the UI layers' batch of kinds, and one vendored from
 * beep-effect is not asked. The twelve kinds of the UI grammar each say what a UI file of
 * theirs exports (`uiHolds`), which `laws block-files` reads. The registry names no file by its path,
 * but one: in a UI package the source's `internal` folder holds `identity.ts` and nothing else (`internal/` is no
 * exemption in a UI package, and `identity.ts` is the one file it holds), so `place` is told whether a file is UI.
 *
 * decision: 2026-11-29-the-ui-layers-batch-of-kinds
 * decision: 2026-11-29-internal-is-no-exemption-in-a-ui-package
 * decision: 2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { KindEnding } from "@beep/doc-model/KindEnding.schema"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoPath } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * What a package is to the registry: a layer of a context (contract, domain, host, local, web), or the kernel, a driver, the client, the review kit, the infrastructure, the ontology, a tool, an app or a library
 *
 * **Details**
 *
 * A layer: what a package is to the registry. The first four are a context's, as its package's `beep.layer` names
 * them; the rest are the packages outside a context, each by its family (`layerOf`).
 *
 * @see {@link Layer.Encoded} for the input alternatives including `"contract"` and `"domain"`
 * @category models
 */
// literal-case: the word a package.json writes by hand as `beep.layer`, and the family a package is in
export const Layer = LiteralKit([
  "contract",
  "domain",
  "host",
  "local",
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
  $I.annotate("Layer", {
    description:
      "What a package is to the registry: a layer of a context (contract, domain, host, local, web), or the kernel, a driver, the client, the review kit, the infrastructure, the ontology, a tool, an app or a library"
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  })),
  withStatics((schema) => ({
    /**
     * A layer as a refusal names it: "a domain", "an app", "the kernel".
     *
     * @category models
     */
    layerWords: schema.match({
      contract: () => "a contract",
      domain: () => "a domain",
      host: () => "a host",
      local: () => "a local package",
      web: () => "a web",
      kernel: () => "the kernel",
      driver: () => "a driver",
      client: () => "the client",
      review: () => "the review kit",
      infra: () => "the infrastructure",
      ontology: () => "the ontology",
      tool: () => "a tool",
      app: () => "an app",
      library: () => "a library"
    })
  }))
)

export type Layer = typeof Layer.Type

export declare namespace Layer {
  /**
   * The encoded form accepted by the `Layer` schema.
   *
   * @see {@link Layer} for the schema that distinguishes the cases including `"contract"` and `"domain"`
   * @category models
   */
  export type Encoded =
    | "contract"
    | "domain"
    | "host"
    | "local"
    | "web"
    | "kernel"
    | "driver"
    | "client"
    | "review"
    | "infra"
    | "ontology"
    | "tool"
    | "app"
    | "library"
}

/**
 * A layer of a context, or the app that composes the contexts
 *
 * **Details**
 *
 * Identifies the package importing a file from another package for the boundary check.
 *
 * @see {@link Importer.Encoded} for the input alternatives including `"contract"` and `"domain"`
 * @category models
 */
// literal-case: the word a package.json writes by hand as `beep.layer`, as Layer keeps it
export const Importer = LiteralKit(["contract", "domain", "host", "local", "web", "app"]).pipe(
  $I.annotate("Importer", { description: "A layer of a context, or the app that composes the contexts" })
)

export type Importer = typeof Importer.Type

export declare namespace Importer {
  /**
   * `Importer` encodes as `"contract"`, `"domain"`, `"host"`, `"local"`, `"web"`, or `"app"`.
   *
   * @see {@link Importer} for the schema that distinguishes the cases including `"contract"` and `"domain"`
   * @category models
   */
  export type Encoded = "contract" | "domain" | "host" | "local" | "web" | "app"
}

/**
 * The extension a kind's file takes: ts, or tsx for a kind whose file draws JSX
 *
 * **Details**
 *
 * The extension a kind's file takes: `ts`, or `tsx` for a kind whose file draws JSX (a screen, a component). A
 * pattern key's target names it, so one kind has one extension.
 *
 * @see {@link Extension.Encoded} for the input alternatives `"ts"` and `"tsx"`
 * @category models
 */
// literal-case: the file extension a path ends with (`.ts`, `.tsx`)
export const Extension = LiteralKit(["ts", "tsx"]).pipe(
  $I.annotate("Extension", {
    description: "The extension a kind's file takes: ts, or tsx for a kind whose file draws JSX"
  })
)

export type Extension = typeof Extension.Type

export declare namespace Extension {
  /**
   * `Extension` encodes as `"ts"` or `"tsx"`.
   *
   * @see {@link Extension} for the schema that distinguishes the cases `"ts"` and `"tsx"`
   * @category models
   */
  export type Encoded = "ts" | "tsx"
}

/**
 * What a UI file of a kind holds, as the rule holds of laws block-files reads it from its exports
 *
 * **Details**
 *
 * What a UI file of a kind holds, as `laws block-files`' rule `holds` reads it from the file's syntax tree (the UI
 * grammar's sentences, and the UI layers' batch of kinds): `Components` (a screen's and a component file's), `Atoms`, `Runtime`, `Machine` (a web state file's,
 * which rule `state` reads), `Shape` (a UI value's), `Functions` (a rules file's), `Constants` (a data file's),
 * `Browser`, `Hooks`, `Form` and `Entry` (a main file's, which exports nothing).
 *
 * decision: 2026-11-29-the-ui-layers-batch-of-kinds
 *
 * @see {@link UiHolds.Encoded} for the input alternatives including `"Components"` and `"Atoms"`
 * @category models
 */
export const UiHolds = LiteralKit([
  "Components",
  "Atoms",
  "Runtime",
  "Machine",
  "Shape",
  "Functions",
  "Constants",
  "Browser",
  "Hooks",
  "Form",
  "Entry"
]).pipe(
  $I.annotate("UiHolds", {
    description: "What a UI file of a kind holds, as the rule holds of laws block-files reads it from its exports"
  })
)

export type UiHolds = typeof UiHolds.Type

export declare namespace UiHolds {
  /**
   * The encoded value of `UiHolds`, written out.
   *
   * @see {@link UiHolds} for the schema that distinguishes the cases including `"Components"` and `"Atoms"`
   * @category models
   */
  export type Encoded =
    | "Components"
    | "Atoms"
    | "Runtime"
    | "Machine"
    | "Shape"
    | "Functions"
    | "Constants"
    | "Browser"
    | "Hooks"
    | "Form"
    | "Entry"
}

const blockKinds = (description: string) =>
  S.Array(S.String).pipe(
    S.annotateKey({ description }),
    S.withConstructorDefault(Effect.succeed([])),
    S.withDecodingDefaultTypeKey(Effect.succeed([]))
  )

/**
 * One kind of file: what it declares, who holds it, who imports it
 *
 * **Details**
 *
 * One kind of file, as its ending names it.
 *
 * `block`, `alone`, `folder`, `holds` and `beside` are read by `laws block-files` and say nothing of a kind that names no block
 * of a model: such a kind leaves them at their starting values. `exportedBy` is read by `laws boundaries` for a model
 * and a contract and by `laws pattern-keys` for a UI package: each exports by one pattern key for each kind it opens
 * (`patternKey`, whose target takes the kind's `extension`), and a kind its layer is not listed for has none.
 * `uiHolds` is set on the twelve kinds of the UI grammar alone and read by `laws block-files`' rule `holds` for a UI
 * file (`uiPackages.ts`) alone: a kind of the domain, the contract, the host or a package outside the UI leaves
 * it at none, and no other law reads it.
 *
 * @see {@link Kind.Encoded} for fields such as `declares` and `heldBy`
 * @see {@link UiHolds} for the exports expected in a UI file of this kind
 * @see {@link Extension} for the allowed file extensions
 * @category models
 */
export class Kind extends S.Opaque<Kind, { readonly brand: unique symbol }>()(
  S.Struct({
    declares: S.String.pipe(S.annotateKey({ description: "What a file of the kind declares, in a few words" })),
    heldBy: S.Array(Layer).pipe(S.annotateKey({ description: "The layers whose packages may hold a file of it" })),
    importedBy: S.Array(Importer).pipe(
      S.annotateKey({ description: "Who may import a file of it from another package" })
    ),
    exportedBy: S.Array(Layer).pipe(
      S.annotateKey({
        description:
          "The layers whose package may open the kind to other packages, by its one pattern key (decision 25b)"
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    extension: Extension.pipe(
      S.annotateKey({
        description: "The extension of a file of it, which its pattern key's target names: ts, or tsx for JSX"
      }),
      S.withConstructorDefault(Effect.succeed<Extension>("ts")),
      S.withDecodingDefaultTypeKey(Effect.succeed<Extension>("ts"))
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
      S.annotateKey({
        description: "The folder a module's files of the kind take, whatever their count (decision 25a)"
      }),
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
    beside: blockKinds("The kinds of block it may hold only when it declares the block its ending names"),
    uiHolds: UiHolds.pipe(
      S.annotateKey({
        description: "What a UI file of the kind exports, which laws block-files' rule holds reads; none outside the UI"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    sourceOnly: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether only a file under a package's src/ is of the kind; a file of the ending elsewhere has no kind"
      }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe($I.annotate("Kind", { description: "One kind of file: what it declares, who holds it, who imports it" }))
) {}

export declare namespace Kind {
  /**
   * The encoded value of `Kind`, written out.
   *
   * @see {@link Kind} for the schema that checks fields such as `declares` and `heldBy`
   * @category models
   */
  export interface Encoded {
    readonly declares: string
    readonly heldBy: ReadonlyArray<Layer.Encoded>
    readonly importedBy: ReadonlyArray<Importer.Encoded>
    readonly exportedBy?: ReadonlyArray<Layer.Encoded>
    readonly extension?: Extension.Encoded
    readonly block?: string
    readonly alone?: boolean
    readonly folder?: string
    readonly elsewhere?: { readonly [x: string]: string }
    readonly holds?: ReadonlyArray<string>
    readonly beside?: ReadonlyArray<string>
    readonly uiHolds?: UiHolds.Encoded
    readonly sourceOnly?: boolean
  }
}

const everyone: ReadonlyArray<Importer> = ["contract", "domain", "host", "local", "web", "app"]
const serverSide: ReadonlyArray<Importer> = ["domain", "host", "app"]
const screens: ReadonlyArray<Importer> = ["web", "app"]
const words: ReadonlyArray<Layer> = ["contract", "domain"]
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
/**
 * `plain` but the review region, for `schema`: the UI layers stop holding `schema` once their files are values,
 * and the review region's are since its files split, one for each shape.
 *
 * **Details**
 *
 * decision: 2026-11-29-a-ui-shape-is-a-file-for-each-exported-shape
 */
const plainButTheReview: ReadonlyArray<Layer> = A.filter(plain, (layer) => layer !== "review")
/**
 * A slice's web package opens the kinds the app reads of it, and only those: screen, component, atoms, runtime, rules,
 * data and state, and value and browser, since the app reads access-web's `SessionView` and its sign-in and storage
 * calls. Its hook, main and form files stay closed. The review region, the client, the kit and the form package each
 * open the kinds other packages read of them, counted package by package: the kit and the form package
 * (`opensToOthers`), the client (`opensFromTheClient`), the review region (`opensFromTheReview`); the app's web folder
 * opens none.
 *
 * **Details**
 *
 * decision: 2026-11-30-a-slices-web-package-opens-the-kinds-the-app-reads
 * decision: 2026-12-02-access-web-opens-its-value-and-browser-files
 * decision: 2026-11-30-each-ui-package-opens-the-kinds-others-read-of-it
 */
const opensToTheApp: ReadonlyArray<Layer> = ["web"]
/**
 * The client opens the kinds other packages read of it, counted when its files were sorted: atoms, runtime, rules,
 * browser and schema (catalog-web reads `Commit` and `PredictAt`, two wire shapes). It is the one package of its layer,
 * so the layer's row is its row.
 */
const opensFromTheClient: ReadonlyArray<Layer> = ["client"]
/**
 * The review region opens the kinds other packages read of it, counted when its files were sorted: value, rules,
 * component (`ReviewRegion`), data (`defaultReviewWords`, read by catalog-web's tests), atoms (`kept`, `progressOf`),
 * hook (`useSavedProgress`) and browser (`dropFile`). Its runtime files stay closed. It is the one package of its layer,
 * so the layer's row is its row.
 */
const opensFromTheReview: ReadonlyArray<Layer> = ["review"]
/**
 * A library opens the kinds other packages read of the kit and the form package: the kit
 * opens component, atoms, rules, browser, data and hook (its `./*.hook` key, which no longer holds a file), the form
 * package rules, value, runtime, atoms and browser. The union is the layer's, the most a library may open; each of the
 * two packages opens only its own row (`libraryOpens`, `uiPackages.ts`), which `laws pattern-keys` reads
 * before this one, so the form package's `./*.component` is refused. `@beep/browser`, a library too, opens browser and
 * runtime.
 */
const opensToOthers: ReadonlyArray<Layer> = ["library"]

/** A block of a model that a file of its own ending holds alone: a view, a query, a policy. */
const placed: {
  (
    block: string,
    importedBy: ReadonlyArray<Importer>,
    options: { readonly beside?: ReadonlyArray<string>; readonly exportedBy?: ReadonlyArray<Layer> }
  ): (kind: string) => Kind
  (
    kind: string,
    block: string,
    importedBy: ReadonlyArray<Importer>,
    options: { readonly beside?: ReadonlyArray<string>; readonly exportedBy?: ReadonlyArray<Layer> }
  ): Kind
} = dual(
  4,
  (
    kind: string,
    block: string,
    importedBy: ReadonlyArray<Importer>,
    {
      beside = [],
      exportedBy = []
    }: { readonly beside?: ReadonlyArray<string>; readonly exportedBy?: ReadonlyArray<Layer> }
  ): Kind =>
    Kind.make({
      declares: `one ${block}`,
      heldBy: ["domain"],
      importedBy,
      exportedBy,
      block: O.some(block),
      alone: true,
      holds: [kind],
      beside
    })
)

/**
 * What a UI layer's `.value.ts` declares: a shape another file imports.
 *
 * **Details**
 *
 * decision: 2026-11-29-a-ui-shape-is-a-file-for-each-exported-shape
 */
const aUiShape = "one exported UI shape, the file named for it, with its helpers and the lists only it uses"

/**
 * What a UI layer's `.hook.ts` declares: React hooks, and the React contexts they read.
 *
 * **Details**
 *
 * decision: 2026-11-29-the-ui-layers-batch-of-kinds
 * decision: 2026-11-30-a-hook-file-also-holds-the-react-contexts-its-hooks-read
 */
const useFunctions = "use<X> functions, each a React hook, and the React contexts they read"

/** What a command's file holds beside it: its events and its rejections. */
const itsCommands = ["command", "event", "rejection"]

/**
 * What a decider's file holds beside its aggregate or decision: a rejection, and nothing else. A command is in its
 * own `.command.ts` and an event in its own `.event.ts`.
 */
const itsRejections = ["rejection"]

// The records keyed by the closed list of endings, so a record and its ending cannot drift; `kinds` reads it by any
// string, as an ending read from a file name is.
const kindRecords: { readonly [Ending in KindEnding]: Kind } = {
  // Words: what both sides of the wire name.
  // One id to a file named for it in a domain and a contract, in `values/` (decisions 23c and 25a); the kernel's file of
  // ids is not asked.
  id: Kind.make({
    declares: "one branded id, the file named for it; in the kernel, its ids",
    heldBy: [...words, "kernel"],
    importedBy: everyone,
    exportedBy: ["contract"],
    folder: O.some("values")
  }),
  // A value object: one to a file named for it, with what is worked out of it (decision 22). A UI layer holds one too
  // since the UI layers' batch of kinds, and the app since: a shape another file imports.
  value: Kind.make({
    declares: "one value object, the file named for it, with what is worked out of it",
    heldBy: [...words, "web", "review", "app", "library"],
    elsewhere: { web: aUiShape, review: aUiShape, app: aUiShape, library: aUiShape },
    importedBy: everyone,
    exportedBy: [...words, ...opensToTheApp, ...opensToOthers, ...opensFromTheReview],
    folder: O.some("values"),
    uiHolds: O.some(UiHolds.Enum.Shape)
  }),
  schema: Kind.make({
    declares: "a schema that is no value object: a wire shape, a tool's input, a registry",
    heldBy: [...plainButTheReview, "local"],
    importedBy: everyone,
    exportedBy: ["local", ...opensFromTheClient]
  }),
  read: Kind.make({
    declares: "what an endpoint answers",
    heldBy: ["contract"],
    importedBy: everyone,
    exportedBy: ["contract"]
  }),
  payload: Kind.make({
    declares: "what an endpoint takes",
    heldBy: ["contract"],
    importedBy: everyone,
    exportedBy: ["contract"]
  }),
  catalog: Kind.make({
    declares: "the words for the cases of a schema",
    heldBy: ["contract", "client", "kernel", "web", "review"],
    importedBy: everyone,
    exportedBy: ["contract", "kernel"]
  }),
  contract: Kind.make({
    declares: "the context's HTTP groups; in an app, the Api that joins them",
    heldBy: ["contract", "app"],
    importedBy: everyone,
    exportedBy: ["contract"]
  }),
  rejection: Kind.make({
    declares: "a failure several callers handle",
    heldBy: words,
    importedBy: everyone,
    exportedBy: words,
    block: O.some("Domain.Rejection"),
    holds: ["rejection"]
  }),
  // A command and an external system are kept for their block in a contract as in a model (decision 32). A tool's
  // `.command.ts` is a command of the terminal, which the same word names (decision 27); so is the ontology's, whose
  // two commands sit on its own `bin.main.ts`.
  command: Kind.make({
    declares: "one Domain.Command, its events and its rejections",
    heldBy: [...words, "ontology", "tool", "driver"],
    elsewhere: {
      driver: "one command of the terminal for that driver alone: its flags and the Effect it runs",
      ontology: "one command of the terminal: its flags and the Effect it runs",
      tool: "one command of the terminal: its flags and the Effect it runs"
    },
    importedBy: everyone,
    exportedBy: ["domain"],
    block: O.some("Domain.Command"),
    alone: true,
    folder: O.some("commands"),
    holds: itsCommands
  }),
  // An event and its `evolve`, one event to a file (decision 1 as replaced).
  event: Kind.make({
    declares: "one Domain.Event and what it makes of a state",
    heldBy: ["domain"],
    importedBy: everyone,
    exportedBy: ["domain"],
    block: O.some("Domain.Event"),
    alone: true,
    folder: O.some("events"),
    holds: ["event"]
  }),
  // A web package's is one machine, read whole as `<Stem>State`.
  // decision: 2026-11-29-a-web-state-file-has-one-shape
  state: Kind.make({
    declares: "the tagged union of the states a subject is in, with the pure functions over it",
    heldBy: ["domain", "web"],
    elsewhere: {
      web: "one machine: State, Message, Intent, initial and update, with the state's own cases, read whole as <Stem>State"
    },
    importedBy: everyone,
    exportedBy: ["domain", ...opensToTheApp],
    uiHolds: O.some(UiHolds.Enum.Machine)
  }),
  transition: Kind.make({
    declares: "the rules of a step, each by its name",
    heldBy: ["domain"],
    importedBy: everyone
  }),
  union: Kind.make({ declares: "one tagged union, the file named for it", heldBy: ["domain"], importedBy: everyone }),
  sealed: Kind.make({ declares: "one Domain.Sealed value", heldBy: ["domain"], importedBy: everyone }),
  // Deciders: pure, run by the screen and the server alike.
  // An Effect that needs nothing provided, and a tagged error beside the function that returns it, are both a rule's
  // (decision 32).
  // The web layer holds it too since decision 34b: a screen's functions that ask for no service.
  rules: Kind.make({
    declares: "functions that ask for no service",
    heldBy: [...plain, "web"],
    importedBy: everyone,
    exportedBy: [...words, ...opensToTheApp, ...opensToOthers, ...opensFromTheClient, ...opensFromTheReview],
    uiHolds: O.some(UiHolds.Enum.Functions)
  }),
  aggregate: Kind.make({
    declares: "one Domain.Aggregate",
    heldBy: ["domain"],
    importedBy: everyone,
    exportedBy: ["domain"],
    block: O.some("Domain.Aggregate"),
    holds: ["aggregate"],
    beside: itsRejections
  }),
  decision: Kind.make({
    declares: "one Domain.Decision",
    heldBy: ["domain"],
    importedBy: everyone,
    block: O.some("Domain.Decision"),
    holds: ["decision"],
    beside: itsRejections
  }),
  // A handler's own default. Never a `.context.ts`: the model's proofs read every one of those, and a default
  // imports the rule it defaults to.
  reference: Kind.make({
    declares: "one Context.Reference and its default",
    heldBy: ["domain"],
    importedBy: everyone,
    exportedBy: ["domain"]
  }),
  // The kernel's are what a model's wrap: the actor and the agent a request carries, as plain services.
  context: Kind.make({
    declares: "one Domain.RequestContext",
    heldBy: ["domain", "kernel"],
    elsewhere: { kernel: "one Context.Service a request carries, with the checks that read it" },
    importedBy: everyone,
    exportedBy: ["domain"],
    block: O.some("Domain.RequestContext"),
    holds: ["context"]
  }),
  model: Kind.make({
    declares: "the Domain.Model, and the Layer that merges its blocks' Lives",
    heldBy: ["domain"],
    importedBy: everyone,
    exportedBy: ["domain"],
    block: O.some("Domain.Model"),
    holds: ["model"],
    beside: ["relation"]
  }),
  middleware: Kind.make({
    declares: "one RpcMiddleware.Service",
    heldBy: ["domain", "kernel"],
    elsewhere: { kernel: "one HttpApiMiddleware" },
    importedBy: everyone,
    exportedBy: ["domain"],
    block: O.some("RpcMiddleware.Service"),
    alone: true,
    holds: ["middleware"]
  }),
  api: placed("api", "Domain.Api", everyone, { beside: [], exportedBy: ["domain"] }),
  // Reads: what a client asks a model.
  view: placed("view", "Domain.View", everyone, { beside: ["event"], exportedBy: ["domain"] }),
  query: placed("query", "Domain.Query", everyone, {}),
  stream: placed("stream", "Domain.Stream", everyone, { beside: ["event"] }),
  // What a model does after the fact, and what it calls. Never loaded by a screen.
  projection: placed("projection", "Domain.Projection", serverSide, {}),
  policy: placed("policy", "Domain.Policy", serverSide, {}),
  saga: placed("saga", "Domain.Saga", serverSide, { beside: ["rejection"] }),
  rewrite: placed("rewrite", "Domain.Rewrite", serverSide, { exportedBy: ["domain"] }),
  compaction: placed("compaction", "Domain.Compaction", serverSide, {}),
  external: Kind.make({
    declares: "one Domain.ExternalSystem",
    heldBy: words,
    importedBy: serverSide,
    exportedBy: ["domain"],
    block: O.some("Domain.ExternalSystem"),
    alone: true,
    holds: ["external"]
  }),
  // Edges: what reaches outside, and what stands in for it. Never loaded by a screen.
  port: Kind.make({
    declares: "one Context.Service the model asks for",
    heldBy: [...words, "kernel"],
    importedBy: serverSide,
    exportedBy: words,
    block: O.some("Context.Service")
  }),
  ports: Kind.make({
    declares: "the context's ports, as one type",
    heldBy: ["domain"],
    importedBy: serverSide,
    exportedBy: ["domain"]
  }),
  handler: Kind.make({
    declares: "what a group of endpoints does",
    heldBy: ["domain"],
    importedBy: serverSide,
    exportedBy: ["domain"]
  }),
  handlers: Kind.make({
    declares: "every handler of the context; in an app, of the app",
    heldBy: ["domain", "app"],
    importedBy: serverSide,
    exportedBy: ["domain"]
  }),
  memory: Kind.make({
    declares: "the ports' in-memory twins",
    heldBy: ["domain"],
    importedBy: serverSide,
    exportedBy: ["domain"]
  }),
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
    heldBy: ["host", "app", "driver"],
    elsewhere: { driver: "the settings a driver is made with, as schemas a host fills from its Config" },
    importedBy: ["host", "app"]
  }),
  // What is stored, declared with Drizzle, in its context's host: a table is its own kind, and tables live in each
  // context's host.
  // decision: 2026-12-03-a-table-is-its-own-kind
  // decision: 2026-12-03-tables-live-in-each-contexts-host
  // Another context's host may import a
  // `.table.ts` and nothing else of it, so a foreign key across contexts is typed (`laws boundaries`), and the app may
  // load one, as it loads a host. drizzle-kit reads them by a glob of `*.table.ts`, never a barrel.
  table: Kind.make({
    declares:
      "one Drizzle table, the file named in PascalCase for it, its const exported under the SQL table name, with its indexes and checks",
    heldBy: ["host"],
    importedBy: ["host", "app"]
  }),
  relations: Kind.make({
    declares: "the Drizzle relations of a context's tables, which a query reads",
    heldBy: ["host"],
    importedBy: ["host", "app"]
  }),
  // Screens. What each UI kind's file holds is the UI grammar's sentence; the layers that hold each are the UI layers'
  // batch of kinds.
  // decision: 2026-11-29-the-ui-layers-batch-of-kinds
  screen: Kind.make({
    declares: "one component, the screen, which places components and reads atoms: no other component, no atom built",
    heldBy: ["web", "app"],
    importedBy: screens,
    exportedBy: opensToTheApp,
    extension: "tsx",
    uiHolds: O.some(UiHolds.Enum.Components)
  }),
  // No atom is built outside an atoms file or a runtime file.
  // decision: 2026-11-29-the-atoms-rule-refined-after-the-dry-run
  atoms: Kind.make({
    declares: "atoms, write atoms and functions that answer an atom",
    heldBy: ["web", "client", "review", "app", "library"],
    importedBy: screens,
    exportedBy: [...opensToTheApp, ...opensToOthers, ...opensFromTheClient, ...opensFromTheReview],
    uiHolds: O.some(UiHolds.Enum.Atoms)
  }),
  runtime: Kind.make({
    declares:
      "the context's atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry",
    heldBy: ["web", "client", "review", "app", "library"],
    elsewhere: {
      client:
        "the atom runtime every context's is built on, the factories that make a kit of atoms and the functions and Effects that work through the registry",
      review:
        "the atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry",
      app: "the atom runtime every context's is built on, the factories that make a kit of atoms and the functions and Effects that work through the registry",
      library:
        "the atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry"
    },
    importedBy: screens,
    exportedBy: [...opensToTheApp, ...opensToOthers, ...opensFromTheClient],
    uiHolds: O.some(UiHolds.Enum.Runtime)
  }),
  // One file is one form, made with `@inventory/form`, so a form is found by its name and its parity test stands
  // beside it (decision 37).
  form: Kind.make({
    declares: "one form: the schema of its fields, the rules across them, its submit",
    heldBy: ["web"],
    importedBy: screens,
    uiHolds: O.some(UiHolds.Enum.Form)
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
  // A web package's is an entry: the spreadsheet reader's worker (the UI layers' batch of kinds).
  main: Kind.make({
    declares: "a process's entry: it wires the Layers and runs. A host holds only src/bin.main.ts",
    heldBy: ["local", "web", "ontology", "tool", "app", "host", "driver"],
    elsewhere: {
      web: "an entry: the spreadsheet reader's worker",
      driver: "the driver's own CLI, whose commands concern that driver alone",
      host: "the host's single src/bin.main.ts, launched as a separate process"
    },
    importedBy: everyone,
    uiHolds: O.some(UiHolds.Enum.Entry)
  }),
  stack: Kind.make({ declares: "one Alchemy stack, or an entry of one", heldBy: ["infra"], importedBy: everyone }),
  data: Kind.make({
    declares: "a table of constants",
    heldBy: ["web", "review", "ontology", "tool", "app", "library"],
    importedBy: everyone,
    exportedBy: [...opensToTheApp, ...opensToOthers, ...opensFromTheReview],
    uiHolds: O.some(UiHolds.Enum.Constants)
  }),
  vocab: Kind.make({
    declares: "a vocabulary, as one registry value",
    heldBy: ["kernel", "library"],
    importedBy: everyone
  }),
  metrics: Kind.make({
    declares: "metric instruments, each once, and nothing else",
    heldBy: ["domain", "host", "driver", "app", "library"],
    importedBy: everyone,
    exportedBy: ["domain"]
  }),
  // A flat compound: the root named for the stem, each part starting with it.
  // decision: 2026-11-29-a-house-compound-component-is-spelled-flat
  component: Kind.make({
    declares:
      "React components that are no screen, a flat compound: each named <Stem> or starting with it, its props <Component>Props",
    heldBy: ["web", "review", "app", "library"],
    importedBy: everyone,
    exportedBy: [...opensToTheApp, ...opensToOthers, ...opensFromTheReview],
    extension: "tsx",
    uiHolds: O.some(UiHolds.Enum.Components)
  }),
  // A driver's is a function Better Auth calls back; a UI layer's holds React hooks only.
  hook: Kind.make({
    declares: "a function a framework calls back: a React hook, a Better Auth hook",
    heldBy: ["web", "driver", "review", "app", "library"],
    elsewhere: { web: useFunctions, review: useFunctions, app: useFunctions, library: useFunctions },
    importedBy: everyone,
    exportedBy: [...opensToOthers, ...opensFromTheReview],
    uiHolds: O.some(UiHolds.Enum.Hooks)
  }),
  browser: Kind.make({
    declares: "a browser API, as calls that answer an Option or an Effect",
    heldBy: ["local", "web", "client", "review", "app", "library"],
    importedBy: everyone,
    exportedBy: ["local", ...opensToTheApp, ...opensToOthers, ...opensFromTheClient, ...opensFromTheReview],
    uiHolds: O.some(UiHolds.Enum.Browser)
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
  }),
  fixture: Kind.make({
    declares:
      "a third-party test runner's fixtures, adapted so its tests run behind the tool's own checks; only under a package's src/, so a test's own fixtures keep no kind",
    heldBy: ["tool"],
    importedBy: everyone,
    sourceOnly: true
  })
}

/**
 * The kinds, by ending.
 *
 * @category constants
 */
export const kinds: R.ReadonlyRecord<string, Kind> = kindRecords

/**
 * The one export key of a kind a package opens, and its target, with the kind's extension: the event's
 * pattern key targets its `.event.ts` files under `src`, and the component's its `.component.tsx` files. An import
 * then names the file's path and kind: `@inventory/catalog-domain/Import/events/ActCounted.event`. A name the registry
 * does not know takes `ts`.
 *
 * **Example** (Mapping component modules to their export pattern)
 *
 * ```ts
 * import { patternKey } from "./Kinds.schema.ts"
 *
 * patternKey("component") // => ["./*.component", "./src/*.component.tsx"]
 * ```
 *
 * @category converting
 */
export const patternKey = (kind: string): readonly [key: string, target: string] => [
  `./*.${kind}`,
  `./src/*.${kind}.${O.match(R.get(kinds, kind), { onNone: () => "ts", onSome: (known) => known.extension })}`
]

/**
 * A pattern key of the form ./*.<kind>, read for its kind
 *
 * **Details**
 *
 * A package's pattern key read for the kind it names: `component` of `./*.component`. Encoded, the key `patternKey`
 * writes for the kind. Any other form is refused.
 *
 * **Example** (Extracting a component kind from a package export pattern)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { KindKey } from "./Kinds.schema.ts"
 *
 * Result.getOrThrow(S.decodeResult(KindKey)("./*.component")) // => "component"
 * ```
 *
 * @see {@link KindKey.Encoded} for the kind key supplied as a string
 * @category models
 */
export const KindKey = S.String.check(
  S.isPattern(/^\.\/\*\.[a-z-]+$/, { expected: "a key of the form ./*.<kind>" })
).pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(Str.slice(4)),
    encode: SchemaGetter.transform((kind: string) => `./*.${kind}`)
  }),
  $I.annotate("KindKey", { description: "A pattern key of the form ./*.<kind>, read for its kind" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type KindKey = typeof KindKey.Type

export declare namespace KindKey {
  /**
   * The encoded value of `KindKey`, written out.
   *
   * @see {@link KindKey} for the schema that checks the kind key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** The word an import specifier ends in before any extension: `view` of `X.view.ts`, `X.view.js` and `X.view`. */
const specifierEnding = (written: string): O.Option<string> => {
  const specifier = Str.replace(/\.jsx?$/, "")(written)
  return O.orElse(endingOf(specifier), () =>
    O.flatMap(Str.match(/\.([a-z-]+)$/)(specifier), (found) => A.get(found, 1))
  )
}

/**
 * The registered kind an import specifier names by its ending
 *
 * **Details**
 *
 * The kind an import specifier names by its ending, when the registry knows it: `view` of `X.view.ts`, `X.view.js`
 * and `X.view`; none for a specifier whose ending names no kind. Read one way: a specifier is not written from its
 * kind.
 *
 * @see {@link SpecifierKind.Encoded} for the import specifier as written
 * @category models
 */
export const SpecifierKind = S.String.pipe(
  S.decodeTo(S.Option(S.String), {
    decode: SchemaGetter.transform((written: string) =>
      O.filter(specifierEnding(written), (ending) => R.has(kinds, ending))
    ),
    encode: SchemaGetter.forbidden(() => "an import specifier is not written from the kind it names")
  }),
  $I.annotate("SpecifierKind", { description: "The registered kind an import specifier names by its ending" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type SpecifierKind = typeof SpecifierKind.Type

export declare namespace SpecifierKind {
  /**
   * The encoded value of `SpecifierKind`, written out.
   *
   * @see {@link SpecifierKind} for how the decoder looks up a kind by its file ending
   * @category models
   */
  export type Encoded = string
}

/**
 * Endings that say what a kind above says, each with that kind's ending: a file with one is renamed.
 *
 * @category constants
 */
export const renamed: R.ReadonlyRecord<string, string> = { store: "port", gateway: "port", hooks: "hook" }

/**
 * The layer a family's packages are, for a family whose packages are all one layer. A context's package says its own
 * (`beep.layer`), and so do the two of `ui-system`: the review kit takes endings and `ui` is a library.
 */
const families: R.ReadonlyRecord<string, Layer> = {
  kernel: "kernel",
  drivers: "driver",
  "web-kit": "client",
  infra: "infra",
  ontology: "ontology",
  tooling: "tool",
  foundation: "library"
}

/**
 * A workspace's folder from the root, with the family and the layer the `beep` block of its `package.json` names:
 * what `layerOf` and `uiPackageOf` read.
 *
 * @category getters
 */
export const declaredPlace = ({
  dir,
  beep
}: {
  readonly dir: string
  readonly beep: O.Option<{ readonly family: O.Option<string>; readonly layer: O.Option<string> }>
}): { readonly dir: string; readonly family: O.Option<string>; readonly layer: O.Option<string> } => ({
  dir,
  family: O.flatMap(beep, (block) => block.family),
  layer: O.flatMap(beep, (block) => block.layer)
})

/**
 * The layer of a workspace, from its folder and the `beep` block of its `package.json`: an app by its folder, then
 * the layer the package says, then its family's. None for a workspace the registry does not ask (the root, the
 * scratchpad).
 *
 * @category getters
 */
export const layerOf = ({
  dir,
  family,
  layer
}: {
  readonly dir: string
  readonly family: O.Option<string>
  readonly layer: O.Option<string>
}): O.Option<Layer> =>
  /(^|\/)apps\//.test(`${dir}/`)
    ? O.some<Layer>("app")
    : layer.pipe(
        O.flatMap(Layer.decodeUnknownOption),
        O.orElse(() => O.flatMap(family, (name) => R.get(families, name)))
      )

/**
 * The first line of a file vendored from beep-effect, which `vendor check` holds to its upstream name and text. Such
 * a file is not asked (decision 29).
 *
 * @category predicates
 */
export const isVendored = (source: string): boolean => Str.startsWith("// Vendored from beep-effect ")(source)

/**
 * Whether a layer holds a file, by the kind its ending names
 *
 * **Details**
 *
 * What the registry says of one file a layer holds.
 *
 * @see {@link Placement.Encoded} for the input alternatives including `Held.Encoded` and `NoEnding.Encoded`
 * @category models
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
  },
  Internal: {}
}).pipe($I.annotate("Placement", { description: "Whether a layer holds a file, by the kind its ending names" }))

export type Placement = typeof Placement.Type

export declare namespace Placement {
  /**
   * Narrows `Placement` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<Placement, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `Placement` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `Placement` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
    }
  }
  /**
   * Narrows `Placement` to records whose `_tag` is `"NoEnding"`.
   *
   * @category models
   */
  export type NoEnding = Extract<Placement, { readonly _tag: "NoEnding" }>
  /**
   * The wire representation of the `NoEnding` case of `Placement` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoEnding {
    /**
     * The `NoEnding` case of `Placement` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoEnding"
    }
  }
  /**
   * Narrows `Placement` to records whose `_tag` is `"Unknown"`. Read the decoded payload from `ending`.
   *
   * @category models
   */
  export type Unknown = Extract<Placement, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `Placement` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `Placement` in its serialized form, with `ending`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly ending: string
    }
  }
  /**
   * Narrows `Placement` to records whose `_tag` is `"Renamed"`.
   *
   * @category models
   */
  export type Renamed = Extract<Placement, { readonly _tag: "Renamed" }>
  /**
   * The wire representation of the `Renamed` case of `Placement` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Renamed {
    /**
     * The `Renamed` case of `Placement` in its serialized form, with `ending`, `to`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Renamed"
      readonly ending: string
      readonly to: string
    }
  }
  /**
   * Narrows `Placement` to records whose `_tag` is `"WrongLayer"`.
   *
   * @category models
   */
  export type WrongLayer = Extract<Placement, { readonly _tag: "WrongLayer" }>
  /**
   * The wire representation of the `WrongLayer` case of `Placement` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongLayer {
    /**
     * The `WrongLayer` case of `Placement` in its serialized form, with `ending`, `heldBy`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongLayer"
      readonly ending: string
      readonly heldBy: ReadonlyArray<Layer.Encoded>
    }
  }
  /**
   * Narrows `Placement` to records whose `_tag` is `"Internal"`.
   *
   * @category models
   */
  export type Internal = Extract<Placement, { readonly _tag: "Internal" }>
  /**
   * The wire representation of the `Internal` case of `Placement` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Internal {
    /**
     * The `Internal` case of `Placement` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Internal"
    }
  }
  /**
   * The encoded form accepted by the `Placement` schema.
   *
   * @see {@link Placement} for the schema that distinguishes the cases including `Held.Encoded` and `NoEnding.Encoded`
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | NoEnding.Encoded
    | Unknown.Encoded
    | Renamed.Encoded
    | WrongLayer.Encoded
    | Internal.Encoded
}

/**
 * The word before a file's extension, when its name has one: `view` of `Thing.view.ts`, and of `Thing.view.mts`, read
 * through `RepoPath`.
 *
 * @category getters
 */
export const endingOf = (file: string): O.Option<string> =>
  O.flatMap(RepoPath.decodeOption(file), (parts) => parts.ending)

/**
 * The registered kind of a file, by its ending: none when the registry knows no such ending, or when the kind is
 * `sourceOnly` and the file is not under a package's `src/` (a test's or a scratchpad's `*.fixture.ts` is no fixture).
 *
 * **Example** (Reading the fixture kind only under src/)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { registeredKind } from "./Kinds.schema.ts"
 *
 * O.isSome(registeredKind("packages/x/src/Playwright.fixture.ts")) // => true
 * O.isSome(registeredKind("packages/x/test/fixtures/Browser.fixture.ts")) // => false
 * ```
 *
 * @category getters
 */
export const registeredKind = (file: string): O.Option<Kind> =>
  endingOf(file).pipe(
    O.flatMap((ending) => R.get(kinds, ending)),
    O.filter((kind) => !kind.sourceOnly || /(^|\/)src\//.test(file))
  )

/**
 * The one file `internal/` holds in a UI package: the package's identity strings, which `beep create-package` writes
 * as `identity.ts` in the source's `internal` folder.
 *
 * **Details**
 *
 * decision: 2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package
 *
 * **Example** (Identifying the identity module inside a UI package)
 *
 * ```ts
 * import { isUiIdentity } from "./Kinds.schema.ts"
 *
 * isUiIdentity("packages/review/src/internal/identity.ts") // => true
 * isUiIdentity("packages/review/src/Notices/internal/identity.ts") // => false
 * ```
 *
 * @category predicates
 */
export const isUiIdentity = (file: string): boolean => /(^|\/)src\/internal\/identity\.ts$/.test(file)

/**
 * What the registry says of a file a layer holds. `ui` says the file is UI (`isUiFile`, `uiPackages.ts`): a
 * slice's web package, the client, the review kit, the kit and the form package, an app's `web` source folder. Outside UI a file
 * under `internal/` is its package's own and is not asked. In UI `internal/` is no exemption: the source's `identity.ts`
 * there is held, and every other file under an `internal/` folder, a nested one included, is `Internal`. A library's file
 * with no ending is named for its module and is held, but in UI (the kit and the form package): there it takes an
 * ending like every other UI file (the UI layers' batch of kinds: "the kit's seven files named for their module take
 * endings"), so it is `NoEnding`.
 * A host holds only its canonical process entry.
 *
 * **Example** (Classifying a review helper in an internal folder)
 *
 * ```ts
 * import { place } from "./Kinds.schema.ts"
 *
 * place({ file: "packages/review/src/internal/helpers.ts", layer: "review", ui: true })._tag // => "Internal"
 * ```
 *
 * @category getters
 */
export const place = ({
  file,
  layer,
  ui
}: {
  readonly file: string
  readonly layer: Layer
  readonly ui: boolean
}): Placement =>
  Str.includes("/internal/")(file) && !(layer === "host" && O.contains(endingOf(file), "main"))
    ? ui && !isUiIdentity(file)
      ? Placement.cases.Internal.make({})
      : Placement.cases.Held.make({})
    : O.match(endingOf(file), {
        onNone: () => (layer === "library" && !ui ? Placement.cases.Held.make({}) : Placement.cases.NoEnding.make({})),
        onSome: (ending) =>
          O.match(R.get(renamed, ending), {
            onSome: (to) => Placement.cases.Renamed.make({ ending, to }),
            onNone: () =>
              O.match(registeredKind(file), {
                onNone: () => Placement.cases.Unknown.make({ ending }),
                onSome: (kind) =>
                  A.contains(kind.heldBy, layer) &&
                  (layer !== "host" ||
                    ending !== "main" ||
                    /^(?:packages\/[^/]+\/host\/)?src\/bin\.main\.ts$/.test(file))
                    ? Placement.cases.Held.make({})
                    : Placement.cases.WrongLayer.make({ ending, heldBy: kind.heldBy })
              })
          })
      })
