/**
 * The starting points of an experiment: for each, the files `scratch new` writes into its folder. Every one has a
 * test that passes as written, so an experiment starts from something that runs. The files are held to the
 * repository's profile by `scratch:check` and by a test that makes each template and runs it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

// literal-case: typed on the command line (`beep scratch new --template`) and written to an experiment note
const TemplateKit = LiteralKit(["probe", "service", "screen", "verify", "served"])

/**
 * What an experiment starts from
 *
 * **Details**
 *
 * What an experiment starts from: a plain function and its test (`probe`), a service with a twin for tests
 * (`service`), a screen on its own page with the design system and atoms (`screen`), a domain model checked by the
 * prover (`verify`), or a model with a view, a policy and an outside system, served through its Api (`served`).
 *
 * @category models
 */
export const Template = TemplateKit.pipe($I.annotate("Template", { description: "What an experiment starts from" }))

/**
 * The templates' names, for a sentence that lists them.
 *
 * @category constants
 */
export const templates = TemplateKit.literals

/**
 * Whether a template starts from a domain model: it needs the prover's package installed at the root.
 *
 * @category predicates
 */
export const needsProver: (template: Template) => boolean = TemplateKit.match({
  probe: () => false,
  service: () => false,
  screen: () => false,
  verify: () => true,
  served: () => true
})

/**
 * Whether a template's experiment has a page of its own to serve.
 *
 * @category predicates
 */
export const servesPage: (template: Template) => boolean = TemplateKit.match({
  probe: () => false,
  service: () => false,
  screen: () => true,
  verify: () => false,
  served: () => false
})

export type Template = typeof Template.Type
export declare namespace Template {
  /**
   * `Template` on the wire.
   *
   * @category models
   */
  export type Encoded = "probe" | "service" | "screen" | "verify" | "served"
}

/** A file of a new experiment: its name inside the experiment's folder, and its text. */
class TemplateFile extends S.Opaque<TemplateFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The path inside the experiment folder" })),
    text: S.String.pipe(S.annotateKey({ description: "The exact text to write" }))
  }).pipe($I.annotate("TemplateFile", { description: "A file rendered from an experiment template" }))
) {}

/**
 * A file rendered from an experiment template
 *
 * @category models
 */
export type { TemplateFile }

/**
 * Builds a file from its path and exact text.
 *
 * @category constructors
 */
export const templateFile = (input: (typeof TemplateFile)["~type.make.in"]) => TemplateFile.make(input)

const lines = (all: ReadonlyArray<string>): string => `${A.join(all, "\n")}\n`

/**
 * An experiment's name as a type's: `stock-count` is `StockCount`.
 *
 * @category converting
 */
export const typeName = (slug: string): string =>
  A.join(
    A.map(Str.split("-")(slug), (word) => `${Str.toUpperCase(Str.slice(0, 1)(word))}${Str.slice(1)(word)}`),
    ""
  )

const probe = (slug: string): ReadonlyArray<TemplateFile> => {
  const name = typeName(slug)
  return [
    TemplateFile.make({
      name: `${name}.ts`,
      text: lines([
        "/**",
        ` * ${slug}: a first probe. Replace \`canEdit\` with what you are trying. Any package of the repository is imported by`,
        " * its name, as `@inventory/kernel/Role` is here.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as Effect from "effect/Effect"',
        "",
        'import type { Role } from "@inventory/kernel/Role"',
        'import { hasRole } from "@inventory/kernel/Role"',
        "",
        "/** Whether someone with this role may change a record. */",
        'export const canEdit = (role: Role): boolean => hasRole(role, "editor")',
        "",
        "/** The same question as an Effect, so the test shows both ways of asking. */",
        `export const askCanEdit = Effect.fn("${name}.askCanEdit")(function* (role: Role): Effect.fn.Return<boolean> {`,
        "  yield* Effect.logDebug(`asked about ${role}`)",
        "  return canEdit(role)",
        "})"
      ])
    }),
    TemplateFile.make({
      name: `test/${name}.test.ts`,
      text: lines([
        'import { describe, expect, it } from "@effect/vitest"',
        'import * as Effect from "effect/Effect"',
        "",
        `import { askCanEdit, canEdit } from "../${name}.ts"`,
        "",
        `describe("${slug}", () => {`,
        '  it("answers as a plain function", () => {',
        '    expect(canEdit("admin")).toBe(true)',
        '    expect(canEdit("viewer")).toBe(false)',
        "  })",
        "",
        "  it.effect(",
        '    "answers as an Effect",',
        "    Effect.fnUntraced(function* (): Effect.fn.Return<void> {",
        '      const answer = yield* askCanEdit("editor")',
        "      expect(answer).toBe(true)",
        "    })",
        "  )",
        "})"
      ])
    })
  ]
}

