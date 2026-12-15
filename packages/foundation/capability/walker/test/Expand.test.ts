/**
 * `compileAndExpand`: the exact messages, expansion in one call, a pattern that does not compile, a walk that fails,
 * and the strict stat policy passed straight through.
 *
 * @packageDocumentation
 */

import { assert, describe, it, layer } from "@effect/vitest"
import { assertExitSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GlobPatternError, GlobPatternOptions } from "@beep/glob/GlobPattern"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { DescendError } from "@beep/walker/Descend"
import { CompileAndExpandOptions, compileAndExpand, GlobExpansionError } from "@beep/walker/Expand"

import { platform, platformWith } from "./support/fixtures.ts"

const defaults = GlobPatternOptions.make({})

describe("GlobExpansionError — exact synchronous messages", () => {
  it("quotes the pattern and preserves every nested descent message byte", () => {
    const pattern = 'a"\\\n*.ts'
    const cause = DescendError.make({ pattern, reason: "UnreadableDirectory", path: 'src/"\\\tlocked' })
    const error = GlobExpansionError.make({ pattern, cause })
    assert.strictEqual(error.cause, cause)
    assert.strictEqual(
      error.message,
      'glob expansion of "a\\"\\\\\\n*.ts" failed during descend: glob descent for "a\\"\\\\\\n*.ts" could not read "src/\\"\\\\\\tlocked"'
    )
  })

  it("does not truncate a pattern of exactly 64 characters", () => {
    const pattern = Str.repeat(64)("a")
    const cause = DescendError.make({ pattern, reason: "DepthExceeded", path: "" })
    const error = GlobExpansionError.make({ pattern, cause })
    assert.strictEqual(
      error.message,
      `glob expansion of "${pattern}" failed during descend: glob descent for "${pattern}" descended past the depth cap levels below the base directory`
    )
  })

  it("truncates only the expansion prefix after 64 characters and keeps the full cause", () => {
    const prefix = Str.repeat(64)("a")
    const pattern = `${prefix}tail`
    const cause = DescendError.make({ pattern, reason: "UnreadableDirectory", path: "" })
    const error = GlobExpansionError.make({ pattern, cause })
    assert.strictEqual(
      error.message,
      `glob expansion of "${prefix}…" failed during descend: glob descent for "${pattern}" could not read the base directory`
    )
  })
})

const tree = {
  "/proj/readme.md": "",
  "/proj/src/index.ts": "",
  "/proj/src/.hidden.ts": "",
  "/proj/src/lib/util.ts": ""
}

