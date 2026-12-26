/**
 * The MCP servers the committed agent files start. A harness starts them in every checkout on every machine, so an
 * entry may only be what starts anywhere: a remote https address, a package at an exact version, or this repository's
 * own code through bun. An entry that needs more has a row in `serverNeeds`, which names what it needs and why, and a
 * server that needs the telemetry container is off by default in the two harnesses that start servers unasked.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Toml from "effect/encoding/Toml"
import * as Yaml from "effect/encoding/Yaml"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { decodeJsonc, readLines } from "../src/Text.schema.ts"
import {
  agentServerExclusions,
  agentServerPlaces,
  agentServerSources,
  claudeSettingsSource
} from "./support/rootSources.ts"
import { inTree, onMain } from "./support/tree.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** A server's entry in any harness's file. OpenCode writes the program and its arguments as one list. */
class ServerEntry extends S.Opaque<ServerEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.Union([S.String, S.Array(S.String)]).pipe(S.OptionFromOptionalKey),
    args: S.Array(S.String).pipe(S.OptionFromOptionalKey),
    env: S.Record(S.String, S.String).pipe(S.OptionFromOptionalKey),
    url: S.String.pipe(S.OptionFromOptionalKey),
    // Gemini and Antigravity name the address in their own way.
    httpUrl: S.String.pipe(S.OptionFromOptionalKey),
    serverUrl: S.String.pipe(S.OptionFromOptionalKey),
    enabled: S.Boolean.pipe(S.OptionFromOptionalKey)
  })
) {}

declare namespace ServerEntry {
  /** An entry as a harness's file writes it. */
  interface Encoded {
    readonly command?: string | ReadonlyArray<string>
    readonly args?: ReadonlyArray<string>
    readonly env?: R.ReadonlyRecord<string, string>
    readonly url?: string
    readonly httpUrl?: string
    readonly serverUrl?: string
    readonly enabled?: boolean
  }
}

const Entries = S.Record(S.String, ServerEntry)
class JsonServers extends S.Opaque<JsonServers, { readonly brand: unique symbol }>()(
  S.Struct({ mcpServers: Entries })
) {}
class TomlServers extends S.Opaque<TomlServers, { readonly brand: unique symbol }>()(
  S.Struct({ mcp_servers: Entries })
) {}
class OpenCodeServers extends S.Opaque<OpenCodeServers, { readonly brand: unique symbol }>()(
  S.Struct({ mcp: S.Struct({ servers: Entries }) })
) {}

/** The frontmatter of a Claude agent: each item is a server's name, or its entry under its name. */
class AgentServers extends S.Opaque<AgentServers, { readonly brand: unique symbol }>()(
  S.Struct({ mcpServers: S.Array(S.Union([S.String, Entries])) })
) {}

class ClaudeSettings extends S.Opaque<ClaudeSettings, { readonly brand: unique symbol }>()(
  S.Struct({ disabledMcpjsonServers: S.Array(S.String).pipe(S.OptionFromOptionalKey) })
) {}

class RootManifest extends S.Opaque<RootManifest, { readonly brand: unique symbol }>()(
  S.Struct({ catalog: S.Record(S.String, S.String), scripts: S.Record(S.String, S.String) })
) {}

/** What a server may need beyond a checkout: 1Password references, installed dependencies, the telemetry container. */
const Need = LiteralKit(["Vault", "InstalledWorktree", "LocalTelemetry"])
type Need = typeof Need.Type

type Needs = R.ReadonlyRecord<string, { readonly needs: ReadonlyArray<Need>; readonly reason: string }>

/** Every server that needs more than a checkout, in whichever files it is. */
const serverNeeds: Needs = {
  grafana: {
    needs: ["LocalTelemetry"],
    reason: "It reads the Grafana of the project's own telemetry container, from inside that container's network."
  },
  traits: {
    needs: ["Vault", "InstalledWorktree"],
    reason: "Its model needs a key, and its package's launcher installs the whole checkout before every start."
  },
  firecrawl: { needs: ["Vault"], reason: "Firecrawl's service needs an account's key." }
}

interface Server {
  readonly file: string
  readonly name: string
  readonly entry: ServerEntry
}

interface Checkout {
  readonly servers: ReadonlyArray<Server>
  readonly needs: Needs
  readonly claudeDisabled: ReadonlyArray<string>
  readonly catalog: R.ReadonlyRecord<string, string>
  readonly scripts: R.ReadonlyRecord<string, string>
}

