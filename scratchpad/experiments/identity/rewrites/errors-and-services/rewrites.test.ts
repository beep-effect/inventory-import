/**
 * Each ported declaration beside the original it replaces, imported from the package as it is on `main`: the
 * identifier, the tag, `.name`, `String(error)`, the line the repository's own reporter writes, the first line of
 * Effect's `Cause.pretty`, that the schema still decodes and encodes, and that each service still resolves through a
 * Layer. The originals stay imported so the before and after are read, never remembered.
 */
import { NodeServices } from "@effect/platform-node"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import * as Logging from "@beep/observability/Logging"
import * as D1Before from "@beep/d1/D1Error"
import * as ImportStoreBefore from "@inventory/catalog-domain/Import/ImportStore.port"
import * as ItemsOfRowBefore from "@inventory/catalog-domain/Review/ItemsOfRow.reference"
import { itemsOfRow } from "@inventory/catalog-domain/Review/Review.rules"
import * as IdentityBefore from "@inventory/kernel/Identity"
import * as StorageBefore from "@inventory/kernel/Storage"

import * as AppBefore from "../../../../../apps/inventory/cli/src/App.service.ts"
import * as CliBefore from "../../../../../apps/inventory/cli/src/Cli.errors.ts"
import { App } from "./app/App.service.ts"
import { CheckFailed, CommandFailed, ToolExited, ToolUnstarted } from "./app/Cli.errors.ts"
import { ComparedAt, ImportStore, type ImportStoreShape } from "./catalog-domain/ImportStore.port.ts"
import { ItemsOfRow } from "./catalog-domain/ItemsOfRow.reference.ts"
import { D1BatchMismatch, D1Error, D1Stage } from "./d1/D1.errors.ts"
import { Identity } from "./Identity.middleware.ts"
import { StorageStep, StorageUnavailable } from "./Storage.errors.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)
const titleOf = (schema: S.Top): string | undefined => SchemaAST.resolveTitle(schema.ast)
const firstLine = (text: string): string => A.headNonEmpty(Str.split(text, "\n"))

/** What a person or a log reader sees of one failure. */
interface Printed {
  readonly name: string
  readonly string: string
  readonly pretty: string
  readonly reported: string
}

/**
 * How one failure prints: its `.name`, `String(error)`, the first line of `Cause.pretty`, and the line
 * `@beep/observability`'s `logReporter` writes for it (the reporter every Worker installs), its time and fiber left out.
 */
const printed = Effect.fnUntraced(function* (error: Error): Effect.fn.Return<Printed> {
  const lines: Array<string> = []
  const collector = Logger.make((options) => {
    lines.push(
      pipe(Logger.formatLogFmt.log(options), Str.replace(/^timestamp=\S+ /, ""), Str.replace(/ fiber=#\d+/, ""))
    )
  })
  yield* Layer.mergeAll(ErrorReporter.layer([Logging.logReporter]), Logger.layer([collector])).pipe(
    Layer.build,
    Effect.flatMap((context) =>
      Effect.fail(error).pipe(Effect.withErrorReporting, Effect.provideContext(context), Effect.exit)
    ),
    Effect.scoped
  )
  return {
    name: error.name,
    string: String(error),
    pretty: Cause.fail(error).pipe(Cause.pretty, firstLine),
    reported: A.join(lines, "\n")
  }
})

/** The service `key` as the Layer `layer` builds it: what a program provided with that Layer reads. */
const resolvedThrough =
  <ROut>(layer: Layer.Layer<ROut>) =>
  <Shape>(key: Context.Key<ROut, Shape>): Effect.Effect<Shape> =>
    layer.pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(Effect.service(key), context)),
      Effect.scoped
    )

