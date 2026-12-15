import { assert, it } from "@effect/vitest"
import { assertUndefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

/** Spawn one scripted tool, kill it, and read every stream and file descriptor its handle offers. */
const exerciseHandle = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const service = yield* ChildProcessSpawner.ChildProcessSpawner
  const handle = yield* service.spawn(ChildProcess.make("tool"))
  yield* handle.kill()
  yield* Stream.run(Stream.make(new Uint8Array([1, 2])), handle.getInputFd(3))
  const fromOutputFd = yield* Stream.runCollect(handle.getOutputFd(4))
  assert.deepStrictEqual(fromOutputFd, [])
  const drained = yield* Stream.run(Stream.make(new Uint8Array([3])), handle.stdin)
  assertUndefined(drained)
  const all = yield* handle.all.pipe(
    Stream.decodeText,
    Stream.runFold(
      () => "",
      (text, part) => text + part
    )
  )
  assert.strictEqual(all, "outerr")
})

/** Spawn one tool whose argument and environment values are partly redacted. */
const spawnRedacted = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const service = yield* ChildProcessSpawner.ChildProcessSpawner
  yield* service.spawn(
    ChildProcess.make("tool", ["--token", Redacted.make("secret")], {
      env: { TOKEN: Redacted.make("hidden"), PLAIN: "visible", UNSET: undefined }
    })
  )
})

it.effect(
  "scripted handles accept kill, drain additional input fds and expose empty output fds",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Scope.Scope> {
    const spawner = ScriptedSpawner.make(() => ({ stdout: "out", stderr: "err" }))
    yield* exerciseHandle().pipe(providedBy(spawner.layer))
  })
)

it.effect(
  "scripted spawns record and script redacted args and env values unwrapped",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, Scope.Scope> {
    const seen: Array<ReadonlyArray<string>> = []
    const spawner = ScriptedSpawner.make(({ args }) => {
      seen.push(args)
      return { stdout: "" }
    })
    yield* spawnRedacted().pipe(providedBy(spawner.layer))
    assert.deepStrictEqual(seen, [["--token", "secret"]])
    assert.deepStrictEqual(spawner.spawns[0]?.args, ["--token", "secret"])
    assert.deepStrictEqual(spawner.spawns[0]?.env, { TOKEN: "hidden", PLAIN: "visible", UNSET: undefined })
  })
)
