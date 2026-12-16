/**
 * Canaries for secret capture receipts, transport and failure output.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { expect, it } from "@effect/vitest"
import { assertDefined, assertExitFailure, assertExitSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as CryptoError from "effect/crypto/CryptoError"
import * as Digest from "effect/crypto/Digest"
import * as KeyFormat from "effect/crypto/KeyFormat"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../src/Cli.errors.ts"
import { sayEnding } from "../src/Ending.rules.ts"
import type { GitHubPermissions } from "../src/commands/Secrets/SecretCapture.schema.ts"
import { GitHubMint } from "../src/commands/Secrets/SecretCapture.schema.ts"
import type { GitHubSecretProviderShape, SecretVault } from "../src/commands/Secrets/SecretCapture.service.ts"
import {
  GitHubSecretProvider,
  gitHubSecretProvider,
  pipedOp,
  secretVaultLive
} from "../src/commands/Secrets/SecretCapture.service.ts"
import { generatePassword, importLocalSecret, mintGitHub } from "../src/commands/Secrets/Secrets.command.ts"

const canary = "ghs_synthetic-blind-capture-canary"
const token = Redacted.make(canary)
const generatedCanary = "Ab9!synthetic-vault-canary-12345"
const enrollment = "otpauth://totp/Fixture:demo?secret=JBSWY3DPEHPK3PXP&issuer=Fixture"
const pasteSource = "https://example.com/"
const vaultId = Str.repeat(26)("v")
const itemId = Str.repeat(26)("i")
const reference = `op://${vaultId}/${itemId}/password`
const input = {
  appId: "123",
  installationId: "456",
  repository: "inventory-import",
  keyRef: "op://test/app/key",
  vault: "test",
  title: "Synthetic blind capture"
}

const decodeTemplate = S.decodeUnknownEffect(
  S.fromJsonString(
    S.Struct({ fields: S.Tuple([S.Struct({ id: S.String, type: S.String, value: S.RedactedFromValue(S.String) })]) })
  )
)

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()
const answer = ({
  stdout,
  code,
  diagnostic = canary,
  exitOnRead = true
}: {
  readonly stdout: string
  readonly code: number
  readonly diagnostic?: string
  readonly exitOnRead?: boolean
}) => {
  const bytes = Stream.make(stdout).pipe(Stream.encodeText)
  const stderr = Stream.make(diagnostic).pipe(Stream.encodeText)
  const status = ChildProcessSpawner.ExitCode(code)
  return ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: exitOnRead ? Effect.succeed(status) : Effect.never,
    exitStatus: exitOnRead ? Effect.succeed(Exited({ code: status })) : Effect.never,
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    stdin: Sink.drain,
    stdout: bytes,
    stderr,
    all: stderr,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.succeed(Effect.void)
  })
}

type LocalReply = { readonly command: "zbarimg" | "kdialog"; readonly stdout: string; readonly code: number }

const fixtureAgentService = ({
  command,
  leased
}: {
  readonly command: ChildProcess.StandardCommand
  readonly leased: boolean
}) => {
  const [, action] = command.args
  if (action !== "show") return answer({ stdout: "", code: 0 })
  if (A.contains(command.args, "--property=LoadState")) return answer({ stdout: "loaded\n", code: 0 })
  const lease =
    "path=/usr/bin/flock ; argv[]=/usr/bin/flock --nonblock --no-fork /fixture-home/.local/share/inventory-import-agent-chrome "
  return answer({ stdout: leased ? lease : "path=/opt/google/chrome/google-chrome", code: 0 })
}

/** Replies to the agent service and named-pipe setup commands. */
const agentCommandReply = ({
  command,
  leased
}: {
  readonly command: ChildProcess.StandardCommand
  readonly leased: boolean
}): ReturnType<typeof fixtureAgentService> | undefined => {
  if (command.command === "/usr/bin/systemctl") return fixtureAgentService({ command, leased })
  if (command.command === "/usr/bin/mkfifo") return answer({ stdout: "", code: 0 })
  return undefined
}