describe("kernel: Storage.errors.ts", () => {
  it("StorageStep keeps its statics and takes the package's name", () => {
    expect(idOf(StorageBefore.StorageStep)).toBe("@beep/inventory/kernel/Storage/StorageStep")
    expect(idOf(StorageStep)).toBe("@inventory/kernel/StorageStep")
    expect(titleOf(StorageBefore.StorageStep)).toBe("StorageStep")
    expect(titleOf(StorageStep)).toBeUndefined()
    expect(StorageStep.Enum.write).toBe("write")
    expect(StorageStep.is.read("read")).toBe(true)
  })

  it.effect("StorageUnavailable: identifier, tag, name and every printed form", () =>
    Effect.gen(function* () {
      expect(idOf(StorageBefore.StorageUnavailable)).toBe("@beep/inventory/kernel/Storage/StorageUnavailable")
      expect(idOf(StorageUnavailable)).toBe("@inventory/kernel/StorageUnavailable")
      expect(StorageUnavailable.identifier).toBe("@inventory/kernel/StorageUnavailable")

      const before = StorageBefore.StorageUnavailable.make({ during: "write" })
      const after = StorageUnavailable.make({ during: "write" })
      expect(after._tag).toBe("StorageUnavailable")
      const printedBefore = yield* printed(before)
      const printedAfter = yield* printed(after)
      expect(printedBefore).toEqual({
        name: "@beep/inventory/kernel/Storage/StorageUnavailable",
        string: "@beep/inventory/kernel/Storage/StorageUnavailable",
        // Effect writes `<name>: <message>`, and the message is empty: the colon stays.
        pretty: "@beep/inventory/kernel/Storage/StorageUnavailable: ",
        reported:
          'level=ERROR message="Refused: StorageUnavailable" app.storage.during=write error.kind=failure error.type=@beep/inventory/kernel/Storage/StorageUnavailable'
      })
      expect(printedAfter).toEqual({
        name: "@inventory/kernel/StorageUnavailable",
        string: "@inventory/kernel/StorageUnavailable",
        pretty: "@inventory/kernel/StorageUnavailable: ",
        reported:
          'level=ERROR message="Refused: StorageUnavailable" app.storage.during=write error.kind=failure error.type=@inventory/kernel/StorageUnavailable'
      })
    })
  )

  it.effect("StorageUnavailable still decodes, encodes and is caught by its tag; the 503 is kept", () =>
    Effect.gen(function* () {
      const decoded = yield* S.decodeEffect(StorageUnavailable)({ _tag: "StorageUnavailable", during: "read" })
      expect(decoded).toBeInstanceOf(StorageUnavailable)
      const encoded = yield* S.encodeEffect(StorageUnavailable)(decoded)
      expect(encoded).toEqual({ _tag: "StorageUnavailable", during: "read" })
      expect(SchemaAST.resolve(StorageUnavailable.ast)?.["httpApiStatus"]).toBe(503)
      expect(SchemaAST.resolveDescription(StorageUnavailable.ast)).toBe(
        "The records could not be reached. Nothing of a failed write was saved; try again in a moment."
      )
      const caught = yield* Effect.fail(decoded).pipe(Effect.catchTag("StorageUnavailable", (e) => Effect.succeed(e.during)))
      expect(caught).toBe("read")
    })
  )
})

