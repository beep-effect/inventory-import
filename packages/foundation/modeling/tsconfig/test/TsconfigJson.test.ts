import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import {
  ClosedTsconfigJson,
  Reference,
  TsconfigJson,
  TsconfigJsonFromString,
  TsconfigParseError,
  TypeAcquisition,
  WatchOptions
} from "@beep/tsconfig/TsconfigJson"

import { fcRuns } from "./support/fcRuns.ts"

const INLINE_JSONC_WITH_EVERY_TOP_LEVEL_AND_NESTED_SECTION = `{
	// project-wide compiler settings
	"$schema": "https://json.schemastore.org/tsconfig.json",
	"compilerOptions": {
		"target": "ES2023",
		"module": "NodeNext",
		"strict": true,
		"lib": ["esnext", "dom"],
	},
	"extends": "./base.json",
	"files": ["src/index.ts"],
	"include": ["src/**/*.ts"],
	"exclude": ["dist", "node_modules"],
	"references": [
		{ "path": "../core" },
	],
	"watchOptions": {
		"watchFile": "UseFsEvents",
		"watchDirectory": "FixedPollingInterval",
		"fallbackPolling": "DynamicPriority",
		"synchronousWatchDirectory": true,
		"excludeDirectories": ["**/node_modules"],
	},
	"typeAcquisition": {
		"enable": false,
		"include": ["jquery"],
	},
	"compileOnSave": false,
	// tooling extras tsc itself ignores
	"ts-node": { "esm": true },
	"buildOptions": { "verbose": true },
}`

const REAL_UPSTREAM_ROOT_TSCONFIG_EXTENDING_A_PACKAGE = `{
	"$schema": "https://json.schemastore.org/tsconfig.json",
	"extends": "@savvy-web/silk/tsconfig/node/root.json"
}`

describe("TsconfigJsonFromString", () => {
  it.effect(
    "decodes a realistic JSONC document with comments and trailing commas",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TsconfigJsonFromString)(
        INLINE_JSONC_WITH_EVERY_TOP_LEVEL_AND_NESTED_SECTION
      )
      assert.strictEqual(decoded.$schema, "https://json.schemastore.org/tsconfig.json")
      assert.deepStrictEqual(decoded.compilerOptions, {
        target: "es2023",
        module: "nodenext",
        strict: true,
        lib: ["esnext", "dom"]
      })
      assert.strictEqual(decoded.extends, "./base.json")
      assert.deepStrictEqual(decoded.files, ["src/index.ts"])
      assert.deepStrictEqual(decoded.include, ["src/**/*.ts"])
      assert.deepStrictEqual(decoded.exclude, ["dist", "node_modules"])
      assert.deepStrictEqual(decoded.references, [{ path: "../core" }])
      assert.deepStrictEqual(decoded.watchOptions, {
        watchFile: "usefsevents",
        watchDirectory: "fixedpollinginterval",
        fallbackPolling: "dynamicpriority",
        synchronousWatchDirectory: true,
        excludeDirectories: ["**/node_modules"]
      })
      assert.deepStrictEqual(decoded.typeAcquisition, { enable: false, include: ["jquery"] })
      assert.strictEqual(decoded.compileOnSave, false)
      assert.deepStrictEqual(decoded["ts-node"], { esm: true })
      assert.deepStrictEqual(decoded.buildOptions, { verbose: true })
    })
  )

  it.effect(
    "decodes this repo's own root tsconfig.json content",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TsconfigJsonFromString)(REAL_UPSTREAM_ROOT_TSCONFIG_EXTENDING_A_PACKAGE)
      assert.strictEqual(decoded.extends, "@savvy-web/silk/tsconfig/node/root.json")
      assert.strictEqual(decoded.$schema, "https://json.schemastore.org/tsconfig.json")
    })
  )

  it.effect(
    "extends accepts a bare string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TsconfigJsonFromString)(`{ "extends": "./base.json" }`)
      assert.strictEqual(decoded.extends, "./base.json")
    })
  )

  it.effect(
    "extends accepts an array of strings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TsconfigJsonFromString)(`{ "extends": ["./a.json", "pkg/b"] }`)
      assert.deepStrictEqual(decoded.extends, ["./a.json", "pkg/b"])
    })
  )

  it.effect(
    "malformed JSONC fails decode with a schema issue, never throws",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Effect.result(S.decodeEffect(TsconfigJsonFromString)("{ not json "))
      assert.isTrue(Result.isFailure(result))
    })
  )

  it.effect(
    "top-level unknown keys survive decode and encode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TsconfigJsonFromString)(
        `{ "ts-node": { "esm": true }, "buildOptions": { "verbose": true }, "$schema": "x" }`
      )
      assert.deepStrictEqual(decoded["ts-node"], { esm: true })
      assert.deepStrictEqual(decoded.buildOptions, { verbose: true })

      const encoded = yield* S.encodeUnknownEffect(TsconfigJson)(decoded)
      assert.deepStrictEqual(encoded["ts-node"], { esm: true })
      assert.deepStrictEqual(encoded.buildOptions, { verbose: true })
    })
  )
})

describe("Reference", () => {
  it.effect(
    "rejects an empty path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Effect.result(S.decodeEffect(Reference)({ path: "" }))
      assert.isTrue(Result.isFailure(result))
    })
  )

  it.effect(
    "keeps extra keys on a reference entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(Reference)({ path: "../a", circular: true })
      assert.strictEqual(decoded.path, "../a")
      assert.strictEqual(decoded.circular, true)
    })
  )
})