const fixtureClipboard = ({
  command,
  planted,
  local
}: {
  readonly command: ChildProcess.StandardCommand
  readonly planted: string
  readonly local: LocalReply
}) => {
  if (command.command === "Xvfb") {
    expect(command.args).toEqual([
      "-displayfd",
      "1",
      "-nolisten",
      "tcp",
      "-auth",
      expect.stringContaining("Xauthority")
    ])
    return answer({ stdout: "194\n", code: 0, exitOnRead: false })
  }
  if (command.command === "zbarimg") {
    expect(command.args).toContain("--nodbus")
  } else {
    expect(command.options.extendEnv).toBe(false)
    expect(command.options.env).toMatchObject({ DISPLAY: ":194", DBUS_SESSION_BUS_ADDRESS: "disabled:" })
    if (command.command === "google-chrome-stable") {
      expect(command.args).toContain(pasteSource)
      return answer({ stdout: "", code: 0, exitOnRead: false })
    }
  }
  expect(command.command).toBe(local.command)
  expect(command.options.stdin).toBe("ignore")
  expect(command.options.stdout).toBe("pipe")
  return answer({ stdout: local.stdout, diagnostic: planted, code: local.code })
}

const fakeVaultCommand = Effect.fnUntraced(function* ({
  command,
  output,
  planted,
  createCode,
  readBack,
  verifyCode,
  local
}: {
  readonly command: ChildProcess.StandardCommand
  readonly output: string
  readonly planted: string
  readonly createCode: number
  readonly readBack: string
  readonly verifyCode: number
  readonly local?: LocalReply | undefined
}): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
  if (!A.contains(command.args, "create")) {
    expect(command.options.stdin).toBe("ignore")
    if (A.contains(command.args, "--no-newline")) {
      expect(command.options.stdout).toBe("pipe")
      return answer({ stdout: readBack, diagnostic: planted, code: verifyCode })
    }
    expect(command.options.stdout).toBe("ignore")
    return answer({ stdout: "", code: verifyCode })
  }

  expect(command.options.stdout).toBe("pipe")
  if (A.contains(command.args, "--generate-password=letters,digits,symbols,32")) {
    expect(command.options.stdin).toBe("ignore")
    return answer({ stdout: output, diagnostic: planted, code: createCode })
  }
  expect(command.command).toBe("sh")
  expect(A.take(command.args, 3)).toEqual([...pipedOp])
  const stdin = command.options.stdin
  if (!Stream.isStream(stdin))
    return yield* Effect.die(RepoError.make({ path: "secret capture test", message: "Expected a stdin stream" }))
  const template = yield* stdin.pipe(
    Stream.decodeText(),
    Stream.mkString,
    Effect.flatMap(decodeTemplate),
    Effect.catch(() =>
      Effect.die(RepoError.make({ path: "secret capture test", message: "The op template could not be decoded" }))
    )
  )
  const field = template.fields[0]
  expect(Redacted.value(field.value) === planted).toBe(true)
  const expectedField =
    local?.command === "zbarimg" ? { id: "otp", type: "OTP" } : { id: "password", type: "CONCEALED" }
  expect({ id: field.id, type: field.type }).toEqual(expectedField)
  return answer({ stdout: output, code: createCode })
})