const serversOf =
  (file: string) =>
  (entries: R.ReadonlyRecord<string, ServerEntry>): ReadonlyArray<Server> =>
    R.collect(entries, (name, entry) => ({ file, name, entry }))

/** A lookup path, not a program: where the folder is missing, the shell looks in the next one. */
const shimsPath = 'PATH="$HOME/.local/share/mise/shims:$PATH" '
const fromTheRoot = 'cd "$(git rev-parse --show-toplevel)" && '

const homeFolder = /(^|[\s"'=:])~\/|\$\{?HOME\b|(?<![\w.-])\/(?:home|root|Users)\/|%USERPROFILE%/i
const exactPackage = /^((?:@[\w.-]+\/)?[\w.-]+)@(\d+\.\d+\.\d+(?:-[\w.-]+)?)$/
const loopback = /^(localhost|.*\.localhost|127\..*|0\.0\.0\.0|\[::1?\]|\[::ffff:.*\])\.?$/

const wordsOf = ({ command, args }: ServerEntry): ReadonlyArray<string> => [
  ...O.match(command, { onNone: A.empty<string>, onSome: A.ensure }),
  ...pipe(args, O.toArray, A.flatten)
]

const addressOf = ({ url, httpUrl, serverUrl }: ServerEntry): O.Option<string> =>
  O.firstSomeOf([url, httpUrl, serverUrl])

/** The program and its arguments. A shell's line is read only where it does no more than go to the root first. */
const launchOf = (entry: ServerEntry): ReadonlyArray<string> => {
  const words = wordsOf(entry)
  if (words[0] !== "sh" || words[1] !== "-c" || words.length !== 3) return words
  const line = pipe(words[2] ?? "", Str.replace(fromTheRoot, ""), Str.replace(/^exec /, ""))
  return /[^\w@./ :=-]/.test(line) ? words : Str.split(" ")(line)
}

/** The packages bunx or npx is asked for: each `--package`, or else the first word. */
const packagesOf = (args: ReadonlyArray<string>): ReadonlyArray<string> => {
  const [first = "", second = "", ...rest] = args
  if (first === "-y" || first === "--yes") return packagesOf(A.drop(args, 1))
  if (first !== "--package" && first !== "-p") return [first]
  return [second, ...(O.exists(A.head(rest), Str.startsWith("-")) ? packagesOf(rest) : [])]
}

const isRemote = (address: string): boolean =>
  O.exists(S.decodeOption(S.URLFromString)(address), (url) => url.protocol === "https:" && !loopback.test(url.hostname))

/** Why a wanted package is not at one exact version, the catalog's where it has one, if it is not. */
const packageFault =
  (catalog: Checkout["catalog"]) =>
  (wanted: string): O.Option<string> =>
    pipe(
      Str.match(exactPackage)(wanted),
      O.match({
        onNone: () => O.some(`runs "${wanted}" without an exact version`),
        onSome: ([, name = "", version = ""]) =>
          pipe(
            R.get(catalog, name),
            O.filter((pinned) => pinned !== version),
            O.map((pinned) => `runs ${name} ${version}, and the root catalog pins ${pinned}`)
          )
      })
    )

const workspaceFile = /^(apps|packages)\/(?!.*\.\.).*\.ts$/

/**
 * Whether bun is given this repository's own code: a file of a workspace, or a script the root names, since `bun run`
 * falls back to an installed package's program for any other name.
 */
const isOwnCode =
  (scripts: Checkout["scripts"]) =>
  ([first = "", second = ""]: ReadonlyArray<string>): boolean =>
    first === "run" ? R.has(scripts, second) || workspaceFile.test(second) : workspaceFile.test(first)

/** Why an entry is none of the three kinds that start anywhere, if it is none. */
const startFault =
  ({ catalog, scripts }: Checkout) =>
  (entry: ServerEntry): O.Option<string> => {
    const [program, ...args] = launchOf(entry)
    if (program === undefined)
      return O.exists(addressOf(entry), isRemote) ? O.none() : O.some("has no remote https address")
    if (program === "bunx" || program === "npx") return A.findFirst(packagesOf(args), packageFault(catalog))
    if (program !== "bun") return O.some(`starts "${program}", which a checkout does not bring`)
    return isOwnCode(scripts)(args)
      ? O.none()
      : O.some("starts bun on something that is not this repository's own code")
  }

const evidence: Record<Need, RegExp> = {
  Vault: /op:\/\/|\bop run\b/,
  InstalledWorktree: /node_modules\//,
  // The folder Docker Compose labels the container with, by which an entry finds it.
  LocalTelemetry: /apps\/inventory\/telemetry\b/
}

/** All an entry says, where what it needs is looked for: its words, its address and its environment's values. */
const textOf = (entry: ServerEntry): string =>
  pipe(
    [...wordsOf(entry), ...O.toArray(addressOf(entry)), ...pipe(entry.env, O.map(R.values), O.toArray, A.flatten)],
    A.join("\n"),
    Str.replace(shimsPath, "")
  )

const serverFaults =
  (checkout: Checkout) =>
  ({ file, name, entry }: Server): ReadonlyArray<string> => {
    const text = textOf(entry)
    const needed = A.filter(Need.literals, (need) => evidence[need].test(text))
    const listed = pipe(
      R.get(checkout.needs, name),
      O.map((row) => row.needs),
      O.getOrElse(A.empty<Need>)
    )
    const missing = A.difference(needed, listed)
    const offByDefault =
      file === ".mcp.json"
        ? A.contains(checkout.claudeDisabled, name)
        : !Str.startsWith(".codex/")(file) || O.contains(entry.enabled, false)
    const faults = [
      ...(homeFolder.test(text) ? ["names a home folder"] : []),
      ...A.map(missing, (need) => `needs ${need}, which its row does not say`),
      ...(A.isReadonlyArrayEmpty(needed) ? O.toArray(startFault(checkout)(entry)) : []),
      ...(A.contains(needed, "LocalTelemetry") && !offByDefault ? ["needs LocalTelemetry and is on by default"] : [])
    ]
    return A.map(faults, (fault) => `${file} ${name}: ${fault}`)
  }

/** Every entry that breaks the rule, and every row that says more than the servers it names. */
const faultsOf = (checkout: Checkout): ReadonlyArray<string> => [
  ...A.flatMap(checkout.servers, serverFaults(checkout)),
  ...A.flatMap(R.toEntries(checkout.needs), ([name, row]) => {
    const started = A.filter(checkout.servers, (server) => server.name === name)
    if (A.isReadonlyArrayEmpty(started)) return [`${name}: has a row, and no file starts it`]
    const unused = A.filter(row.needs, (need) => !A.some(started, ({ entry }) => evidence[need].test(textOf(entry))))
    return A.map(unused, (need) => `${name}: its row says ${need}, and no entry needs it`)
  })
]

const refusedAs = (file: string) => (cause: { readonly message: string }) =>
  RepoError.make({ path: file, message: `${file} is not what was expected: ${cause.message}` })

const readServers = Effect.fnUntraced(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<Server>, RepoError, Repo> {
  const repo = yield* Repo
  const text = yield* repo.text(repo.join(repo.root, file))
  if (Str.endsWith(".toml")(file)) {
    const { mcp_servers } = yield* Effect.fromResult(Toml.parse(text)).pipe(
      Effect.flatMap(S.decodeUnknownEffect(TomlServers)),
      Effect.mapError(refusedAs(file))
    )
    return serversOf(file)(mcp_servers)
  }
  if (Str.endsWith(".md")(file)) {
    const { mcpServers } = yield* Effect.fromResult(Yaml.parse(Str.split(/^---$/m)(text)[1] ?? "")).pipe(
      Effect.flatMap(S.decodeUnknownEffect(AgentServers)),
      Effect.mapError(refusedAs(file))
    )
    return A.flatMap(mcpServers, (item) => (typeof item === "string" ? [] : serversOf(file)(item)))
  }
  if (file === "opencode.jsonc") {
    const { mcp } = yield* decodeJsonc(OpenCodeServers)(file, text)
    return serversOf(file)(mcp.servers)
  }
  const { mcpServers } = yield* decodeJsonc(JsonServers)(file, text)
  return serversOf(file)(mcpServers)
})

/** The committed files that name an agent's servers, found by their text. */
const serverFiles = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  // Left out: a server file that is neither at the root nor at most two folders deep in a folder whose name starts
  // with a dot, such as one inside a package. The task's inputs are these same places, so a new file runs this.
  const found = yield* repo.run("git", [
    "grep",
    "-lE",
    '^mcpServers:|"(mcpServers|mcp)" *:|^[[:space:]]*\\[?[[:space:]]*["\']?mcp_servers',
    "--",
    ...A.map(agentServerPlaces, (place) => `:(glob)${place}`),
    ...A.map(agentServerExclusions, (place) => `:(exclude,glob)${place}`)
  ])
  return yield* readLines(found.stdout)
})