describe("@beep/d1: D1.errors.ts (a cause, a message getter, statics)", () => {
  it.effect("D1Error: identifier, tag, name, message and every printed form", () =>
    Effect.gen(function* () {
      expect(idOf(D1Before.D1Error)).toBe("@beep/d1/D1Error/D1Error")
      expect(idOf(D1Error)).toBe("@beep/d1/D1Error")
      expect(idOf(D1Stage)).toBe("@beep/d1/D1Stage")

      const before = D1Before.D1Error.during("execute", 2)(new globalThis.Error("no such table: items"))
      const after = D1Error.during("execute", 2)(new globalThis.Error("no such table: items"))
      expect(after._tag).toBe("D1Error")
      expect(after.message).toBe(before.message)
      expect(after.message).toBe("D1 statement 2 failed in SQL")
      const printedBefore = yield* printed(before)
      const printedAfter = yield* printed(after)
      expect(printedBefore).toEqual({
        name: "@beep/d1/D1Error/D1Error",
        string: "@beep/d1/D1Error/D1Error: D1 statement 2 failed in SQL",
        pretty: "@beep/d1/D1Error/D1Error: D1 statement 2 failed in SQL",
        reported:
          'level=INFO message="Refused: D1Error" error.kind=failure error.type=@beep/d1/D1Error/D1Error'
      })
      expect(printedAfter).toEqual({
        name: "@beep/d1/D1Error",
        string: "@beep/d1/D1Error: D1 statement 2 failed in SQL",
        pretty: "@beep/d1/D1Error: D1 statement 2 failed in SQL",
        reported: 'level=INFO message="Refused: D1Error" error.kind=failure error.type=@beep/d1/D1Error'
      })
      // The cause still hangs under the error in the pretty print: Effect renders `[cause]` from the field.
      expect(Cause.pretty(Cause.fail(after))).toContain("[cause]: Error: no such table: items")
    })
  )

  it.effect("D1Error's statics keep working, and it decodes and encodes with its cause", () =>
    Effect.gen(function* () {
      const moved = D1Error.atStatement(4)(D1Error.atExecution(new globalThis.Error("x")))
      expect([moved.stage, moved.statement]).toEqual(["execute", 4])
      const encoded = yield* S.encodeEffect(D1Error)(moved)
      expect(encoded._tag).toBe("D1Error")
      const decoded = yield* S.decodeEffect(D1Error)(encoded)
      expect(decoded).toBeInstanceOf(D1Error)
      expect(decoded.message).toBe("D1 statement 4 failed in SQL")
    })
  )

  it.effect("D1BatchMismatch: name and printed form", () =>
    Effect.gen(function* () {
      expect(idOf(D1BatchMismatch)).toBe("@beep/d1/D1BatchMismatch")
      const after = D1BatchMismatch.make({ statements: 3, answers: 2 })
      expect(after._tag).toBe("D1BatchMismatch")
      const printedBefore = yield* printed(D1Before.D1BatchMismatch.make({ statements: 3, answers: 2 }))
      const printedAfter = yield* printed(after)
      expect(printedBefore.string).toBe("@beep/d1/D1Error/D1BatchMismatch: D1 batch sent 3 statements and got 2 answers")
      expect(printedAfter.string).toBe("@beep/d1/D1BatchMismatch: D1 batch sent 3 statements and got 2 answers")
    })
  )
})

describe("@inventory/app: Cli.errors.ts (no identifier today)", () => {
  it.effect("CommandFailed: the name was the tag and is now the path", () =>
    Effect.gen(function* () {
      expect(idOf(CliBefore.CommandFailed)).toBe("CommandFailed")
      expect(idOf(CommandFailed)).toBe("@inventory/app/CommandFailed")
      expect(SchemaAST.resolveDescription(CliBefore.CommandFailed.ast)).toBeUndefined()
      expect(SchemaAST.resolveDescription(CommandFailed.ast)).toBe(
        "The command could not do its work, and says why in one sentence"
      )

      const sentence = "pnpm is not installed: run `bun install` at the repository root."
      const before = CliBefore.CommandFailed.make({ message: sentence })
      const after = CommandFailed.make({ message: sentence })
      expect(after._tag).toBe("CommandFailed")
      expect(after.message).toBe(sentence)
      const printedBefore = yield* printed(before)
      const printedAfter = yield* printed(after)
      expect(printedBefore).toEqual({
        name: "CommandFailed",
        string: `CommandFailed: ${sentence}`,
        pretty: `CommandFailed: ${sentence}`,
        reported: 'level=INFO message="Refused: CommandFailed" error.kind=failure error.type=CommandFailed'
      })
      expect(printedAfter).toEqual({
        name: "@inventory/app/CommandFailed",
        string: `@inventory/app/CommandFailed: ${sentence}`,
        pretty: `@inventory/app/CommandFailed: ${sentence}`,
        reported:
          'level=INFO message="Refused: CommandFailed" error.kind=failure error.type=@inventory/app/CommandFailed'
      })
    })
  )

  it.effect("ToolExited, ToolUnstarted, CheckFailed: name and String change the same way", () =>
    Effect.gen(function* () {
      expect(String(CliBefore.ToolExited.make({ tool: "vite", code: 2 }))).toBe("ToolExited")
      expect(String(ToolExited.make({ tool: "vite", code: 2 }))).toBe("@inventory/app/ToolExited")
      expect(String(CliBefore.ToolUnstarted.make({ tool: "vite", reason: "ENOENT" }))).toBe("ToolUnstarted")
      expect(String(ToolUnstarted.make({ tool: "vite", reason: "ENOENT" }))).toBe("@inventory/app/ToolUnstarted")
      expect(String(CliBefore.CheckFailed.make({}))).toBe("CheckFailed")
      expect(String(CheckFailed.make({}))).toBe("@inventory/app/CheckFailed")
      const checkFailed = yield* printed(CheckFailed.make({}))
      expect(checkFailed.pretty).toBe("@inventory/app/CheckFailed: ")
    })
  )

  it.effect("the four still decode, encode and are caught by their tags; the exit code is kept", () =>
    Effect.gen(function* () {
      const exited = yield* S.decodeEffect(ToolExited)({ _tag: "ToolExited", tool: "vite", code: 3 })
      expect(exited.code).toBe(3)
      const exitedOnTheWire = yield* S.encodeEffect(ToolExited)(exited)
      expect(exitedOnTheWire).toEqual({ _tag: "ToolExited", tool: "vite", code: 3 })
      const failed = yield* S.decodeEffect(CommandFailed)({ _tag: "CommandFailed", message: "m" })
      const failedOnTheWire = yield* S.encodeEffect(CommandFailed)(failed)
      expect(failedOnTheWire).toEqual({ _tag: "CommandFailed", message: "m" })
      const checkOnTheWire = yield* S.encodeEffect(CheckFailed)(CheckFailed.make({}))
      expect(checkOnTheWire).toEqual({ _tag: "CheckFailed" })
      const tag = yield* Effect.fail(ToolUnstarted.make({ tool: "t", reason: "r" })).pipe(
        Effect.catchTags({ ToolUnstarted: (e) => Effect.succeed(e._tag) })
      )
      expect(tag).toBe("ToolUnstarted")
    })
  )
})

