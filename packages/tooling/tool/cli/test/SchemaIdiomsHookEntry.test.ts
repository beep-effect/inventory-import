import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { Repo } from "../src/Repo.service.ts"
import { IdiomSeenHints } from "../src/commands/IdiomHook/IdiomHook.schema.ts"
import { SCHEMA_IDIOM_STATE_ENV } from "../src/commands/SchemaIdioms/SchemaIdiomsHook.task.ts"
import { inTree, json } from "./support/tree.ts"

const runtime = vi.hoisted(() => ({ runMain: vi.fn() }))
vi.mock("@effect/platform-bun/BunRuntime", () => ({ runMain: runtime.runMain }))

it.effect("hands the hook program to BunRuntime.runMain with error reporting off", () =>
  Effect.gen(function* () {
    yield* Effect.promise(() => import("../src/commands/SchemaIdioms/SchemaIdiomsHook.main.ts"))
    expect(runtime.runMain).toHaveBeenCalledOnce()
    const [main, options] = O.getOrThrow(A.head(runtime.runMain.mock.calls))
    expect(Effect.isEffect(main)).toBe(true)
    expect(options).toEqual({ disableErrorReporting: true })
  })
)

it.effect("the Bun entry prints its advisory once and persists the hint digest", () =>
  inTree(
    { "Wire.ts": 'import * as S from "effect/Schema"\nexport const Wire = S.Struct({ timeoutMs: S.Number })\n' },
    Effect.gen(function* () {
      const repo = yield* Repo
      const file = repo.join(repo.root, "Wire.ts")
      const state = repo.join(repo.root, "seen.json")
      const content = yield* repo.text(file)
      const entry = new URL("../src/commands/SchemaIdioms/SchemaIdiomsHook.main.ts", import.meta.url).pathname
      const stdin = json({ session_id: "entry-test", tool_name: "Write", tool_input: { file_path: file, content } })
      const payload = repo.join(repo.root, "payload.json")
      yield* repo.write(payload, `${stdin}\n`)
      const options = { env: { [SCHEMA_IDIOM_STATE_ENV]: state } }
      const args = ["-c", 'cat "$2" | bun "$1"', "hook", entry, payload]
      const first = yield* repo.run("sh", args, options)
      expect([first.code, first.stderr]).toEqual([0, ""])
      expect(first.stdout).toContain("timeoutMs")
      const second = yield* repo.run("sh", args, options)
      expect([second.code, second.stdout, second.stderr]).toEqual([0, "", ""])
      const stored = yield* repo.text(state)
      const digests = yield* S.decodeEffect(S.fromJsonString(IdiomSeenHints))(stored)
      expect(digests).toHaveLength(1)
      expect(A.head(digests)).toEqual(O.some(expect.stringMatching(/^[0-9a-f]{64}$/)))
    })
  )
)
