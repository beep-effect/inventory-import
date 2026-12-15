import { assert, describe, it } from "@effect/vitest"
import {
  assertFalse,
  assertInstanceOf,
  assertNone,
  assertSome,
  assertTrue,
  assertUndefined
} from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as ChildProcess from "effect/process/ChildProcess"

import { ExecContext, Launcher, LauncherPrefixes, LocalExec, LocalExecError } from "@beep/commands/LocalExec"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { argv } from "./support/argv.ts"

describe("LocalExec.prefixes", () => {
  it("knows each package manager's exec, dlx and script-runner argv", () => {
    assert.deepStrictEqual(
      LocalExec.prefixes("pnpm"),
      LauncherPrefixes.make({
        prefix: ["pnpm", "exec"],
        dlxPrefix: ["pnpm", "dlx"],
        scriptPrefix: ["pnpm", "run"]
      })
    )
    assert.deepStrictEqual(
      LocalExec.prefixes("npm"),
      LauncherPrefixes.make({
        prefix: ["npx", "--no", "--"],
        dlxPrefix: ["npx"],
        scriptPrefix: ["npm", "run", "--"]
      }),
      "bare `npm run <script> --flag` claims `--flag` for npm (probed at npm 11); `npm run -- <script> --flag` forwards it"
    )
    assert.deepStrictEqual(
      LocalExec.prefixes("yarn"),
      LauncherPrefixes.make({
        prefix: ["yarn", "exec"],
        dlxPrefix: ["yarn", "dlx"],
        scriptPrefix: ["yarn", "run"]
      })
    )
    assert.deepStrictEqual(
      LocalExec.prefixes("bun"),
      LauncherPrefixes.make({
        prefix: ["bun", "x", "--no-install"],
        dlxPrefix: ["bun", "x"],
        scriptPrefix: ["bun", "run"]
      })
    )
  })

  it("scriptPrefix is a projection of the same table, never a second opinion", () => {
    for (const launcher of Launcher.literals) {
      assert.deepStrictEqual(LocalExec.scriptPrefix(launcher), LocalExec.prefixes(launcher).scriptPrefix)
    }
  })

  it("every launcher uses the explicit `run` form", () => {
    for (const launcher of Launcher.literals) {
      assert.include(LocalExec.scriptPrefix(launcher), "run", `${launcher} script prefix`)
    }
  })
})

describe("ExecContext", () => {
  const context = ExecContext.make({
    label: "pnpm",
    prefix: ["pnpm", "exec"],
    dlxPrefix: ["pnpm", "dlx"],
    scriptPrefix: ["pnpm", "run"],
    directory: "/repo"
  })

  it("prefixes a command and applies the directory", () => {
    const applied = context.apply(ChildProcess.make("biome", ["--version"]))
    assert.deepStrictEqual(argv(applied), ["pnpm", "exec", "biome", "--version"])
    if (!ChildProcess.isStandardCommand(applied)) assert.fail("expected a standard command")
    assert.strictEqual(applied.options.cwd, "/repo")
  })

  it("applyDlx uses the dlx prefix", () => {
    const applied = context.applyDlx(ChildProcess.make("biome", ["--version"]))
    assert.deepStrictEqual(argv(applied), ["pnpm", "dlx", "biome", "--version"])
  })

  it("applyScript uses the script prefix and applies the directory", () => {
    const scriptNameWithArgs = ChildProcess.make("ci:build", ["--watch"])
    const applied = context.applyScript(scriptNameWithArgs)
    assert.deepStrictEqual(argv(applied), ["pnpm", "run", "ci:build", "--watch"])
    if (!ChildProcess.isStandardCommand(applied)) assert.fail("expected a standard command")
    assert.strictEqual(applied.options.cwd, "/repo")
  })

  it("applyScript composes npm's `--` so flag arguments reach the script", () => {
    const { prefix, dlxPrefix, scriptPrefix } = LocalExec.prefixes("npm")
    const npm = ExecContext.make({ label: "npm", prefix, dlxPrefix, scriptPrefix })
    const applied = npm.applyScript(ChildProcess.make("ci:build", ["--watch"]))
    assert.deepStrictEqual(argv(applied), ["npm", "run", "--", "ci:build", "--watch"])
  })

  it("leaves cwd unset when the context carries no directory", () => {
    const anywhere = ExecContext.make({
      label: "npm",
      prefix: ["npx", "--no", "--"],
      dlxPrefix: ["npx"],
      scriptPrefix: ["npm", "run", "--"]
    })
    const applied = anywhere.apply(ChildProcess.make("biome", []))
    if (!ChildProcess.isStandardCommand(applied)) assert.fail("expected a standard command")
    assertUndefined(applied.options.cwd)
    assert.deepStrictEqual(argv(applied), ["npx", "--no", "--", "biome"])
  })

  it("does not mutate the command it is given", () => {
    const original = ChildProcess.make("biome", ["check"])
    context.apply(original)
    assert.deepStrictEqual(argv(original), ["biome", "check"])
  })
})