const exercise = Effect.fnUntraced(function* ({
  mint: mintResult,
  output,
  verifyCode,
  createCode = 0,
  planted = canary,
  readBack = Str.startsWith("otpauth://")(planted) ? "123456" : planted,
  program = mintGitHub(input),
  local,
  agentService
}: {
  readonly mint: Effect.Effect<Redacted.Redacted<string>, RepoError>
  readonly output: string
  readonly verifyCode: number
  readonly createCode?: number
  readonly readBack?: string
  readonly program?: Effect.Effect<
    void,
    RepoError,
    | GitHubSecretProvider
    | SecretVault
    | Digest.Digest
    | ChildProcessSpawner.ChildProcessSpawner
    | Path.Path
    | FileSystem.FileSystem
  >
  readonly planted?: string
  readonly local?: LocalReply
  readonly agentService?: { readonly leased: boolean }
}): Effect.fn.Return<{
  readonly exit: Exit.Exit<void, RepoError>
  readonly stdout: ReadonlyArray<string>
  readonly stderr: ReadonlyArray<string>
  readonly logs: ReadonlyArray<string>
  readonly calls: ReadonlyArray<ReadonlyArray<string>>
  readonly revoked: number
}> {
  const calls = yield* Ref.make(A.empty<ReadonlyArray<string>>())
  const revoked = yield* Ref.make(0)
  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (
      command: ChildProcess.Command
    ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
      if (!ChildProcess.isStandardCommand(command))
        return yield* Effect.die(RepoError.make({ path: "secret capture test", message: "Expected one op process" }))
      const args = A.filter(command.args, P.isString)
      expect(args.length).toBe(command.args.length)
      yield* Ref.update(calls, A.append(args))
      expect(A.some(args, Str.includes(planted))).toBe(false)
      expect(command.options.stderr).toBe("ignore")
      if (command.command === "op" || command.command === "sh") {
        return yield* fakeVaultCommand({ command, output, planted, createCode, readBack, verifyCode, local })
      }
      if (agentService !== undefined) {
        const agentReply = agentCommandReply({ command, leased: agentService.leased })
        if (agentReply !== undefined) return agentReply
      }
      assertDefined(local)
      return fixtureClipboard({ command, planted, local })
    })
  )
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
  const mint: GitHubSecretProviderShape["mint"] = () => mintResult
  const revoke: GitHubSecretProviderShape["revoke"] = (value) =>
    Ref.update(revoked, (count) => count + (Redacted.value(value) === canary ? 1 : 0))
  const providerFake = Layer.succeed(GitHubSecretProvider, GitHubSecretProvider.of({ mint, revoke }))
  const exit = yield* program.pipe(
    Effect.tapCause(sayEnding),
    Effect.provideService(Console.Console, captureConsole),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.provide([
      NodeFileSystem.layer,
      NodePath.layer,
      Digest.layerWebCrypto,
      Logger.layer([
        Logger.make(({ message }) => {
          logs.push(String(message))
        })
      ]),
      secretVaultLive.pipe(Layer.provide(Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner))),
      providerFake
    ]),
    Effect.exit
  )
  expect(A.some(stdout, Str.includes(planted))).toBe(false)
  expect(A.some(stderr, Str.includes(planted))).toBe(false)
  expect(A.some(logs, Str.includes(planted))).toBe(false)
  if (Exit.isFailure(exit)) {
    expect(Str.includes(planted)(Cause.pretty(exit.cause))).toBe(false)
    expect(Str.includes(planted)(String(exit.cause))).toBe(false)
  }
  return { exit, stdout, stderr, logs, calls: yield* Ref.get(calls), revoked: yield* Ref.get(revoked) }
})

const created = `{"id":"${itemId}","vault":{"id":"${vaultId}"},"fields":[{"value":"${canary}"}]}`

it.effect.each([
  "file:///tmp/fixture.html",
  canary,
  `https://${canary}@example.com/`,
  `https://:${canary}@example.com/`
])(
  "refuses an unsupported browser source before starting any process",
  Effect.fnUntraced(function* (source: string): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.succeed(token),
      output: created,
      verifyCode: 0,
      program: importLocalSecret({ ...input, source })
    })
    const message =
      "Supply an HTTPS source page or a localhost HTTP fixture. Open it in the private browser before copying."
    assertExitFailure(run.exit, Cause.fail(RepoError.make({ path: "secrets paste", message })))
    expect(run.stdout).toEqual([])
    expect(run.stderr).toEqual([message])
    expect(run.calls).toEqual([])
  })
)

it.effect.each([
  {
    leased: false,
    message: "Install and reload the two agent Chrome services from the agent sign-in skill before reusing the profile."
  },
  {
    leased: true,
    message: "Could not confirm that the capture browser and private display closed. The vault write was skipped."
  }
])(
  "refuses profile reuse without an exclusive launcher or a clean exit",
  Effect.fnUntraced(function* ({
    leased,
    message
  }: {
    readonly leased: boolean
    readonly message: string
  }): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.succeed(token),
      local: { command: "kdialog", stdout: `${canary}\n`, code: 0 },
      output: created,
      verifyCode: 0,
      agentService: { leased },
      program: importLocalSecret({ ...input, source: pasteSource, reuseAgentProfile: true }).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({ HOME: "/fixture-home", XDG_RUNTIME_DIR: "/tmp" })
        )
      )
    })
    assertExitFailure(run.exit, Cause.fail(RepoError.make({ path: "secrets paste", message })))
    expect(run.stdout).toEqual([])
    expect(A.some(run.calls, A.contains("create"))).toBe(false)
    if (leased)
      expect(A.last(run.calls)).toEqual(
        expect.objectContaining({
          value: ["--user", "stop", expect.stringContaining("inventory-import-agent-capture@")]
        })
      )
    else expect(run.calls).toHaveLength(1)
  })
)

