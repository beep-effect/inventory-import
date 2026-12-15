/**
 * The laws of `XdgBase.resolve` over any kind, value and HOME.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { XdgBase, XdgBaseEnv, XdgBaseKind } from "@beep/xdg/XdgBase"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const Kind = Arbitrary.schema(XdgBaseKind)
const HomeKind = Arbitrary.schema(XdgBaseKind.omit(["Runtime"]))
const Text = Arbitrary.schema(S.String)

describe("XdgBase laws", () => {
  it.effect.prop(
    "XdgBaseKind: decode(encode(x)) equals x",
    [Kind],
    Effect.fnUntraced(function* ([kind]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(XdgBaseKind)(kind)
      const decoded = yield* S.decodeEffect(XdgBaseKind)(encoded)
      assert.strictEqual(decoded, kind)
    }),
    runs
  )

  it.effect.prop(
    "an absolute value wins verbatim over any HOME",
    [Kind, Text, Text],
    ([kind, body, home]) =>
      Effect.sync(() => {
        assertSome(
          XdgBase.resolve(kind, XdgBaseEnv.make({ value: O.some(`/${body}`), home: O.some(home) })),
          `/${body}`
        )
      }),
    runs
  )

  it.effect.prop(
    "a relative value never appears in the answer, and every answer is absolute",
    [Kind, Text, Text],
    ([kind, value, home]) =>
      Effect.sync(() => {
        const relative = Str.startsWith("/")(value) ? `.${value}` : value
        const resolved = XdgBase.resolve(kind, XdgBaseEnv.make({ value: O.some(relative), home: O.some(`/${home}`) }))
        assertFalse(resolved.pipe(O.exists((dir) => dir === relative || !Str.startsWith("/")(dir))))
      }),
    runs
  )

  it.effect.prop(
    "the runtime directory has no default under HOME",
    [Text],
    ([home]) =>
      Effect.sync(() => {
        assertNone(XdgBase.resolve("Runtime", XdgBaseEnv.make({ value: O.none(), home: O.some(`/${home}`) })))
      }),
    runs
  )

  it.effect.prop(
    "without a valid value, a HOME kind is its default under an absolute HOME, and absent under a relative one",
    [HomeKind, Text],
    ([kind, home]) =>
      Effect.sync(() => {
        const resolved = XdgBase.resolve(kind, XdgBaseEnv.make({ value: O.none(), home: O.some(`/${home}`) }))
        assertTrue(
          O.exists(
            resolved,
            (dir) => Str.startsWith("/")(dir) && !Str.includes("//")(dir) && !Str.includes("/./")(dir)
          ),
          "the default never carries an empty or `.` segment from HOME"
        )
        if (!Str.startsWith("/")(home))
          assertNone(XdgBase.resolve(kind, XdgBaseEnv.make({ value: O.none(), home: O.some(home) })))
      }),
    runs
  )
})
