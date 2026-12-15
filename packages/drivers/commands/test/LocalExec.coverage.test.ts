import { assert, it } from "@effect/vitest"
import { assertNone, assertSome, assertUndefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as ChildProcess from "effect/process/ChildProcess"

import { ExecContext, LocalExec, LocalExecError } from "@beep/commands/LocalExec"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

it.effect(
  "empty launcher prefixes preserve argv and optionally set cwd",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, LocalExecError> {
    const command = ChildProcess.make("tool", ["--flag"])
    const context = ExecContext.make({ label: "direct", prefix: [], dlxPrefix: [], scriptPrefix: [] })
    assert.strictEqual(context.apply(command), command)
    assert.strictEqual(context.applyDlx(command), command)
    assert.strictEqual(context.applyScript(command), command)
    const applied = ExecContext.make({
      label: context.label,
      prefix: context.prefix,
      dlxPrefix: context.dlxPrefix,
      scriptPrefix: context.scriptPrefix,
      directory: "/project"
    }).apply(command)
    if (ChildProcess.isStandardCommand(applied)) {
      assert.strictEqual(applied.command, "tool")
      assert.deepStrictEqual(applied.args, ["--flag"])
      assert.strictEqual(applied.options.cwd, "/project")
    } else assert.fail("expected a standard command")
    assertUndefined(command.options.cwd)
    assert.strictEqual(LocalExecError.make({}).message, "Could not determine the project-local execution context")
    assert.strictEqual(
      LocalExecError.make({ directory: "/project" }).message,
      "Could not determine the project-local execution context for /project"
    )
    const context1 = yield* LocalExec.makeTest().context
    assertNone(context1)
    const fromTestLayer = yield* Effect.flatMap(LocalExec, (service) => service.context).pipe(
      providedBy(LocalExec.layerTest())
    )
    assertNone(fromTestLayer)
    const { prefix, dlxPrefix, scriptPrefix } = LocalExec.prefixes("bun")
    const expected = ExecContext.make({ label: "bun", prefix, dlxPrefix, scriptPrefix })
    const withoutOptions = yield* Effect.flatMap(LocalExec, (service) => service.context).pipe(
      providedBy(LocalExec.layerFor("bun"))
    )
    assertSome(withoutOptions, expected)
    const withEmptyOptions = yield* Effect.flatMap(LocalExec, (service) => service.context).pipe(
      providedBy(LocalExec.layerFor("bun", {}))
    )
    assertSome(withEmptyOptions, expected)
  })
)