const service = (slug: string): ReadonlyArray<TemplateFile> => {
  const name = typeName(slug)
  return [
    TemplateFile.make({
      name: `${name}.ts`,
      text: lines([
        "/**",
        ` * ${slug}: a service and what uses it. The service is what the experiment needs from outside (a store, a clock,`,
        " * another system); `layerMemory` is its twin for tests, with everything in memory.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as Context from "effect/Context"',
        'import * as Effect from "effect/Effect"',
        'import * as HashMap from "effect/HashMap"',
        'import * as Layer from "effect/Layer"',
        'import * as O from "effect/Option"',
        'import * as Ref from "effect/Ref"',
        "",
        "/** A note and the name under which it is kept. */",
        `export interface ${name}Note {`,
        "  readonly name: string",
        "  readonly text: string",
        "}",
        "",
        "/** Operations on the note store. */",
        `export interface ${name}Shape {`,
        `  readonly keep: (note: ${name}Note) => Effect.Effect<void>`,
        "  readonly find: (name: string) => Effect.Effect<O.Option<string>>",
        "}",
        "",
        "/** A place that keeps one note under a name. */",
        `export class ${name} extends Context.Service<${name}, ${name}Shape>()(`,
        `  "@inventory/scratchpad/experiments/${slug}/${name}"`,
        ") {",
        "  /** Everything in memory, and nothing shared between two tests. */",
        "  static readonly layerMemory = Layer.effect(",
        `    ${name},`,
        "    Effect.gen(function* () {",
        "      const kept = yield* Ref.make(HashMap.empty<string, string>())",
        `      const keep: ${name}Shape["keep"] = Effect.fn("${name}.keep")(function* (`,
        `        note: ${name}Note`,
        "      ): Effect.fn.Return<void> {",
        "        yield* Ref.update(kept, HashMap.set(note.name, note.text))",
        "      })",
        `      const find: ${name}Shape["find"] = Effect.fn("${name}.find")(function* (`,
        "        name: string",
        "      ): Effect.fn.Return<O.Option<string>> {",
        "        const all = yield* Ref.get(kept)",
        "        return HashMap.get(all, name)",
        "      })",
        `      return ${name}.of({ keep, find })`,
        "    })",
        "  )",
        "}",
        "",
        "/** Keeps a note unless one is already kept under that name, and says which note stands. */",
        `export const keepOnce = Effect.fn("${name}.keepOnce")(function* (`,
        `  note: ${name}Note`,
        `): Effect.fn.Return<string, never, ${name}> {`,
        `  const store = yield* ${name}`,
        "  const already = yield* store.find(note.name)",
        "  if (O.isSome(already)) return already.value",
        "  yield* store.keep(note)",
        "  return note.text",
        "})"
      ])
    }),
    TemplateFile.make({
      name: `test/${name}.test.ts`,
      text: lines([
        'import { expect, layer } from "@effect/vitest"',
        'import * as Effect from "effect/Effect"',
        "",
        `import { ${name}, keepOnce } from "../${name}.ts"`,
        "",
        `layer(${name}.layerMemory)("${slug}", (it) => {`,
        "  it.effect(",
        '    "the first note under a name stands",',
        `    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ${name}> {`,
        '      const first = yield* keepOnce({ name: "shelf", text: "counted on Monday" })',
        '      const second = yield* keepOnce({ name: "shelf", text: "counted on Tuesday" })',
        '      expect([first, second]).toEqual(["counted on Monday", "counted on Monday"])',
        "    })",
        "  )",
        "})"
      ])
    })
  ]
}