layer(platform(tree), { timeout: "10 seconds" })("compileAndExpand, expansion", (it) => {
  it.effect(
    "the options schema and expansion accept the same positive finite integer depth caps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      for (const { maxDepth, valid } of [
        { maxDepth: 1, valid: true },
        { maxDepth: 256, valid: true },
        { maxDepth: 2 ** 53, valid: true },
        { maxDepth: Number.MAX_VALUE, valid: true },
        { maxDepth: 0, valid: false },
        { maxDepth: -1, valid: false },
        { maxDepth: -2.5, valid: false },
        { maxDepth: 2.5, valid: false },
        { maxDepth: Number.NaN, valid: false },
        { maxDepth: Number.POSITIVE_INFINITY, valid: false },
        { maxDepth: Number.NEGATIVE_INFINITY, valid: false }
      ]) {
        const options = { cwd: "/proj", glob: defaults, maxDepth }
        const decoded = yield* Effect.option(S.decodeEffect(CompileAndExpandOptions)(options))
        assert.strictEqual(O.isSome(decoded), valid)
        const exit = yield* Effect.exit(compileAndExpand("readme.md", options))
        if (valid) assertExitSuccess(exit, ["readme.md"])
        else assert.isTrue(Exit.hasDies(exit))
      }
    })
  )

  it.effect(
    "compiles a pattern source and expands it in one call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const files = yield* compileAndExpand("src/**/*.ts", { cwd: "/proj", glob: defaults })
      assert.deepStrictEqual(files, ["src/index.ts", "src/lib/util.ts"])
    })
  )

  it.effect(
    "a literal pattern fast-paths, exactly as descend does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const compileAndExpand1 = yield* compileAndExpand("readme.md", { cwd: "/proj", glob: defaults })
      assert.deepStrictEqual(compileAndExpand1, ["readme.md"])
    })
  )

  it.effect(
    "zero matches is an empty result, never a failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const compileAndExpand2 = yield* compileAndExpand("src/**/*.js", { cwd: "/proj", glob: defaults })
      assert.deepStrictEqual(compileAndExpand2, [])
      const compileAndExpand3 = yield* compileAndExpand("nope/**/*.ts", { cwd: "/proj", glob: defaults })
      assert.deepStrictEqual(compileAndExpand3, [])
    })
  )

  it.effect(
    "dotfile semantics come from the glob options the call site states",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const withDot = yield* compileAndExpand("src/*.ts", {
        cwd: "/proj",
        glob: GlobPatternOptions.make({ dot: true })
      })
      const withDefaults = yield* compileAndExpand("src/*.ts", { cwd: "/proj", glob: defaults })

      assert.deepStrictEqual(withDot, ["src/.hidden.ts", "src/index.ts"])
      assert.deepStrictEqual(withDefaults, ["src/index.ts"])
    })
  )

  it.effect(
    "passes descend options straight through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const error = yield* Effect.flip(compileAndExpand("**/*.ts", { cwd: "/proj", glob: defaults, maxDepth: 1 }))
      assert.strictEqual(error.stage, "Descend")
      assert.instanceOf(error.cause, DescendError)
      if (!(error.cause instanceof DescendError)) return
      assert.strictEqual(error.cause.reason, "DepthExceeded")
      assert.strictEqual(error.cause.limit, 1, "src/lib sits two levels below cwd, so maxDepth reached descend")
    })
  )
})

layer(platform(tree), { timeout: "10 seconds" })("compileAndExpand, compile failure", (it) => {
  it.effect(
    "an uncompilable pattern fails as GlobExpansionError at the compile stage",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const error = yield* Effect.flip(compileAndExpand(Str.repeat(65_537)("a"), { cwd: "/proj", glob: defaults }))
      assert.instanceOf(error, GlobExpansionError)
      assert.strictEqual(error.stage, "Compile")
    })
  )

  it.effect(
    "keeps the underlying GlobPatternError payload intact",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const error = yield* Effect.flip(compileAndExpand(Str.repeat(17)("{a,b}"), { cwd: "/proj", glob: defaults }))
      assert.instanceOf(error.cause, GlobPatternError)
      if (!(error.cause instanceof GlobPatternError)) return
      assert.strictEqual(error.cause.reason, "ExpansionBudgetExceeded")
      assert.isAbove(error.cause.actual, 0)
      assert.isAbove(error.cause.limit, 0)
    })
  )

  it.effect(
    "carries the offending pattern source and chains as a native Error cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const error = yield* Effect.flip(compileAndExpand(Str.repeat(17)("{a,b}"), { cwd: "/proj", glob: defaults }))
      assert.strictEqual(error.pattern, Str.repeat(17)("{a,b}"))
      assert.instanceOf(error, Error)
      const nativeError: Error = error
      assert.strictEqual(error.cause, nativeError.cause)
      assert.include(error.message, "compile")
    })
  )

  it.effect(
    "never touches the filesystem when the pattern does not compile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const error = yield* Effect.flip(
        compileAndExpand(Str.repeat(65_537)("a"), { cwd: "/nonexistent", glob: defaults })
      )
      assert.strictEqual(error.stage, "Compile")
    })
  )
})

const unreadableTree = {
  "/proj/src/a.ts": "",
  "/proj/src/locked/b.ts": ""
}

layer(platformWith(unreadableTree, { unreadable: HashSet.make("/proj/src/locked") }), { timeout: "10 seconds" })(
  "compileAndExpand, descend failure",
  (it) => {
    it.effect(
      "an unreadable directory fails as GlobExpansionError at the descend stage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const error = yield* Effect.flip(compileAndExpand("src/**/*.ts", { cwd: "/proj", glob: defaults }))
        assert.instanceOf(error, GlobExpansionError)
        assert.strictEqual(error.stage, "Descend")
      })
    )

    it.effect(
      "keeps the underlying DescendError payload intact",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const error = yield* Effect.flip(compileAndExpand("src/**/*.ts", { cwd: "/proj", glob: defaults }))
        assert.instanceOf(error.cause, DescendError)
        if (!(error.cause instanceof DescendError)) return
        assert.strictEqual(error.cause.reason, "UnreadableDirectory")
        assert.strictEqual(error.cause.path, "src/locked")
      })
    )

    it.effect(
      "one catch discriminates both causes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const describe = (error: GlobExpansionError): string =>
          error.cause instanceof GlobPatternError
            ? `bad pattern: ${error.cause.reason}`
            : `unreadable: ${error.cause.path}`

        const compileFailure = yield* Effect.flip(
          compileAndExpand(Str.repeat(65_537)("a"), { cwd: "/proj", glob: defaults })
        )
        const descendFailure = yield* Effect.flip(compileAndExpand("src/**/*.ts", { cwd: "/proj", glob: defaults }))

        assert.strictEqual(describe(compileFailure), "bad pattern: PatternTooLong")
        assert.strictEqual(describe(descendFailure), "unreadable: src/locked")
      })
    )

    it.effect(
      "onUnreadable: skip absorbs the subtree and succeeds",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const files = yield* compileAndExpand("src/**/*.ts", {
          cwd: "/proj",
          glob: defaults,
          onUnreadable: "Skip"
        })
        assert.deepStrictEqual(files, ["src/a.ts"])
      })
    )
  }
)

const statCause = MemoryFileSystem.failure("Unknown", {
  method: "stat",
  path: "/proj/a.ts",
  description: "Injected stat failure (Unknown represents EIO)"
})
layer(
  Layer.mergeAll(
    MemoryFileSystem.layerWith(
      { "/proj/a.ts": "" },
      {
        faults: { stat: (path) => (path === "/proj/a.ts" ? Effect.fail(statCause) : undefined) }
      }
    ),
    Path.layer
  ),
  { timeout: "10 seconds" }
)("compileAndExpand strict stat forwarding", (it) => {
  it.effect(
    "inherits the option schema and keeps the original filesystem failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const options = yield* S.decodeEffect(CompileAndExpandOptions)({
        cwd: "/proj",
        glob: defaults,
        onStatError: "Fail"
      })
      const error = yield* Effect.flip(compileAndExpand("a.ts", options))
      assert.strictEqual(error.stage, "Descend")
      assert.instanceOf(error.cause, DescendError)
      if (S.is(DescendError)(error.cause)) {
        assert.strictEqual(error.cause.reason, "StatFailed")
        assert.strictEqual(error.cause.path, "a.ts")
        assert.strictEqual(error.cause.cause, statCause)
      }
    })
  )
})