it.effect.each([
  {
    command: "zbarimg" as const,
    value: enrollment,
    field: "otp",
    prefix: "otpa",
    category: "login",
    image: "fixture.png"
  },
  { command: "kdialog" as const, value: canary, field: "password", prefix: "ghs_", category: "password" }
])(
  "stores one explicit local input by stdin, verifies the field and prints only its receipt",
  Effect.fnUntraced(function* ({
    command,
    value,
    field,
    prefix,
    category,
    image
  }: {
    readonly command: "zbarimg" | "kdialog"
    readonly value: string
    readonly field: string
    readonly prefix: string
    readonly category: string
    readonly image?: string | undefined
  }): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.succeed(token),
      local: { command, stdout: `${value}\n`, code: 0 },
      planted: value,
      output: `{"id":"${itemId}","vault":{"id":"${vaultId}"},"fields":[{"value":"${value}"}]}`,
      verifyCode: 0,
      program: importLocalSecret(image === undefined ? { ...input, source: pasteSource } : { ...input, image })
    })
    const expectedRef = `op://${vaultId}/${itemId}/${field}`
    assertExitSuccess(run.exit, undefined)
    expect(run.stdout).toEqual([
      `{"reference":"${expectedRef}","length":${value.length},"prefix":"${prefix}","hash":"${field === "otp" ? "11c8311f" : "d1363cf8"}"}`
    ])
    if (command === "zbarimg") expect(run.stderr).toEqual([])
    else expect(run.stderr).toEqual([expect.stringContaining("Private browser and paste dialog use DISPLAY=:194")])
    expect(run.logs).toEqual([])
    expect(run.calls).toHaveLength(command === "zbarimg" ? 3 : 5)
    expect(A.takeRight(run.calls, 2)).toEqual([
      [
        ...pipedOp,
        "item",
        "create",
        "-",
        "--category",
        category,
        "--title",
        input.title,
        "--vault",
        input.vault,
        "--format",
        "json"
      ],
      ["read", expectedRef, "--no-newline"]
    ])
  })
)

it.effect.each([
  { command: "zbarimg" as const, stdout: `${enrollment}\n${enrollment}\n`, code: 0 },
  { command: "zbarimg" as const, stdout: `${enrollment}&secret=JBSWY3DP\n`, code: 0 },
  { command: "zbarimg" as const, stdout: `otpauth://hotp/Fixture?secret=JBSWY3DP\n`, code: 0 },
  { command: "zbarimg" as const, stdout: enrollment, code: 1 },
  { command: "kdialog" as const, stdout: canary, code: 1 },
  { command: "kdialog" as const, stdout: "v8Za\n", code: 0 },
  { command: "kdialog" as const, stdout: `${canary}\nextra\n`, code: 0 }
])(
  "suppresses invalid or cancelled local input and leaves the vault alone",
  Effect.fnUntraced(function* (local: {
    readonly command: "zbarimg" | "kdialog"
    readonly stdout: string
    readonly code: number
  }): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.succeed(token),
      local,
      planted: Str.startsWith("otpauth://totp")(local.stdout) ? enrollment : canary,
      output: created,
      verifyCode: 0,
      program: importLocalSecret(
        local.command === "zbarimg" ? { ...input, image: "fixture.png" } : { ...input, source: pasteSource }
      )
    })
    const failure =
      local.command === "zbarimg"
        ? RepoError.make({
            path: "secrets import-qr",
            message: "Supply an image file with exactly one TOTP enrollment QR. Check that zbarimg is installed."
          })
        : RepoError.make({
            path: "secrets paste",
            message:
              "The private dialog did not return a single-line secret of at least five characters within 30 seconds. Check kdialog before retrying."
          })
    assertExitFailure(run.exit, Cause.fail(failure))
    expect(run.stdout).toEqual([])
    expect(run.stderr).toHaveLength(local.command === "zbarimg" ? 1 : 2)
    expect(run.logs).toEqual([])
    expect(run.calls).toHaveLength(local.command === "zbarimg" ? 1 : 3)
  })
)