const screen = (slug: string): ReadonlyArray<TemplateFile> => {
  const name = typeName(slug)
  return [
    TemplateFile.make({
      name: `${name}.atoms.ts`,
      text: lines([
        "/**",
        ` * ${slug}: what the screen holds. State is atoms, as in the app: a value the screen holds is \`Atom.make\`, one worked`,
        " * out from others is `Atom.map`.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as Atom from "effect/reactivity/Atom"',
        "",
        'import { sayCounted } from "./Counted.catalog.ts"',
        "",
        "/** How many were counted. */",
        "export const counted = Atom.make(0)",
        "",
        "/** What the screen says about it. */",
        "export const said = Atom.map(counted, sayCounted)"
      ])
    }),
    TemplateFile.make({
      name: "Counted.catalog.ts",
      text: lines([
        "/**",
        " * The message shown beside the item count.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as S from "effect/Schema"',
        "",
        'import type { Book } from "@beep/locale/Catalog"',
        'import * as English from "@beep/locale/English"',
        "",
        "const Counted = S.TaggedUnion({ Count: { count: S.Finite, text: S.String } })",
        "",
        "const book = {",
        "  cases: Counted,",
        '  en: { Count: ".input {$count :number}\\n.match $count\\n1 {{1 item counted}}\\n* {{{$text} items counted}}" },',
        "  es: {},",
        '  "es-MX": {}',
        "} satisfies Book<typeof Counted>",
        "",
        "const say = English.words.say(book)",
        "",
        "/** Describes how many items were counted. */",
        "export const sayCounted = (count: number): string => say(Counted.cases.Count.make({ count, text: String(count) }))"
      ])
    }),
    TemplateFile.make({
      name: `${name}.screen.tsx`,
      text: lines([
        "/**",
        " * The screen's design system components use the atoms beside it.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import { useAtomSet, useAtomValue } from "@effect/atom-react"',
        'import * as Num from "effect/Number"',
        "",
        'import { Button } from "@inventory/ui/components/button"',
        "",
        `import { counted, said } from "./${name}.atoms.ts"`,
        "",
        `export const ${name} = () => {`,
        "  const words = useAtomValue(said)",
        "  const setCounted = useAtomSet(counted)",
        "  return (",
        '    <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">',
        `      <h1 className="text-lg font-semibold">${slug}</h1>`,
        '      <p className="tabular-nums">{words}</p>',
        '      <div className="flex gap-2">',
        "        <Button onClick={() => setCounted(Num.increment)}>Count one</Button>",
        '        <Button variant="outline" onClick={() => setCounted(0)}>',
        "          Start again",
        "        </Button>",
        "      </div>",
        "    </main>",
        "  )",
        "}"
      ])
    }),
    TemplateFile.make({
      name: `test/${name}.test.ts`,
      text: lines([
        'import { describe, expect, it } from "@effect/vitest"',
        'import * as AtomRegistry from "effect/reactivity/AtomRegistry"',
        "",
        `import { counted, said } from "../${name}.atoms.ts"`,
        "",
        `describe("${slug}", () => {`,
        '  it("says what was counted", () => {',
        "    const registry = AtomRegistry.make()",
        '    expect(registry.get(said)).toBe("0 items counted")',
        "    registry.set(counted, 1)",
        '    expect(registry.get(said)).toBe("1 item counted")',
        "  })",
        "})"
      ])
    }),
    TemplateFile.make({
      name: "web.main.tsx",
      text: lines([
        "/**",
        ` * Mounts the experiment served by \`bun run beep scratch serve experiments/${slug}\`.`,
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import { RegistryProvider } from "@effect/atom-react"',
        'import * as O from "effect/Option"',
        "",
        'import * as React from "react"',
        'import * as ReactDOMClient from "react-dom/client"',
        "",
        'import { ThemeProvider } from "@inventory/ui/Theme.component"',
        "",
        `import { ${name} } from "./${name}.screen.tsx"`,
        "",
        'import "./screen.css"',
        "",
        'const root = O.fromNullishOr(document.getElementById("root"))',
        "if (O.isSome(root)) {",
        "  ReactDOMClient.createRoot(root.value).render(",
        "    <React.StrictMode>",
        "      <RegistryProvider>",
        "        <ThemeProvider>",
        `          <${name} />`,
        "        </ThemeProvider>",
        "      </RegistryProvider>",
        "    </React.StrictMode>",
        "  )",
        "}"
      ])
    }),
    TemplateFile.make({
      name: "screen.css",
      text: lines([
        "/* The design system's theme, and the files Tailwind reads class names from: this folder and the components. */",
        '@import "@inventory/ui/theme.css";',
        '@source "./";',
        '@source "../../../packages/foundation/ui-system/ui/src";'
      ])
    }),
    TemplateFile.make({
      name: "index.html",
      text: lines([
        "<!doctype html>",
        '<html lang="en">',
        "  <head>",
        '    <meta charset="UTF-8" />',
        '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        `    <title>${slug} (experiment)</title>`,
        "  </head>",
        "  <body>",
        '    <div id="root"></div>',
        '    <script type="module" src="./web.main.tsx"></script>',
        "  </body>",
        "</html>"
      ])
    })
  ]
}