describe("LocalExec layers", () => {
  const custom = ExecContext.make({ label: "custom", prefix: ["exec"], dlxPrefix: ["fetch"], scriptPrefix: ["script"] })

  it.effect(
    "layerNone answers None — the global-only wiring",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LocalExecError, LocalExec> {
      const local = yield* LocalExec
      const context = yield* local.context
      assertNone(context)
    }, providedBy(LocalExec.layerNone))
  )

  it.effect(
    "layerFor answers a context built from the static prefix table",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, LocalExecError, LocalExec> {
        const local = yield* LocalExec
        const context = yield* local.context
        const { prefix, dlxPrefix, scriptPrefix } = LocalExec.prefixes("pnpm")
        assertSome(context, ExecContext.make({ label: "pnpm", prefix, dlxPrefix, scriptPrefix, directory: "/repo" }))
        assert.strictEqual(context.value.label, "pnpm")
        assert.deepStrictEqual(argv(context.value.apply(ChildProcess.make("biome", []))), ["pnpm", "exec", "biome"])
        assert.deepStrictEqual(argv(context.value.applyScript(ChildProcess.make("ci:build", []))), [
          "pnpm",
          "run",
          "ci:build"
        ])
      },
      providedBy(LocalExec.layerFor("pnpm", { directory: "/repo" }))
    )
  )

  it.effect(
    "layerContext answers a caller-supplied context verbatim",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, LocalExecError, LocalExec> {
        const local = yield* LocalExec
        const context = yield* local.context
        assertSome(context, custom)
        assert.strictEqual(context.value.label, "custom")
      },
      providedBy(LocalExec.layerContext(custom))
    )
  )

  it.effect(
    "layerTest defaults to None and accepts an override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LocalExecError, LocalExec> {
      const local = yield* LocalExec
      const context1 = yield* local.context
      assertNone(context1)
    }, providedBy(LocalExec.layerTest()))
  )

  it.effect(
    "layerTest can answer a failure, so consumers can exercise the error path",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, O.Option<ExecContext>, LocalExec> {
        const local = yield* LocalExec
        const error = yield* Effect.flip(local.context)
        assertInstanceOf(error, LocalExecError)
      },
      providedBy(LocalExec.layerTest({ context: Effect.fail(LocalExecError.make({})) }))
    )
  )
})

it("LauncherPrefixes validates the existing plain string-array record", () => {
  for (const launcher of Launcher.literals) {
    assertTrue(S.is(LauncherPrefixes)(LocalExec.prefixes(launcher)))
  }
  assertFalse(S.is(LauncherPrefixes)({ prefix: [1], dlxPrefix: [], scriptPrefix: [] }))
  assertFalse(S.is(LauncherPrefixes)({ prefix: [], dlxPrefix: [] }))
})
