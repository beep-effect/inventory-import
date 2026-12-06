/**
 * Canaries for the page route of blind capture: tab choice, blur before read, conceal after the vault write, and
 * the four-field receipt.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertExitFailure, assertExitSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { RepoError } from "../src/Cli.errors.ts"
import type { DevToolsShape } from "../src/commands/Secrets/PageCapture.service.ts"
import {
  DevTools,
  concealInPage,
  pageSecretSourceLive,
  readInPage
} from "../src/commands/Secrets/PageCapture.service.ts"
import { DevToolsPage, SecretReceipt } from "../src/commands/Secrets/SecretCapture.schema.ts"
import type { SecretVaultShape } from "../src/commands/Secrets/SecretCapture.service.ts"
import { SecretVault } from "../src/commands/Secrets/SecretCapture.service.ts"
import { capturePage } from "../src/commands/Secrets/Secrets.command.ts"

const canary = "ghp_synthetic-page-capture-canary"
const reference = `op://${Str.repeat(26)("v")}/${Str.repeat(26)("i")}/password`
const input = {
  page: "https://github.com/settings/tokens",
  selector: "#new-oauth-token",
  vault: "test",
  title: "Synthetic page capture"
}
const tab = (url: string) =>
  DevToolsPage.make({
    type: "page",
    url,
    webSocketDebuggerUrl: O.some("ws://127.0.0.1:9222/devtools/page/fixture")
  })
const shownOnce = [tab("https://github.com/settings/tokens/new"), tab("https://example.com/")]

const ReceiptKeys = S.fromJsonString(SecretReceipt).pipe(S.decodeUnknownEffect)

const exercise = Effect.fnUntraced(function* ({
  pages: listed = shownOnce,
  shown = { kind: "One", value: canary },
  concealed = { kind: "Concealed", replaced: 3 },
  stored = Effect.succeed(reference),
  arguments: args = input
}: {
  readonly pages?: ReadonlyArray<DevToolsPage>
  readonly shown?: unknown
  readonly concealed?: unknown
  readonly stored?: Effect.Effect<string, RepoError>
  readonly arguments?: typeof input
}): Effect.fn.Return<{
  readonly exit: Exit.Exit<void, RepoError>
  readonly stdout: ReadonlyArray<string>
  readonly stderr: ReadonlyArray<string>
  readonly steps: ReadonlyArray<string>
  readonly expressions: ReadonlyArray<string>
}> {
  const steps = yield* Ref.make(A.empty<string>())
  const expressions = yield* Ref.make(A.empty<string>())
  const pages: DevToolsShape["pages"] = Ref.update(steps, A.append("pages")).pipe(Effect.as(listed))
  const evaluate: DevToolsShape["evaluate"] = ({ expression }) => {
    const text = Redacted.value(expression)
    const isRead = Str.startsWith(`(${readInPage})`)(text)
    return Ref.update(steps, A.append(isRead ? "read" : "conceal")).pipe(
      Effect.andThen(Ref.update(expressions, A.append(text))),
      Effect.as(isRead ? shown : concealed)
    )
  }
  const devTools = Layer.succeed(DevTools, DevTools.of({ pages, evaluate }))
  const store: SecretVaultShape["store"] = ({ value }) => {
    expect(Redacted.value(value) === canary).toBe(true)
    return Ref.update(steps, A.append("store")).pipe(Effect.andThen(stored))
  }
  const generate: SecretVaultShape["generate"] = () =>
    Effect.die(RepoError.make({ path: "page capture test", message: "Generation is not part of page capture" }))
  const vault = Layer.succeed(SecretVault, SecretVault.of({ store, generate }))
  const stdout: Array<string> = []
  const stderr: Array<string> = []
  const logs: Array<string> = []
  const captureConsole: Console.Console = {
    ...console,
    log: (value: unknown) => {
      stdout.push(String(value))
    },
    error: (value: unknown) => {
      stderr.push(String(value))
    }
  }
  const exit = yield* capturePage(args).pipe(
    Effect.provideService(Console.Console, captureConsole),
    Effect.provide([
      pageSecretSourceLive.pipe(Layer.provide(devTools)),
      vault,
      Digest.layerWebCrypto,
      Logger.layer([
        Logger.make(({ message }) => {
          logs.push(String(message))
        })
      ])
    ]),
    Effect.exit
  )
  expect(A.some(stdout, Str.includes(canary))).toBe(false)
  expect(A.some(stderr, Str.includes(canary))).toBe(false)
  expect(A.some(logs, Str.includes(canary))).toBe(false)
  if (Exit.isFailure(exit)) {
    expect(Str.includes(canary)(Cause.pretty(exit.cause))).toBe(false)
    expect(Str.includes(canary)(String(exit.cause))).toBe(false)
  }
  return { exit, stdout, stderr, steps: yield* Ref.get(steps), expressions: yield* Ref.get(expressions) }
})

const unreadable = RepoError.make({
  path: "secrets capture-page",
  message:
    "Could not read exactly one element with a single-line value of 5 to 4096 characters. Check the selector, that one tab shows the page and that the value is still shown."
})

it.effect(
  "reads the one shown value, stores it, conceals the page and prints only the four receipt fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const run = yield* exercise({})
    assertExitSuccess(run.exit, undefined)
    expect(run.steps).toEqual(["pages", "read", "store", "pages", "conceal"])
    expect(run.stderr).toEqual([])
    expect(run.stdout).toHaveLength(1)
    const receipt = yield* ReceiptKeys(run.stdout[0])
    expect(receipt).toEqual(
      SecretReceipt.make({ reference, length: canary.length, prefix: "ghp_", hash: receipt.hash })
    )
    expect(Str.includes(canary)(run.expressions[0] ?? "")).toBe(false)
    expect(Str.includes(`"${input.selector}"`)(run.expressions[0] ?? "")).toBe(true)
    expect(Str.startsWith(`(${concealInPage})`)(run.expressions[1] ?? "")).toBe(true)
  })
)

it("blurs the element before it reads the value", () => {
  const beforeRead = A.headNonEmpty(Str.split("const shown")(readInPage))
  expect(Str.includes("blur(")(beforeRead)).toBe(true)
  expect(Str.includes("textContent")(beforeRead)).toBe(false)
})

it.effect.each([
  { pages: [tab("https://example.com/")] },
  { pages: [tab("https://github.com/settings/tokens/new"), tab("https://github.com/settings/tokens/1")] },
  { pages: [tab("https://github.com.example.net/settings/tokens")] }
])(
  "refuses unless exactly one open tab starts with the page, before reading",
  Effect.fnUntraced(function* ({ pages }: { readonly pages: ReadonlyArray<DevToolsPage> }): Effect.fn.Return<void> {
    const run = yield* exercise({ pages })
    assertExitFailure(run.exit, Cause.fail(unreadable))
    expect(run.steps).toEqual(["pages"])
    expect(run.stdout).toEqual([])
  })
)

it.effect.each([
  { shown: { kind: "None" } },
  { shown: { kind: "Many" } },
  { shown: { kind: "One", value: `${canary}\n${canary}` } },
  { shown: { kind: "One", value: "ghp_" } },
  { shown: { kind: "One" } },
  { shown: canary }
])(
  "refuses a selector that does not show one single-line value, before any vault write",
  Effect.fnUntraced(function* ({ shown }: { readonly shown: unknown }): Effect.fn.Return<void> {
    const run = yield* exercise({ shown })
    assertExitFailure(run.exit, Cause.fail(unreadable))
    expect(run.steps).toEqual(["pages", "read"])
    expect(run.stdout).toEqual([])
  })
)

it.effect(
  "leaves the page blurred and says so when the vault write fails",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const run = yield* exercise({
      stored: Effect.fail(RepoError.make({ path: "op", message: `refused ${canary}` }))
    })
    assertExitFailure(
      run.exit,
      Cause.fail(
        RepoError.make({
          path: "op",
          message:
            "Could not confirm the vault write and receipt. The page still shows the value, blurred. Run op-doctor and inspect the requested vault before retrying."
        })
      )
    )
    expect(run.steps).toEqual(["pages", "read", "store"])
    expect(run.stdout).toEqual([])
  })
)

it.effect(
  "prints the receipt and a warning when the page cannot be concealed after the write",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const run = yield* exercise({ concealed: { kind: "Concealed", replaced: 0 } })
    assertExitSuccess(run.exit, undefined)
    expect(run.steps).toEqual(["pages", "read", "store", "pages", "conceal"])
    expect(run.stdout).toHaveLength(1)
    expect(run.stderr).toEqual([
      "1Password holds the value, but the page could not be concealed. Close that tab before any screenshot."
    ])
  })
)

it.effect.each([
  "http://example.com/",
  "https://github.com",
  `https://${canary}@github.com/`,
  "file:///tmp/token.html",
  "javascript:alert(1)"
])(
  "refuses a page that is not an HTTPS origin and path or a loopback fixture, before asking the browser",
  Effect.fnUntraced(function* (page: string): Effect.fn.Return<void> {
    const run = yield* exercise({ arguments: { ...input, page } })
    assertExitFailure(
      run.exit,
      Cause.fail(
        RepoError.make({
          path: "secrets capture-page",
          message:
            "Supply the start of the tab's HTTPS address (origin and path, or a localhost fixture), one CSS selector, a vault and an item title."
        })
      )
    )
    expect(run.steps).toEqual([])
  })
)