/**
 * The word that starts an Effect diagnostic's directive, written in two pieces: the language service reads the whole
 * word wherever it stands in a file, a string included, and would turn the diagnostic off in this file.
 */
const diagnosticsWord = "diagnostics"
/**
 * The Effect diagnostic directive prefix inserted into generated scratch sources.
 *
 * @category constants
 */
export const diagnosticDirective = `@effect-${diagnosticsWord}`

const verify = (slug: string): ReadonlyArray<TemplateFile> => {
  const name = typeName(slug)
  return [
    TemplateFile.make({
      name: `${name}.aggregate.ts`,
      text: lines([
        "/**",
        ` * ${slug}: a domain model the prover can read. Commands are decided against a state, events change it, and the`,
        " * rules (`invariants` of a state, `transitions` between two) are what the prover holds every path to. Every",
        " * declaration says what it is in its last argument, as the catalog's model does.",
        " * The prover reads each event or rejection built with `.make` as the instance it builds.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as A from "effect/Array"',
        'import * as Effect from "effect/Effect"',
        'import * as Num from "effect/Number"',
        'import * as S from "effect/Schema"',
        "",
        'import * as Domain from "@alchemy.run/domain"',
        "",
        "const LIMIT = 3",
        "",
        "export class Counted extends Domain.Event(",
        '  "Counted",',
        "  { shelf: S.String },",
        '  { description: "One more was counted on a shelf" }',
        ") {}",
        "",
        "export class ShelfFull extends Domain.Rejection(",
        '  "ShelfFull",',
        "  {},",
        '  { description: "The shelf already holds as many as it may" }',
        ") {}",
        "",
        "export class CountOne extends Domain.Command(",
        '  "CountOne",',
        "  {",
        "    input: { shelf: S.String },",
        "    events: [Counted],",
        "    rejects: [ShelfFull]",
        "  },",
        '  { description: "Count one more on a shelf" }',
        ") {}",
        "",
        "export class Shelf extends Domain.Aggregate(",
        '  "Shelf",',
        "  {",
        "    id: S.String,",
        "    state: S.Struct({ counted: S.Int }),",
        "    initial: { counted: 0 },",
        "    invariants: {",
        "      NeverMoreThanTheLimit: (state) => Num.between(state.counted, { minimum: 0, maximum: LIMIT })",
        "    },",
        "    transitions: {",
        "      TheCountRisesByOne: ({ before, after }) => after.counted === before.counted + 1",
        "    },",
        "    commands: [CountOne],",
        "    keyOf: (command) => command.shelf,",
        "    decide: {",
        '      CountOne: Effect.fn("Shelf.CountOne")(function* (state, command): Effect.fn.Return<',
        "        ReadonlyArray<Counted>,",
        "        ShelfFull",
        "      > {",
        "        if (state.counted >= LIMIT) return yield* ShelfFull.make({})",
        "        return [Counted.make({ shelf: command.shelf })]",
        "      })",
        "    },",
        "    evolve: {",
        "      Counted: (state) => ({ counted: state.counted + 1 })",
        "    }",
        "  },",
        '  { description: "A shelf and how many were counted on it" }',
        ") {}",
        "",
        `export class ${name}Model extends Domain.Model(`,
        `  "${name}Model",`,
        "  {",
        "    aggregates: [Shelf],",
        "    // What must be able to happen: every other rule says what never does, and a model that refuses every",
        "    // command keeps them all. `Verify.model` looks for a sequence of commands that makes each of these true.",
        "    sometimes: {",
        "      AShelfCanBeCounted: (all) => A.some(all.Shelf, (shelf) => shelf.state.counted > 0)",
        "    }",
        "  },",
        `  { description: "${slug}: the shelves and their counts" }`,
        ") {}",
        "",
        "/** What a client may send: every command of the model. An Api declares no rule of its own. */",
        `export class ${name}Api extends Domain.Api(`,
        `  "${name}Api",`,
        `  { model: ${name}Model },`,
        `  { description: "Every command of the model of ${slug}" }`,
        ") {}"
      ])
    }),
    TemplateFile.make({
      name: `test/${name}.test.ts`,
      text: lines([
        "/**",
        " * The story runs the model command by command. The proof checks every rule for all states and inputs.",
        " * The aggregate test also checks that each rule was proved, since Verify accepts searched rules.",
        " * When this model graduates, keep a proof lock generated with UPDATE_VERIFY_LOCK=1 and supply its rule names",
        " * to `require: { proved }`. The catalog verification test shows the full pattern.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as NodeServices from "@effect/platform-node/NodeServices"',
        'import { expect, layer } from "@effect/vitest"',
        'import * as A from "effect/Array"',
        'import * as Effect from "effect/Effect"',
        'import type * as FileSystem from "effect/FileSystem"',
        'import type * as Path from "effect/Path"',
        "",
        'import { Story } from "@alchemy.run/domain/Story"',
        'import * as Verify from "@alchemy.run/domain/Verify"',
        "",
        `import { ${A.join(A.sort(["Counted", "CountOne", "Shelf", "ShelfFull", `${name}Api`, `${name}Model`], Order.String), ", ")} } from "../${name}.aggregate.ts"`,
        "",
        `const story = Story.make(${name}Model, {})`,
        'const shelf = Shelf.ref("a1")',
        'const one = [Story.when(CountOne.make({ shelf: "a1" })), Story.then(shelf, Counted.make({ shelf: "a1" }))]',
        "",
        `layer(NodeServices.layer)("${slug}", (it) => {`,
        '  it.effect("three are counted, and the fourth is refused", () =>',
        '    story(...one, ...one, ...one, Story.when(CountOne.make({ shelf: "a1" })), Story.rejected(ShelfFull.make({})))',
        "  )",
        "",
        "  it.effect(",
        '    "every rule of the shelf is proved, for every state and every input",',
        "    Effect.fnUntraced(function* (): Effect.fn.Return<",
        "      void,",
        "      Verify.VerifyError | Verify.AggregateNotVerified,",
        "      FileSystem.FileSystem | Path.Path",
        "    > {",
        "      const report = yield* Verify.aggregate(Shelf)",
        "      const said = Verify.render(report)",
        "      expect(report.rules, said).not.toEqual([])",
        "      expect(",
        "        A.map(report.rules, (rule) => `${rule.name}: ${rule.standing}`),",
        "        said",
        "      ).toEqual(A.map(report.rules, (rule) => `${rule.name}: proved`))",
        "    }),",
        "    300_000",
        "  )",
        "",
        "  it.effect(",
        '    "the model through its Api: every rule holds, and every command can be taken",',
        "    Effect.fnUntraced(function* (): Effect.fn.Return<",
        "      void,",
        "      Verify.VerifyError | Verify.NotVerified,",
        "      FileSystem.FileSystem | Path.Path",
        "    > {",
        `      const report = yield* Verify.model(${name}Model, { apis: [${name}Api], story })`,
        "      expect(report.undone, Verify.render(report)).toEqual([])",
        "    }),",
        "    300_000",
        "  )",
        "})"
      ])
    })
  ]
}