describe("services: keys before and after, and each resolves through a Layer", () => {
  it.effect("ImportStore (a port, key written by hand today)", () =>
    Effect.gen(function* () {
      expect(ImportStoreBefore.ImportStore.key).toBe("@inventory/catalog-domain/Import/ImportStore.port/ImportStore")
      expect(ImportStore.key).toBe("@inventory/catalog-domain/ImportStore")
      expect(idOf(ImportStoreBefore.ComparedAt)).toBe("ComparedAt")
      expect(idOf(ComparedAt)).toBe("@inventory/catalog-domain/ComparedAt")
      const compared = yield* S.decodeEffect(ComparedAt)({ revision: 1, saves: 0 })
      expect(compared).toEqual({ revision: 1, saves: 0 })

      // The test reads no member, only that the service resolves: an empty record stands for the whole shape, which
      // the checker cannot accept without the assertion.
      const store = {} as ImportStoreShape
      const resolved = yield* resolvedThrough(Layer.succeed(ImportStore, store))(ImportStore)
      expect(resolved).toBe(store)
    })
  )

  it.effect("ItemsOfRow (a Context.Reference): default, and a Layer's value", () =>
    Effect.gen(function* () {
      expect(ItemsOfRowBefore.ItemsOfRow.key).toBe("@inventory/catalog-domain/Review/ItemsOfRow")
      expect(ItemsOfRow.key).toBe("@inventory/catalog-domain/ItemsOfRow")
      const byDefault = yield* ItemsOfRow
      expect(byDefault).toBe(itemsOfRow)
      const other: typeof itemsOfRow = () => []
      const provided = yield* resolvedThrough(Layer.succeed(ItemsOfRow, other))(ItemsOfRow)
      expect(provided).toBe(other)
    })
  )

  it.effect("Identity (an HttpApiMiddleware.Service)", () =>
    Effect.gen(function* () {
      expect(IdentityBefore.Identity.key).toBe("@beep/inventory/kernel/Identity/Identity")
      expect(Identity.key).toBe("@inventory/kernel/Identity")
      const middleware = Identity.of(() => Effect.die("never run in this test"))
      const resolved = yield* resolvedThrough(Layer.succeed(Identity, middleware))(Identity)
      expect(resolved).toBe(middleware)
    })
  )

  it.effect("App (a service with statics, key written by hand today)", () =>
    Effect.gen(function* () {
      expect(AppBefore.App.key).toBe("@inventory/app/cli/src/App.service/App")
      expect(App.key).toBe("@inventory/app/App")
      const app = yield* resolvedThrough(App.inFolder("/nowhere").pipe(Layer.provide(NodeServices.layer)))(App)
      expect(app.dir).toBe("/nowhere")
      expect(app.file("a", "b")).toBe("/nowhere/a/b")
      expect(Context.get(Context.make(App, app), App)).toBe(app)
    })
  )
})