layer(here)("the MCP servers of the committed agent files", (it) => {
  it.effect(
    "start on any machine, or say what they need",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const read = yield* Effect.forEach(agentServerSources, readServers, { concurrency: 1 })
      const manifest = yield* repo.json(RootManifest)(repo.join(repo.root, "package.json"))
      const settings = yield* repo.json(ClaudeSettings)(repo.join(repo.root, claudeSettingsSource))
      const faults = faultsOf({
        servers: A.flatten(read),
        needs: serverNeeds,
        claudeDisabled: pipe(settings.disabledMcpjsonServers, O.toArray, A.flatten),
        catalog: manifest.catalog,
        scripts: manifest.scripts
      })
      expect(faults).toEqual([])
    })
  )

  it.effect(
    "are all in files this test reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* serverFiles()
      expect(A.difference(files, agentServerSources)).toEqual([])
    })
  )
})

const remote = { url: "https://mcp.example.com/mcp" }
const telemetry = {
  command: "sh",
  args: ["-c", 'docker ps -q --filter label=com.docker.compose.project.working_dir="$root/apps/inventory/telemetry"']
}

const faultsIn = Effect.fnUntraced(function* ({
  file,
  encoded,
  rest = {}
}: {
  readonly file: string
  readonly encoded: ServerEntry.Encoded
  readonly rest?: Partial<Checkout>
}): Effect.fn.Return<ReadonlyArray<string>, S.SchemaError> {
  const entry = yield* S.decodeEffect(ServerEntry)(encoded)
  return faultsOf({
    servers: [{ file, name: "one", entry }],
    needs: {},
    claudeDisabled: [],
    catalog: { pinned: "2.0.0" },
    scripts: { beep: "bun run bin.main.ts" },
    ...rest
  })
})

