/**
 * `dev https` run through the app's command line (`Command.runWith`, read through `TestConsole`), with mkcert and
 * Vite stood in for, for the cases step 2's proof compared: no mkcert and no certificate, a certificate mkcert makes
 * (Vite then stopped with Ctrl-C, exit 130), and your own pair naming files that are not there. And its two decisions
 * that need no server: which words reach Vite (`bun run dev:https -- --port 5174` hands
 * `--port 5174` on, and the CLI's own help stays the CLI's), and which certificate it uses (your own pair only when
 * both files are named).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import type { AppShape, ToolRun } from "../src/App.service.ts"
import { CommandFailed, ToolExited } from "../src/Cli.errors.ts"
import { passedThrough } from "../src/Cli.rules.ts"
import { devCommand } from "../src/commands/Dev/Dev.command.ts"
import { madeLines, noCertificate, ownPair } from "../src/commands/Dev/Https.rules.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const dev = cliOf(devCommand)

/** mkcert and Vite stood in for: mkcert answers `-version` when `mkcert` is there and writes the pair it is asked for; Vite is stopped with Ctrl-C. Each run is kept. */
const standIns = (input: {
  readonly mkcert: boolean
  readonly attached: MutableRef.MutableRef<ReadonlyArray<ToolRun>>
}) =>
  Effect.fnUntraced(function* (_root: string): Effect.fn.Return<Partial<AppShape>, never, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const installed: AppShape["installed"] = (inPackage) => Effect.succeed(`/modules/${inPackage}`)
    const capture: AppShape["capture"] = () => Effect.succeed({ stdout: "", stderr: "", code: input.mkcert ? 0 : 127 })
    const attach: AppShape["attach"] = Effect.fnUntraced(function* (tool): Effect.fn.Return<number> {
      MutableRef.update(input.attached, A.append(tool))
      if (tool.command !== "mkcert") return 130
      const [cert, key] = [A.get(tool.args, 1), A.get(tool.args, 3)]
      yield* Effect.forEach(A.getSomes([cert, key]), (file) => fs.writeFileString(file, `PEM of ${file}`), {
        concurrency: 1,
        discard: true
      }).pipe(Effect.orDie)
      return 0
    })
    return { installed, capture, attach }
  })

describe("dev https, run through its command line", () => {
  it.effect(
    "says to install mkcert or name a pair when there is no certificate and no mkcert",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attached = MutableRef.make(A.empty<ToolRun>())
      const ran = yield* ranIn({
        tree: {},
        run: dev(["dev", "https"]),
        tools: standIns({ mkcert: false, attached })
      })
      expect(ran.result).toEqual(Result.fail(CommandFailed.make({ message: noCertificate })))
      expect([ran.out, ran.err, MutableRef.get(attached)]).toEqual([[], [], []])
    })
  )

  it.effect(
    "makes a certificate with mkcert, says so, and hands Vite its own words and the pair as text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attached = MutableRef.make(A.empty<ToolRun>())
      const ran = yield* ranIn({
        tree: {},
        run: dev(passedThrough(["dev", "https", "--port", "5199"])),
        tools: standIns({ mkcert: true, attached })
      })
      const runs = MutableRef.get(attached)
      expect(ran.out).toEqual(madeLines)
      expect(ran.result).toEqual(Result.fail(ToolExited.make({ tool: "vite", code: 130 })))
      expect(A.map(runs, (run) => run.command)).toEqual(["mkcert", "/modules/.bin/vite"])
      const vite = A.getUnsafe(runs, 1)
      expect(vite.args).toEqual(["--port", "5199"])
      expect(Formatter.format(vite.env)).toContain("<redacted>")
      expect(
        Eq.equals(vite.env, {
          INVENTORY_HTTPS_CERT_PEM: `PEM of ${ran.root}/.wrangler/certs/localhost.pem`,
          INVENTORY_HTTPS_KEY_PEM: Redacted.make(`PEM of ${ran.root}/.wrangler/certs/localhost-key.pem`)
        })
      ).toBe(true)
    })
  )

  it.effect(
    "names the file of your own pair that could not be read, and starts nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attached = MutableRef.make(A.empty<ToolRun>())
      const ran = yield* ranIn({
        tree: {},
        run: dev(["dev", "https"]),
        tools: standIns({ mkcert: true, attached }),
        env: { DEV_HTTPS_CERT: "/nope/cert.pem", DEV_HTTPS_KEY: "/nope/key.pem" }
      })
      const said = Result.isFailure(ran.result) ? ran.result.failure.message : ""
      expect(
        Str.startsWith(`${diagnosticPath({ text: "/nope/cert.pem", file: "/nope/cert.pem" })} could not be read: `)(
          said
        )
      ).toBe(true)
      expect([ran.out, ran.err, MutableRef.get(attached)]).toEqual([[], [], []])
    })
  )
})

describe("dev https", () => {
  it("hands Vite's own words on after `--`, and leaves every other command and the CLI's help alone", () => {
    expect(passedThrough(["dev", "https", "--port", "5174", "--strictPort"])).toEqual([
      "dev",
      "https",
      "--",
      "--port",
      "5174",
      "--strictPort"
    ])
    expect(passedThrough(["dev", "https"])).toEqual(["dev", "https"])
    expect(passedThrough(["dev", "https", "--help"])).toEqual(["dev", "https", "--help"])
    expect(passedThrough(["dev", "https", "--", "--port", "1"])).toEqual(["dev", "https", "--", "--port", "1"])
    expect(passedThrough(["db", "migrate"])).toEqual(["db", "migrate"])
  })

  it("uses your own certificate only when both files are named, and otherwise the one it makes", () => {
    expect(ownPair({ cert: O.some("c.pem"), key: O.some("k.pem") })).toEqual(O.some({ cert: "c.pem", key: "k.pem" }))
    expect(ownPair({ cert: O.some("c.pem"), key: O.none() })).toEqual(O.none())
    expect(ownPair({ cert: O.none(), key: O.none() })).toEqual(O.none())
  })
})