describe("WatchOptions", () => {
  it.effect(
    "decodes watchFile/watchDirectory/fallbackPolling case-insensitively",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(WatchOptions)({
        watchFile: "FixedPollingInterval",
        watchDirectory: "UseFsEvents",
        fallbackPolling: "FixedInterval"
      })
      assert.strictEqual(decoded.watchFile, "fixedpollinginterval")
      assert.strictEqual(decoded.watchDirectory, "usefsevents")
      assert.strictEqual(decoded.fallbackPolling, "fixedinterval")
    })
  )

  it.effect(
    "passes phantom keys through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(WatchOptions)({ force: true })
      assert.strictEqual(decoded.force, true)
    })
  )
})

describe("TypeAcquisition", () => {
  it.effect(
    "decodes the typed fields and preserves passthrough",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(TypeAcquisition)({
        enable: true,
        include: ["jquery"],
        exclude: ["lodash"],
        disableFilenameBasedTypeAcquisition: true,
        futureField: 1
      })
      assert.strictEqual(decoded.enable, true)
      assert.deepStrictEqual(decoded.include, ["jquery"])
      assert.deepStrictEqual(decoded.exclude, ["lodash"])
      assert.strictEqual(decoded.disableFilenameBasedTypeAcquisition, true)
      assert.strictEqual(decoded.futureField, 1)
    })
  )
})

describe("TsconfigParseError", () => {
  it("carries a path and a Defect-wrapped cause", () => {
    const error = TsconfigParseError.make({ path: "/repo/tsconfig.json", cause: new Error("boom") })
    assert.strictEqual(error.path, "/repo/tsconfig.json")
    assert.isTrue(TsconfigParseError.is(error))
  })

  it.effect(
    "preserves the diagnostic cause stack when encoded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cause = new Error("inner")
      const stack = O.getOrThrowWith(O.fromUndefinedOr(cause.stack), () =>
        assert.fail("The diagnostic cause must carry a stack.")
      )
      const error = TsconfigParseError.make({ path: "/repo/tsconfig.json", cause })
      const encoded = yield* TsconfigParseError.encodeEffect(error)
      assert.deepStrictEqual(encoded.cause, {
        name: cause.name,
        message: cause.message,
        stack
      })
    })
  )

  it("allows an empty path when not file-bound", () => {
    const error = TsconfigParseError.make({ path: "", cause: new Error("boom") })
    assert.strictEqual(error.path, "")
  })
})

it.effect.prop(
  "an unknown top-level key survives decoding any generated document",
  [TsconfigJson],
  Effect.fnUntraced(function* ([doc]): Effect.fn.Return<void, S.SchemaError> {
    const decoded = yield* S.decodeEffect(TsconfigJson)({ ...doc, futureTopLevel: "kept" })
    assert.strictEqual(decoded.futureTopLevel, "kept")
  }),
  { arbitrary: fcRuns(100) }
)

describe("ClosedTsconfigJson", () => {
  it("shares the passthrough schema's typed top-level keys and closes every nested section", () => {
    const names = (ast: SchemaAST.AST): ReadonlyArray<PropertyKey> =>
      SchemaAST.isObjects(ast) ? A.map(ast.propertySignatures, (signature) => signature.name) : []
    assert.deepStrictEqual(names(ClosedTsconfigJson.ast), names(TsconfigJson.ast))
    assert.isTrue(
      SchemaAST.isObjects(ClosedTsconfigJson.ast) && A.isReadonlyArrayEmpty(ClosedTsconfigJson.ast.indexSignatures)
    )
  })

  it.effect(
    "rejects unknown keys at every level under onExcessProperty=error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ClosedTsconfigJson> {
      const strict = (input: unknown) =>
        Effect.flip(S.decodeUnknownEffect(ClosedTsconfigJson)(input, { onExcessProperty: "error" }))
      assert.include((yield* strict({ "ts-node": { transpileOnly: true } })).message, '["ts-node"]')
      assert.include((yield* strict({ buildOptions: { verbose: true } })).message, '["buildOptions"]')
      assert.include((yield* strict({ compilerOptions: { bogus: 1 } })).message, '["compilerOptions"]["bogus"]')
      assert.include(
        (yield* strict({ references: [{ path: "./a", custom: true }] })).message,
        '["references"][0]["custom"]'
      )
      assert.include((yield* strict({ watchOptions: { force: "x" } })).message, '["watchOptions"]["force"]')
      assert.include((yield* strict({ typeAcquisition: { bogus: 1 } })).message, '["typeAcquisition"]["bogus"]')
    })
  )

  it.effect(
    "decodes the same realistic document as the passthrough schema when every key is typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const input = {
        compilerOptions: { target: "ES2022", lib: ["DOM"] },
        references: [{ path: "./a" }],
        watchOptions: { watchFile: "UseFsEvents" },
        typeAcquisition: { enable: true },
        compileOnSave: true
      }
      const closed = yield* S.decodeEffect(ClosedTsconfigJson)(input, { onExcessProperty: "error" })
      const open = yield* S.decodeEffect(TsconfigJson)(input)
      assert.deepStrictEqual<unknown>(closed, open)
      const dropped = yield* S.decodeUnknownEffect(ClosedTsconfigJson)({ compileOnSave: true, "ts-node": {} })
      assert.deepStrictEqual(
        dropped,
        ClosedTsconfigJson.make({ compileOnSave: true }),
        "by default an unknown top-level key is dropped rather than kept"
      )
    })
  )
})