const shell = (line: string) => ({ command: "sh", args: ["-c", line] })

describe("the search for files that name an agent's servers", () => {
  it.effect(
    "finds each way TOML writes a table, and no comment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = yield* inTree(
        {
          ".codex/agents/comment.toml": "# mcp_servers are named in the root's file\n",
          ".codex/agents/dotted.toml": 'mcp_servers.one.command = "/opt/tool/mcp"\n',
          ".codex/agents/header.toml": '[mcp_servers.one]\ncommand = "/opt/tool/mcp"\n',
          ".codex/agents/inline.toml": 'mcp_servers = { one = { command = "/opt/tool/mcp" } }\n'
        },
        Effect.gen(function* () {
          yield* onMain()
          return yield* serverFiles()
        })
      )
      expect(files).toEqual([".codex/agents/dotted.toml", ".codex/agents/header.toml", ".codex/agents/inline.toml"])
    })
  )
})

describe("the rule for an agent file's server", () => {
  it.effect.each<{ readonly entry: ServerEntry.Encoded }>([
    { entry: remote },
    { entry: { url: "https://mcp.example.com/home/mcp" } },
    { entry: { httpUrl: remote.url } },
    { entry: { serverUrl: remote.url } },
    { entry: { command: "bunx", args: ["@scope/tool@1.2.3", "--flag"] } },
    { entry: { command: "npx", args: ["-y", "tool@1.2.3-rc.1"] } },
    { entry: { command: ["bunx", "tool@1.2.3"] } },
    { entry: shell(`${fromTheRoot}exec bunx --package pinned@2.0.0 pinned-mcp`) },
    { entry: { command: "bun", args: ["run", "beep", "agents", "mcp"] } },
    { entry: { command: "bun", args: ["packages/a/src/bin.main.ts"] } },
    { entry: { command: "bun", args: ["run", "packages/a/src/bin.main.ts"] } }
  ])(
    "allows $entry",
    Effect.fnUntraced(function* ({ entry }): Effect.fn.Return<void, S.SchemaError> {
      const faults = yield* faultsIn({ file: ".mcp.json", encoded: entry })
      expect(faults).toEqual([])
    })
  )

  it.effect.each<{ readonly entry: ServerEntry.Encoded; readonly fault: string }>([
    { entry: {}, fault: "has no remote https address" },
    { entry: { url: "http://mcp.example.com" }, fault: "has no remote https address" },
    { entry: { url: "https://localhost:3000/mcp" }, fault: "has no remote https address" },
    { entry: { url: "https://127.0.0.1/mcp" }, fault: "has no remote https address" },
    { entry: { url: "https://[::1]/mcp" }, fault: "has no remote https address" },
    { entry: { url: "https://app.localhost/mcp" }, fault: "has no remote https address" },
    { entry: { command: "bunx", args: ["tool"] }, fault: 'runs "tool" without an exact version' },
    { entry: { command: "bunx", args: ["tool@latest"] }, fault: 'runs "tool@latest" without an exact version' },
    { entry: { command: "npx", args: ["tool@^1.2.3"] }, fault: 'runs "tool@^1.2.3" without an exact version' },
    {
      entry: { command: "bunx", args: ["--package", "pinned@1.0.0", "pinned-mcp"] },
      fault: "runs pinned 1.0.0, and the root catalog pins 2.0.0"
    },
    {
      entry: { command: "bun", args: ["run", "installed-tool"] },
      fault: "starts bun on something that is not this repository's own code"
    },
    { entry: { command: "/opt/tool/mcp" }, fault: 'starts "/opt/tool/mcp", which a checkout does not bring' },
    { entry: shell("bunx tool@1.2.3; other"), fault: 'starts "sh", which a checkout does not bring' },
    {
      entry: { command: "bun", args: ["packages/a/src/bin.main.ts", "~/notes"] },
      fault: "names a home folder"
    },
    {
      entry: { command: "bun", args: ["packages/a/src/bin.main.ts", "/home/<account>/tool"] },
      fault: "names a home folder"
    },
    {
      entry: { command: "bunx", args: ["tool@1.2.3", "--dir=/home/<account>/files"] },
      fault: "names a home folder"
    },
    {
      entry: { command: "bunx", args: ["tool@1.2.3"], env: { KEY: "op://vault/item/field" } },
      fault: "needs Vault, which its row does not say"
    },
    { entry: shell("node_modules/.bin/tool"), fault: "needs InstalledWorktree, which its row does not say" }
  ])(
    "refuses $entry",
    Effect.fnUntraced(function* ({ entry, fault }): Effect.fn.Return<void, S.SchemaError> {
      const faults = yield* faultsIn({ file: ".mcp.json", encoded: entry })
      expect(faults).toEqual([`.mcp.json one: ${fault}`])
    })
  )

  it.effect(
    "refuses a row for a server no file starts, and a need no entry has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entry = { command: "bunx", args: ["tool@1.2.3"] }
      const row = { needs: [Need.Enum.Vault], reason: "A key." }
      const gone = yield* faultsIn({ file: ".mcp.json", encoded: entry, rest: { needs: { gone: row } } })
      expect(gone).toEqual(["gone: has a row, and no file starts it"])
      const unused = yield* faultsIn({ file: ".mcp.json", encoded: entry, rest: { needs: { one: row } } })
      expect(unused).toEqual(["one: its row says Vault, and no entry needs it"])
    })
  )

  it.effect(
    "reads what a remote server needs in its address, for the entry and for its row alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = { url: `${remote.url}?key=op://vault/item/field` }
      const needs = { one: { needs: [Need.Enum.Vault], reason: "Its address holds a key." } }
      const withRow = yield* faultsIn({ file: ".mcp.json", encoded, rest: { needs } })
      expect(withRow).toEqual([])
      const withoutRow = yield* faultsIn({ file: ".mcp.json", encoded })
      expect(withoutRow).toEqual([".mcp.json one: needs Vault, which its row does not say"])
    })
  )

  it.effect(
    "holds a server that needs the telemetry container off by default for Claude and Codex",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const needs = { one: { needs: [Need.Enum.LocalTelemetry], reason: "It reads the container." } }
      const on = "needs LocalTelemetry and is on by default"
      const claudeOn = yield* faultsIn({ file: ".mcp.json", encoded: telemetry, rest: { needs } })
      expect(claudeOn).toEqual([`.mcp.json one: ${on}`])
      const claudeOff = yield* faultsIn({
        file: ".mcp.json",
        encoded: telemetry,
        rest: { needs, claudeDisabled: ["one"] }
      })
      expect(claudeOff).toEqual([])
      const codexOn = yield* faultsIn({ file: ".codex/config.toml", encoded: telemetry, rest: { needs } })
      expect(codexOn).toEqual([`.codex/config.toml one: ${on}`])
      const codexOff = yield* faultsIn({
        file: ".codex/config.toml",
        encoded: { ...telemetry, enabled: false },
        rest: { needs }
      })
      expect(codexOff).toEqual([])
    })
  )
})