const served = (slug: string): ReadonlyArray<TemplateFile> => {
  const name = typeName(slug)
  return [
    TemplateFile.make({
      name: `${name}.model.ts`,
      text: lines([
        "/**",
        ` * ${slug}: a model with the blocks the app's own models do not use yet. A view is what a client reads of a shelf; a`,
        " * policy reacts to an event and calls an outside system, which the model declares by the operations it uses and",
        " * never by a vendor; the Api is what a client may send and read. Every declaration says what it is in its last",
        " * argument. The prover reads each event or rejection built with `.make` as the instance it builds.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import * as Effect from "effect/Effect"',
        'import * as Num from "effect/Number"',
        'import * as S from "effect/Schema"',
        "",
        'import * as Domain from "@alchemy.run/domain"',
        'import type { RuntimeContext } from "alchemy/RuntimeContext"',
        "",
        "/** How many a shelf may hold. */",
        "export const LIMIT = 3",
        "",
        "export class Counted extends Domain.Event(",
        '  "Counted",',
        "  { shelf: S.String, counted: S.Int },",
        '  { description: "One more was counted on a shelf: how many it holds now" }',
        ") {}",
        "",
        "export class ShelfFull extends Domain.Rejection(",
        '  "ShelfFull",',
        "  {},",
        '  { description: "The shelf already holds as many as it may" }',
        ") {}",
        "",
        "export class CountOne extends Domain.Command(",
        '  "CountOne",',
        "  {",
        "    input: { shelf: S.String },",
        "    events: [Counted],",
        "    rejects: [ShelfFull]",
        "  },",
        '  { description: "Count one more on a shelf" }',
        ") {}",
        "",
        "export class Shelf extends Domain.Aggregate(",
        '  "Shelf",',
        "  {",
        "    id: S.String,",
        "    state: S.Struct({ counted: S.Int }),",
        "    initial: { counted: 0 },",
        "    invariants: {",
        "      NeverMoreThanTheLimit: (state) => Num.between(state.counted, { minimum: 0, maximum: LIMIT })",
        "    },",
        "    commands: [CountOne],",
        "    keyOf: (command) => command.shelf,",
        "    decide: {",
        '      CountOne: Effect.fn("Shelf.CountOne")(function* (state, command): Effect.fn.Return<',
        "        ReadonlyArray<Counted>,",
        "        ShelfFull",
        "      > {",
        "        if (state.counted >= LIMIT) return yield* ShelfFull.make({})",
        "        return [Counted.make({ shelf: command.shelf, counted: state.counted + 1 })]",
        "      })",
        "    },",
        "    evolve: {",
        "      Counted: (_, event) => ({ counted: event.counted })",
        "    }",
        "  },",
        '  { description: "A shelf and how many were counted on it" }',
        ") {}",
        "",
        "export class ShelfCount extends Domain.View(",
        '  "ShelfCount",',
        "  {",
        "    from: [Shelf],",
        "    key: Shelf,",
        "    state: S.Struct({ counted: S.Int }),",
        "    initial: { counted: 0 },",
        "    evolve: {",
        "      Counted: (_, event) => ({ counted: event.counted })",
        "    }",
        "  },",
        '  { description: "How many were counted on a shelf, as a client reads it" }',
        ") {}",
        "",
        "export class Notifier extends Domain.ExternalSystem(",
        '  "Notifier",',
        "  {",
        "    tell: { args: { shelf: S.String, key: S.String } }",
        "  },",
        '  { description: "Whoever is told that a shelf is full: a message, a mail, another system" }',
        ") {}",
        "",
        "export class TellWhenFull extends Domain.Policy(",
        '  "TellWhenFull",',
        "  { from: Shelf, on: [Counted] },",
        '  { description: "Tells the notifier once a shelf is full" }',
        ") {}",
        "",
        "/**",
        " * The policy's handler. A policy may run twice for one event, so the call carries a key made from the event: the",
        " * notifier tells once for each key it is given.",
        " */",
        "export const TellWhenFullLive = TellWhenFull.toLayer(",
        "  Effect.gen(function* () {",
        "    const notifier = yield* Notifier",
        '    return Effect.fn("TellWhenFull.tell")(function* ({',
        "      event,",
        "      envelope",
        "    }): Effect.fn.Return<void, never, RuntimeContext> {",
        "      if (event.counted < LIMIT) return",
        "      yield* notifier.tell({ shelf: event.shelf, key: `${envelope.stream}/${envelope.seq}` })",
        "    })",
        "  })",
        ")",
        "",
        `export class ${name}Model extends Domain.Model(`,
        `  "${name}Model",`,
        "  {",
        "    aggregates: [Shelf],",
        "    views: [ShelfCount],",
        "    policies: [TellWhenFull]",
        "  },",
        `  { description: "${slug}: the shelves, what a client reads of each, and who is told when one is full" }`,
        ") {}",
        "",
        "/** What a client may send and read: every command and view of the model. An Api declares no rule of its own. */",
        `export class ${name}Api extends Domain.Api(`,
        `  "${name}Api",`,
        `  { model: ${name}Model },`,
        `  { description: "Every command and view of the model of ${slug}" }`,
        ") {}"
      ])
    }),
    TemplateFile.make({
      name: `test/${name}.test.ts`,
      text: lines([
        "/**",
        " * The story checks policy calls in order. The in-process API exercises the client against a memory host",
        " * with a notifier that records each call.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import { describe, expect, it, layer } from "@effect/vitest"',
        'import * as Context from "effect/Context"',
        'import * as Effect from "effect/Effect"',
        'import * as Layer from "effect/Layer"',
        'import * as Queue from "effect/Queue"',
        "",
        'import * as Domain from "@alchemy.run/domain"',
        'import { Story } from "@alchemy.run/domain/Story"',
        "",
        "import {",
        `  ${A.join(A.sort(["Counted", "CountOne", `${name}Api`, `${name}Model`, "Notifier", "Shelf", "ShelfCount", "ShelfFull", "TellWhenFullLive"], Order.String), ",\n  ")}`,
        `} from "../${name}.model.ts"`,
        "",
        `const story = Story.make(${name}Model, { layer: TellWhenFullLive, stub: [Notifier] })`,
        'const shelf = Shelf.ref("a1")',
        "const count = (counted: number) => [",
        '  Story.when(CountOne.make({ shelf: "a1" })),',
        '  Story.then(shelf, Counted.make({ shelf: "a1", counted }))',
        "]",
        "",
        `describe("${slug}, as a story", () => {`,
        "  it.effect(",
        '    "the third count fills the shelf, the notifier is told with a key made from the event, and the view reads three",',
        "    () =>",
        "      story(",
        "        ...count(1),",
        "        ...count(2),",
        "        ...count(3),",
        '        Story.call(Notifier.tell, { shelf: "a1", key: "Shelf/a1/3" }),',
        "        Story.succeed(Notifier.tell, undefined),",
        "        Story.view(ShelfCount, shelf, { counted: 3 }),",
        '        Story.when(CountOne.make({ shelf: "a1" })),',
        "        Story.rejected(ShelfFull.make({}))",
        "      )",
        "  )",
        "",
        "  it.effect(",
        '    "a story that leaves the policy\'s call unanswered fails, and names the call",',
        "    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {",
        "      const failed = yield* story(...count(1), ...count(2), ...count(3)).pipe(Effect.flip)",
        '      expect(String(failed)).toContain("unanswered external system calls at the end of the story")',
        '      expect(String(failed)).toContain("Notifier.tell")',
        "    })",
        "  )",
        "})",
        "",
        "interface Notice {",
        "  readonly shelf: string",
        "  readonly key: string",
        "}",
        "",
        "export interface ToldShape {",
        "  readonly notices: Queue.Queue<Notice>",
        "}",
        "",
        "/** What the notifier's twin was told, for the test to read. */",
        "class Told extends Context.Service<Told, ToldShape>()(",
        `  "@inventory/scratchpad/experiments/${slug}/test/${name}.test/Told"`,
        ") {",
        "  static readonly layer = Layer.effect(",
        "    Told,",
        "    Effect.gen(function* () {",
        '      const notices: ToldShape["notices"] = yield* Queue.unbounded<Notice>()',
        "      return Told.of({ notices })",
        "    })",
        "  )",
        "}",
        "",
        "/** The notifier's twin: it tells nobody, and keeps each call. */",
        "const NotifierTwin = Notifier.toLayer(",
        "  Effect.gen(function* () {",
        "    const { notices } = yield* Told",
        "    return { tell: (call) => Queue.offer(notices, call).pipe(Effect.asVoid) }",
        "  })",
        ")",
        "",
        "/** The model hosted in memory with the twin, and the twin's record beside it. */",
        `const Host = ${name}Model.layer(TellWhenFullLive).pipe(`,
        "  Layer.provide(Layer.mergeAll(NotifierTwin, Domain.InMemory)),",
        "  Layer.provideMerge(Told.layer)",
        ")",
        "",
        `type Client = Effect.Success<typeof ${name}Api.clientInProcess>`,
        `type ApiServices = Effect.Services<typeof ${name}Api.clientInProcess>`,
        'type CountCall = ReturnType<Client["CountOne"]>',
        'type ApiFailure = Effect.Error<CountCall | ReturnType<Client["ShelfCount"]["get"]>> | Effect.Success<CountCall>',
        "",
        `layer(Host)("${slug}, through its Api", (it) => {`,
        "  it.effect(",
        '    "three counts are taken and the fourth refused, the view reads three, and the notifier is told once",',
        "    Effect.fnUntraced(function* (): Effect.fn.Return<void, ApiFailure, ApiServices | Told> {",
        `      const client = yield* ${name}Api.clientInProcess`,
        '      const first = yield* client.CountOne({ shelf: "a1" })',
        '      const second = yield* client.CountOne({ shelf: "a1" })',
        '      const third = yield* client.CountOne({ shelf: "a1" })',
        '      const refused = yield* client.CountOne({ shelf: "a1" }).pipe(Effect.flip)',
        "      expect(refused).toBeInstanceOf(ShelfFull)",
        '      const read = yield* client.ShelfCount.get("a1", { atLeast: [first, second, third] })',
        "      expect(read).toMatchObject({ counted: 3 })",
        "      // The policy runs after the event, never in the same step: the take waits for its call.",
        "      const { notices } = yield* Told",
        "      const call = yield* Queue.take(notices)",
        '      expect(call).toEqual({ shelf: "a1", key: "Shelf/a1/3" })',
        "      const left = yield* Queue.size(notices)",
        "      expect(left).toBe(0)",
        "    }, Effect.scoped)",
        "  )",
        "})"
      ])
    })
  ]
}

/**
 * The files of a new experiment, by its template. `verify` and `served` are written only once the prover's package is
 * installed at the root (`Scratch.task.ts` refuses them with a sentence until then).
 *
 * @category getters
 */
export const filesOf = (template: Template): ((slug: string) => ReadonlyArray<TemplateFile>) =>
  TemplateKit.match(template, {
    probe: () => probe,
    service: () => service,
    screen: () => screen,
    verify: () => verify,
    served: () => served
  })
