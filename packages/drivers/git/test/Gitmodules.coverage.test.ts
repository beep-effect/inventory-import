import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { GitConfigEditError, GitConfigParseError } from "@beep/git/GitConfig"
import { GitConfig } from "@beep/git/GitConfig"
import type { GitmodulesParseError } from "@beep/git/Gitmodules"
import { Gitmodules, GitmodulesDecodeError, GitmodulesEntry } from "@beep/git/Gitmodules"

const refused = <A, E>(result: Result.Result<A, E>): E => {
  assertFailure(result, result.pipe(Result.getFailure, O.getOrThrow))
  return result.failure
}

describe("Gitmodules coverage", () => {
  it("decode errors render field-specific and generic invalid values", () => {
    assert.strictEqual(
      GitmodulesDecodeError.make({ submodule: "lib", reason: "MissingUrl" }).message,
      'submodule "lib" has no url'
    )
    assert.strictEqual(
      GitmodulesDecodeError.make({ submodule: "lib", reason: "InvalidValue" }).message,
      'submodule "lib": invalid value "" for a field'
    )
    assert.strictEqual(
      GitmodulesDecodeError.make({ submodule: "lib", reason: "InvalidValue", field: "ignore", value: "bad" }).message,
      'submodule "lib": invalid value "bad" for ignore'
    )
  })

  it("bare mandatory or string-valued fields fail with the corresponding typed error", () => {
    const cases: ReadonlyArray<readonly [string, string, GitmodulesDecodeError["reason"]]> = [
      ["path\nurl = u", "path", "MissingPath"],
      ["path = p\nurl", "url", "MissingUrl"],
      ["path = p\nurl = u\nbranch", "branch", "InvalidValue"],
      ["path = p\nurl = u\nupdate", "update", "InvalidValue"],
      ["path = p\nurl = u\nignore", "ignore", "InvalidValue"]
    ]
    for (const [body, field, reason] of cases) {
      const error = pipe(
        refused(Gitmodules.parseResult(`[submodule "lib"]\n${body}\n`)),
        O.liftPredicate(GitmodulesDecodeError.is),
        O.getOrThrow
      )
      assert.strictEqual(error.field, field)
      assert.strictEqual(error.reason, reason)
      assert.isUndefined(error.value)
    }
  })

  it.effect(
    "shallow setters write false and remove the key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      const config = yield* GitConfig.parse('[submodule "lib"]\npath = p\nurl = u\n')
      const written = yield* Effect.fromResult(Gitmodules.setShallow(config, "lib", false))
      assert.deepStrictEqual(written.getAll({ section: "submodule", subsection: "lib", key: "shallow" }), ["false"])
      const removed = yield* Effect.fromResult(Gitmodules.setShallow(written, "lib"))
      assertNone(removed.get({ section: "submodule", subsection: "lib", key: "shallow" }))
    })
  )

  it.effect(
    "adding entries writes every boolean and on-demand spelling",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigEditError | GitmodulesParseError> {
      const config = yield* GitConfig.parse("")
      for (const fetchRecurseSubmodules of [true, false, "on-demand"] as const) {
        const entry = GitmodulesEntry.make({
          name: "lib",
          path: "p",
          url: "u",
          shallow: false,
          fetchRecurseSubmodules
        })
        const added = yield* Effect.fromResult(Gitmodules.add(config, entry))
        const decoded = yield* Gitmodules.parse(added.stringify())
        assert.deepStrictEqual(decoded.entries, [entry])
      }
    })
  )

  it.effect(
    "adding an unchecked invalid entry preserves the first surgical refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError> {
      const config = yield* GitConfig.parse("")
      const invalidName = GitmodulesEntry.make({ name: "bad\nname", path: "p", url: "u" }, { disableChecks: true })
      assert.strictEqual(refused(Gitmodules.add(config, invalidName)).reason, "InvalidSubsection")
      const invalidPath = GitmodulesEntry.make({ name: "lib", path: "p\0", url: "u" }, { disableChecks: true })
      assert.strictEqual(refused(Gitmodules.add(config, invalidPath)).reason, "InvalidValue")
      const decoded = yield* Effect.result(
        S.decodeEffect(Gitmodules.FromString)('[submodule "lib"]\npath = p\nurl = u\nignore = bad\n')
      )
      refused(decoded)
    })
  )
})