it.effect(
  "prints only the receipt once op has consumed stdin and verified the reference",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const run = yield* exercise({ mint: Effect.succeed(token), output: created, verifyCode: 0 })
    assertExitSuccess(run.exit, undefined)
    expect(run.stdout).toEqual([
      `{"reference":"${reference}","length":${canary.length},"prefix":"ghs_","hash":"d1363cf8"}`
    ])
    expect(run.stderr).toEqual([])
    expect(run.logs).toEqual([])
    expect(run.revoked).toBe(0)
    expect(run.calls).toEqual([
      [
        ...pipedOp,
        "item",
        "create",
        "-",
        "--category",
        "password",
        "--title",
        input.title,
        "--vault",
        input.vault,
        "--format",
        "json"
      ],
      ["read", reference, "--no-newline"]
    ])
  })
)

it.effect.each([{ administration: "admin" }, { Administration: "read" }, {}])(
  "refuses a permission GitHub cannot grant before minting or invoking op",
  Effect.fnUntraced(function* (permissions: R.ReadonlyRecord<string, string>): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.die(RepoError.make({ path: "secret capture test", message: "Unexpected GitHub mint" })),
      output: created,
      verifyCode: 0,
      program: mintGitHub({ ...input, permissions })
    })
    const message =
      "Supply numeric App and installation IDs, one repository name, an op:// key reference, permissions as name=read or name=write, a vault, and an item title."
    assertExitFailure(run.exit, Cause.fail(RepoError.make({ path: "secrets mint-github", message })))
    expect(run.stdout).toEqual([])
    expect(run.calls).toEqual([])
  })
)

it.effect.each([
  Effect.fail(RepoError.make({ path: "github", message: canary })),
  Effect.die({ message: canary, cause: canary })
])(
  "drops the provider's failure and defect details without invoking op",
  Effect.fnUntraced(function* (mint: Effect.Effect<Redacted.Redacted<string>, RepoError>): Effect.fn.Return<void> {
    const run = yield* exercise({ mint, output: created, verifyCode: 0 })
    assertExitFailure(
      run.exit,
      Cause.fail(
        RepoError.make({
          path: "github",
          message:
            "GitHub token minting failed. Check the App and installation IDs, repository access, and the 1Password key reference."
        })
      )
    )
    expect(run.stderr).toEqual([
      "GitHub token minting failed. Check the App and installation IDs, repository access, and the 1Password key reference."
    ])
    expect(run.stdout).toEqual([])
    expect(run.calls).toEqual([])
  })
)

it.effect.each([
  { output: canary, code: 0, readBack: canary, calls: 1 },
  { output: created, code: 1, readBack: canary, calls: 2 },
  { output: created, code: 0, readBack: "", calls: 2 },
  { output: created, code: 0, readBack: `${canary}x`, calls: 2 }
])(
  "suppresses op diagnostics and revokes the token when storage cannot be verified",
  Effect.fnUntraced(function* ({
    output,
    code,
    readBack,
    calls
  }: {
    readonly output: string
    readonly code: number
    readonly readBack: string
    readonly calls: number
  }): Effect.fn.Return<void> {
    const run = yield* exercise({ mint: Effect.succeed(token), output, readBack, verifyCode: code })
    assertExitFailure(
      run.exit,
      Cause.fail(
        RepoError.make({
          path: "op",
          message:
            "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
        })
      )
    )
    expect(run.stdout).toEqual([])
    expect(run.stderr).toEqual([
      "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
    ])
    expect(run.calls).toHaveLength(calls)
    expect(run.revoked).toBe(1)
  })
)

const generatedItem = `{"id":"${itemId}","vault":{"id":"${vaultId}"},"fields":[{"value":"${generatedCanary}"}]}`

it.effect(
  "asks op to generate a password and hashes the verified field without printing the password",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.die(RepoError.make({ path: "secret capture test", message: "Unexpected GitHub mint" })),
      program: generatePassword({ vault: input.vault, title: input.title }),
      planted: generatedCanary,
      output: generatedItem,
      readBack: generatedCanary,
      verifyCode: 0
    })
    assertExitSuccess(run.exit, undefined)
    expect(run.stdout).toEqual([`{"reference":"${reference}","length":32,"prefix":"Ab9!","hash":"839b6efa"}`])
    expect(run.stderr).toEqual([])
    expect(run.logs).toEqual([])
    expect(run.calls).toEqual([
      [
        "item",
        "create",
        "--category",
        "password",
        "--generate-password=letters,digits,symbols,32",
        "--title",
        input.title,
        "--vault",
        input.vault,
        "--format",
        "json"
      ],
      ["read", reference, "--no-newline"]
    ])
  })
)

