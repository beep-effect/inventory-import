import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import {
  ClosedCompilerOptions,
  CompilerOptions,
  Jsx,
  Module,
  ModuleDetection,
  ModuleResolution,
  NewLine,
  Target
} from "@beep/tsconfig/CompilerOptions"

describe("CompilerOptions", () => {
  it.effect(
    "decodes a full realistic options object preserving every field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(CompilerOptions)({
        target: "es2023",
        module: "nodenext",
        moduleResolution: "bundler",
        strict: true,
        lib: ["esnext", "dom"],
        paths: { "#app/*": ["./src/*"] }
      })
      assert.strictEqual(decoded.target, "es2023")
      assert.strictEqual(decoded.module, "nodenext")
      assert.strictEqual(decoded.moduleResolution, "bundler")
      assert.strictEqual(decoded.strict, true)
      assert.deepStrictEqual(decoded.lib, ["esnext", "dom"])
      assert.deepStrictEqual(decoded.paths, { "#app/*": ["./src/*"] })
    })
  )

  it.effect(
    "decodes enum values case-insensitively",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const target = yield* S.decodeEffect(CompilerOptions)({ target: "ES2023" })
      assert.strictEqual(target.target, "es2023")

      const mod = yield* S.decodeEffect(CompilerOptions)({ module: "NodeNext" })
      assert.strictEqual(mod.module, "nodenext")
    })
  )

  it.effect(
    "rejects an unknown enum value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Effect.result(S.decodeEffect(CompilerOptions)({ target: "es9999" }))
      assert.isTrue(Result.isFailure(result))
    })
  )

  it.effect(
    "passes unknown option keys through and preserves them across encode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(CompilerOptions)({ strict: true, futureOption: 42 })
      assert.strictEqual(decoded.strict, true)
      assert.strictEqual(decoded.futureOption, 42)

      const encoded = yield* S.encodeUnknownEffect(CompilerOptions)(decoded)
      assert.strictEqual(encoded.futureOption, 42)
    })
  )

  it.effect(
    "treats dead options as passthrough, not errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(CompilerOptions)({ charset: "utf8", out: "x.js" })
      assert.strictEqual(decoded.charset, "utf8")
      assert.strictEqual(decoded.out, "x.js")
    })
  )

  it.effect(
    "decodes maxNodeModuleJsDepth as a number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(CompilerOptions)({ maxNodeModuleJsDepth: 2 })
      assert.strictEqual(decoded.maxNodeModuleJsDepth, 2)
    })
  )

  it.effect(
    "keeps unknown keys on plugins array elements",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(CompilerOptions)({
        plugins: [{ name: "x", extra: 1 }]
      })
      assert.strictEqual(decoded.plugins?.[0]?.name, "x")
      const plugin = decoded.plugins?.[0]
      assert.isDefined(plugin)
      assert.strictEqual(plugin.extra, 1)
    })
  )

  describe("enum value schemas", () => {
    it.effect(
      "Target decodes case-insensitively and rejects unknown members",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(Target)("ES2015")
        assert.strictEqual(decoded, "es2015")
        const result = yield* Effect.result(S.decodeEffect(Target)("es9999"))
        assert.isTrue(Result.isFailure(result))
      })
    )

    it.effect(
      "Module decodes case-insensitively",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(Module)("NodeNext")
        assert.strictEqual(decoded, "nodenext")
      })
    )

    it.effect(
      "ModuleResolution decodes case-insensitively",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(ModuleResolution)("Bundler")
        assert.strictEqual(decoded, "bundler")
      })
    )

    it.effect(
      "Jsx decodes case-insensitively",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(Jsx)("React-JSX")
        assert.strictEqual(decoded, "react-jsx")
      })
    )

    it.effect(
      "NewLine decodes case-insensitively",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(NewLine)("CRLF")
        assert.strictEqual(decoded, "crlf")
      })
    )

    it.effect(
      "ModuleDetection decodes case-insensitively",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* S.decodeEffect(ModuleDetection)("Force")
        assert.strictEqual(decoded, "force")
      })
    )
  })
})

describe("CompilerOptions round-trip", () => {
  class SubsetWithEveryKeyOptionalSoGeneratorWalksSubsets extends S.Opaque<
    SubsetWithEveryKeyOptionalSoGeneratorWalksSubsets,
    { readonly brand: unique symbol }
  >()(
    S.Struct({
      strict: S.optionalKey(S.Boolean),
      // literal-case: TypeScript compilerOptions.target values
      target: S.optionalKey(S.Literals(["es5", "es2015", "es2023", "esnext"])),
      maxNodeModuleJsDepth: S.optionalKey(S.Int.check(S.isBetween({ minimum: 0, maximum: 10 })))
    })
  ) {}

  it.effect.prop(
    "decode ∘ encode is identity over a generated subset of typed fields",
    [SubsetWithEveryKeyOptionalSoGeneratorWalksSubsets],
    Effect.fnUntraced(function* ([subset]): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(CompilerOptions)(subset)
      const encoded = yield* S.encodeUnknownEffect(CompilerOptions)(decoded)
      const redecoded = yield* S.decodeEffect(CompilerOptions)(encoded)
      assert.deepStrictEqual(redecoded, decoded)
    })
  )
})

describe("ClosedCompilerOptions", () => {
  it("shares the passthrough schema's typed key universe", () => {
    const names = (ast: SchemaAST.AST): ReadonlyArray<PropertyKey> =>
      SchemaAST.isObjects(ast) ? A.map(ast.propertySignatures, (signature) => signature.name) : []
    assert.deepStrictEqual(names(ClosedCompilerOptions.ast), names(CompilerOptions.ast))
    assert.isTrue(names(ClosedCompilerOptions.ast).length > 100)
    assert.isTrue(
      SchemaAST.isObjects(ClosedCompilerOptions.ast) &&
        A.isReadonlyArrayEmpty(ClosedCompilerOptions.ast.indexSignatures),
      "the closed view has no index signature"
    )
    assert.isTrue(
      SchemaAST.isObjects(CompilerOptions.ast) && CompilerOptions.ast.indexSignatures.length === 1,
      "the passthrough view has one index signature"
    )
  })

  it.effect(
    "rejects an unknown option under onExcessProperty=error and drops it by default",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ClosedCompilerOptions> {
      const input = { target: "ESNext", strict: true, futureOption: "kept" }
      const error = yield* Effect.flip(S.decodeEffect(ClosedCompilerOptions)(input, { onExcessProperty: "error" }))
      assert.include(error.message, '["futureOption"]')
      const dropped = yield* S.decodeEffect(ClosedCompilerOptions)(input)
      assert.deepStrictEqual(dropped, ClosedCompilerOptions.make({ target: "esnext", strict: true }))
      const kept = yield* S.decodeEffect(CompilerOptions)(input)
      assert.strictEqual(kept.futureOption, "kept", "the passthrough schema keeps the unknown option")
    })
  )

  it.effect(
    "rejects null and explicit undefined for an optional key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ClosedCompilerOptions> {
      const strict = S.decodeUnknownEffect(ClosedCompilerOptions)
      assert.include((yield* Effect.flip(strict({ strict: null }))).message, '["strict"]')
      assert.include((yield* Effect.flip(strict({ strict: undefined }))).message, '["strict"]')
    })
  )
})
