/**
 * The command that takes a secret's fingerprint prints the erase command for it and no part of the secret, from a pipe
 * with or without a newline at the end, and refuses one too short to be told from a word. Every secret is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Sink from "effect/Sink"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import { fingerprintCommand } from "../src/FingerprintOf.command.ts"
import { saidFailure } from "./support/Processes.fixture.ts"

type Needs = Command.Environment | Digest.Digest

/** Run `bun run beep agents fingerprint` in process with this text piped in. */
const runPiped = (text: string) =>
  Command.runWith(fingerprintCommand, { version: "0.0.0" })([]).pipe(
    Effect.provideService(
      Stdio.Stdio,
      Stdio.make({
        args: Effect.succeed([]),
        stdin: Stream.make(text).pipe(Stream.encodeText),
        stdout: () => Sink.drain,
        stderr: () => Sink.drain
      })
    ),
    Effect.result,
    Effect.map(saidFailure)
  )

/** The lines that the last run printed. */
const lastPrinted = TestConsole.logLines.pipe(
  Effect.map((said) => A.last(A.filter(said, P.isString)).pipe(O.map(Str.split("\n")), O.getOrElse(A.empty<string>)))
)

/** The command that erases an invented secret, with values worked out by another program. */
const eraseLine = (secret: { readonly hash: string; readonly length: number; readonly checksum: string }) =>
  `bun run beep agents erase --fingerprint ${secret.hash} --byte-length ${secret.length} ` +
  `--checksum ${secret.checksum} --reason "<why>"`

/** What the report says before any command. */
const careful =
  "Change the secret first. These commands help to guess a short one, so do not run them in a session that is captured."

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))("the fingerprint command", (it) => {
  it.effect(
    "prints the same erase command for a piped secret with and without a newline at its end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Needs> {
      const line = eraseLine({
        hash: "50e4f79c17c4ec8c809f96ab5e9fd0fd17c3c4fce7babff52edf67a85d99c9ab",
        length: 19,
        checksum: "8c03"
      })
      const whole = yield* runPiped("invented-☃-secret")
      assertSuccess(whole, undefined)
      const printed = yield* lastPrinted
      deepStrictEqual(printed, [careful, "Erase it with:", line])
      yield* runPiped("invented-☃-secret\n")
      const printedAgain = yield* lastPrinted
      deepStrictEqual(printedAgain, [careful, "The newline at the end was left out.", "Erase it with:", line])
    })
  )

  it.effect(
    "prints a second command for a secret that a transcript stores escaped, and no part of the secret",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Needs> {
      const secret = 'plugh "xyzzy" ☃ quux'
      yield* runPiped(secret)
      const printed = yield* lastPrinted
      deepStrictEqual(printed, [
        careful,
        "Transcripts store this secret escaped. Run both. One of them may find nothing:",
        eraseLine({
          hash: "de501d3e5329a16b924c0590fb2438115769c6b6011f60e8e2215344790c3a1a",
          length: 22,
          checksum: "6c9c"
        }),
        eraseLine({
          hash: "ee588185c4d7af20c3005c5c6a21a498b4e64901d26b4086a6b542febd23e85f",
          length: 24,
          checksum: "2368"
        })
      ])
      const said = A.join(printed, "\n")
      const pieces = A.makeBy(secret.length - 4, (at) => Str.slice(at, at + 5)(secret))
      assertTrue(A.every(pieces, (piece) => !Str.includes(piece)(said)))
    })
  )

  it.effect(
    "refuses a secret shorter than eight bytes, and nothing piped at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Needs> {
      const reason = "Give a secret of at least 8 bytes. A shorter one is also found inside ordinary words."
      for (const text of ["seven77\n", ""]) {
        const refused = yield* runPiped(text)
        assertFailure(refused, { tag: "RebuildStopped", reason })
      }
    })
  )
})