it.effect.each([
  { output: generatedCanary, createCode: 1, readBack: "", verifyCode: 0, calls: 1 },
  { output: generatedCanary, createCode: 0, readBack: "", verifyCode: 0, calls: 1 },
  { output: generatedItem, createCode: 0, readBack: generatedCanary, verifyCode: 1, calls: 2 },
  { output: generatedItem, createCode: 0, readBack: `${generatedCanary}\n`, verifyCode: 0, calls: 2 }
])(
  "suppresses password and diagnostics when native generation cannot be confirmed",
  Effect.fnUntraced(function* ({
    output,
    createCode,
    readBack,
    verifyCode,
    calls
  }: {
    readonly output: string
    readonly createCode: number
    readonly readBack: string
    readonly verifyCode: number
    readonly calls: number
  }): Effect.fn.Return<void> {
    const run = yield* exercise({
      mint: Effect.die(RepoError.make({ path: "secret capture test", message: "Unexpected GitHub mint" })),
      program: generatePassword({ vault: input.vault, title: input.title }),
      planted: generatedCanary,
      output,
      createCode,
      readBack,
      verifyCode
    })
    const message =
      "Could not produce a password receipt. Run op-doctor and inspect the requested vault before retrying."
    assertExitFailure(run.exit, Cause.fail(RepoError.make({ path: "secrets generate-password", message })))
    expect(run.stdout).toEqual([])
    expect(run.stderr).toEqual([message])
    expect(run.logs).toEqual([])
    expect(run.calls).toHaveLength(calls)
  })
)

it.effect.each([
  { permissions: { metadata: "read" as const }, body: '{"metadata":"read"}' },
  {
    permissions: { administration: "read" as const, metadata: "read" as const },
    body: '{"administration":"read","metadata":"read"}'
  }
])(
  "exchanges an in-memory RSA-signed JWT for a token narrowed to $body and revokes it on GitHub",
  Effect.fnUntraced(function* ({
    permissions,
    body
  }: {
    readonly permissions: GitHubPermissions
    readonly body: string
  }): Effect.fn.Return<void, RepoError | CryptoError.CryptoError, Scope.Scope> {
    const crypto = yield* Layer.build(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))
    const signature = Context.get(crypto, Signature.Signature)
    const pair = yield* signature.generateKeyPair(Signature.rsaPkcs1v15Sha256)
    const pem = yield* KeyFormat.encode(KeyFormat.pem(KeyFormat.pkcs8), pair.privateKey)
    const spawner = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command))
        return Effect.die(RepoError.make({ path: "secret capture test", message: "Expected an op key read" }))
      expect(command.command).toBe("op")
      expect(command.args).toEqual(["read", input.keyRef])
      return Effect.succeed(answer({ stdout: pem, code: 0 }))
    })
    const http = HttpClient.make((request, url) => {
      if (request.method === "DELETE") {
        expect(url.href).toBe("https://api.github.com/installation/token")
        expect(request.headers["authorization"] === `Bearer ${canary}`).toBe(true)
        return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 204 })))
      }
      expect(request.method).toBe("POST")
      expect(url.href).toBe("https://api.github.com/app/installations/456/access_tokens")
      expect(
        /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(request.headers["authorization"] ?? "")
      ).toBe(true)
      if (!(request.body instanceof HttpBody.Uint8Array))
        return Effect.die(RepoError.make({ path: "secret capture test", message: "Expected a JSON request body" }))
      expect(new TextDecoder().decode(request.body.body)).toBe(
        `{"repositories":["inventory-import"],"permissions":${body}}`
      )
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ token: canary }, { status: 201 })))
    })
    const provider = yield* Layer.build(
      gitHubSecretProvider.pipe(
        Layer.provide([
          Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner),
          Layer.succeed(HttpClient.HttpClient, http)
        ])
      )
    ).pipe(Effect.provideContext(crypto))
    const value = yield* GitHubSecretProvider.use(({ mint, revoke }) =>
      mint(GitHubMint.make({ ...input, permissions })).pipe(Effect.tap(revoke))
    ).pipe(Effect.provideContext(provider))
    expect(Redacted.value(value) === canary).toBe(true)
  })
)
