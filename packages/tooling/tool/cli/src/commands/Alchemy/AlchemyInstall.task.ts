/**
 * `vendor alchemy check --install`, and step 8 of a move: what a fresh clone gets, with nothing cached and the
 * library's registry out of reach. Every file git would commit is copied to a temporary folder (a link as a link),
 * and `bun install --frozen-lockfile` runs there, its own output on the terminal, with an empty cache and every
 * request through the refusing proxy (`RefusingProxy.service.ts`). Then the hosts it asked for are counted, and the
 * install fails when it ended badly, asked for the registry, went through the proxy for nothing, changed `bun.lock`,
 * or left a pinned package missing, at another version, or without this commit's notice where its addresses were
 * rewritten. Every sentence is the one the Python script it replaced printed.
 *
 * **Details**
 *
 * What it reads is each pinned package's version where it is installed at the top of `node_modules`, and this commit's
 * notice in the ones whose addresses were rewritten. That each comes from its file here is the lockfile's, which names
 * each by its file and hash and was installed frozen and left unchanged.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import type { Pin } from "./Alchemy.schema.ts"
import { InstalledManifest, ProxyAsked, proxyVerdictWords } from "./Alchemy.schema.ts"
import { lockEntry, registryHost } from "./AlchemyPin.rules.ts"
import { RefusingProxy } from "./RefusingProxy.service.ts"

/**
 * A tool run with the terminal as its standard streams, as `subprocess.run` without capture ran it: its exit code.
 *
 * **Details**
 *
 * An install uses `bun install` in the chosen checkout. Its output goes to the terminal and its exit code goes to the caller.
 *
 * @category programs
 */
export const inTerminal = Effect.fn("AlchemyInstall.inTerminal")(function* ({
  command,
  args,
  cwd,
  env = {}
}: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly cwd: string
  readonly env?: Readonly<Record<string, string>>
}): Effect.fn.Return<number, RepoError, ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  return yield* Effect.scoped(
    Effect.flatMap(
      spawner.spawn(
        ChildProcess.make(command, args, {
          cwd,
          env,
          extendEnv: true,
          stdin: "inherit",
          stdout: "inherit",
          stderr: "inherit"
        })
      ),
      (handle) => handle.exitCode
    )
  ).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: command, message: `${command} could not be run: ${Formatter.format(cause)}` })
    )
  )
})

/** A file system failure as the sentence that stops the install. */
const unusable = (path: string) => (cause: unknown) =>
  RepoError.make({ path, message: `${path} could not be copied: ${Formatter.format(cause)}` })

/** Every file git would commit, copied under `tree`, a link as a link; one git lists that is not there is left out. */
const copied = Effect.fn("AlchemyInstall.copied")(function* (
  tree: string
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const listed = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"])
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({ path: "git", message: `git ls-files failed: ${said}` })
  }
  const entries = yield* readEntries(listed.stdout)
  yield* Effect.forEach(
    entries,
    Effect.fnUntraced(function* (path): Effect.fn.Return<void, RepoError> {
      const source = repo.join(repo.root, path)
      const target = repo.join(tree, path)
      const info = yield* fs.lstat(source).pipe(Effect.option)
      if (O.isNone(info) || (info.value.type !== "File" && info.value.type !== "SymbolicLink")) return
      yield* fs.makeDirectory(repo.dirname(target), { recursive: true }).pipe(Effect.mapError(unusable(path)))
      if (info.value.type === "SymbolicLink") {
        const link = yield* fs.readLink(source).pipe(Effect.mapError(unusable(path)))
        return yield* fs.symlink(link, target).pipe(Effect.mapError(unusable(path)))
      }
      return yield* fs.copyFile(source, target).pipe(Effect.mapError(unusable(path)))
    }),
    { concurrency: 16, discard: true }
  )
})

/** A value an installed manifest holds, as the script's f-string printed it. */
/** Two requests the proxy was sent alike: the same verdict, for the same host. */
const sameAsked = S.toEquivalence(ProxyAsked)

/** The requests in the order the run lists them: by verdict, then by host. */
const byVerdictThenHost: Order.Order<ProxyAsked> = Order.combine(
  Order.mapInput(Order.String, (one: ProxyAsked) => one.verdict),
  Order.mapInput(Order.String, (one: ProxyAsked) => one.host)
)

const said = (value: unknown): string => (P.isString(value) ? value : P.isUndefined(value) ? "None" : `${value}`)

/**
 * The install of a copy of this tree with an empty cache, refused the registry.
 *
 * **Details**
 *
 * A successful run reports the packages installed from the empty cache while access to the registry was blocked.
 *
 * @category programs
 */
export const installWithoutRegistry = Effect.fn("AlchemyInstall.installWithoutRegistry")(function* (
  pin: Pin
): Effect.fn.Return<
  void,
  RepoError,
  Repo | FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner | RefusingProxy | Scope.Scope
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const work = yield* fs
    .makeTempDirectoryScoped({ prefix: "alchemy-install-" })
    .pipe(Effect.mapError(unusable("a temporary folder")))
  const proxy = yield* RefusingProxy.use((service) => service.open)
  const tree = repo.join(work, "tree")
  yield* copied(tree)
  const address = `http://127.0.0.1:${proxy.port}`
  const code = yield* inTerminal({
    command: "bun",
    args: ["install", "--frozen-lockfile"],
    cwd: tree,
    env: {
      HTTPS_PROXY: address,
      HTTP_PROXY: address,
      https_proxy: address,
      http_proxy: address,
      NO_PROXY: "",
      no_proxy: "",
      ALL_PROXY: "",
      all_proxy: "",
      BUN_INSTALL_CACHE_DIR: repo.join(work, "cache")
    }
  })
  const asked = yield* proxy.asked
  const counted = A.sort(A.dedupeWith(asked, sameAsked), byVerdictThenHost)
  yield* Effect.forEach(
    counted,
    (one) => {
      const count = A.length(A.filter(asked, (other) => sameAsked(one, other)))
      return Console.error(`  ${proxyVerdictWords(one.verdict)}: ${one.host} (${count})`)
    },
    { concurrency: 1, discard: true }
  )
  const lock = yield* repo.text(repo.join(repo.root, "bun.lock"))
  const copiedLock = yield* repo.text(repo.join(tree, "bun.lock"))
  const checked = yield* Effect.forEach(
    A.filter(pin.packages, (source) => lockEntry(source).test(lock)),
    Effect.fnUntraced(function* (source): Effect.fn.Return<O.Option<string>, RepoError> {
      const file = repo.join(tree, "node_modules", source.package, "package.json")
      if (!(yield* repo.exists(file))) return O.some(`${source.package}: in bun.lock and not installed`)
      const manifest = yield* repo.json(InstalledManifest)(file)
      const notice = said(manifest["//"] ?? "")
      if (manifest.version !== source.version)
        return O.some(`${source.package}: installed ${said(manifest.version)}, not ${source.version}`)
      if (source.addressesRewritten > 0 && !Str.includes(`commit ${pin.commit}`)(notice))
        return O.some(`${source.package}: what is installed is not the file kept here`)
      return O.none()
    }),
    { concurrency: 1 }
  )
  const wrong = [
    ...(code === 0 ? [] : [`bun install --frozen-lockfile ended with ${code}`]),
    ...(A.some(asked, (one) => one.verdict === "Refused") ? [`the install asked for ${registryHost}`] : []),
    ...(A.some(asked, (one) => one.verdict === "Reached")
      ? []
      : ["the install went through the proxy for nothing, so the proxy proved nothing"]),
    ...(copiedLock === lock ? [] : ["the install changed bun.lock"]),
    ...A.getSomes(checked)
  ]
  yield* Effect.forEach(wrong, (line) => Console.error(`  wrong: ${line}`), { concurrency: 1, discard: true })
  if (A.isReadonlyArrayNonEmpty(wrong))
    return yield* RepoError.make({ path: "bun install", message: "The install without the registry failed." })
  const installed = A.length(checked) - A.length(A.getSomes(checked))
  yield* Console.error(
    `  installed from an empty cache without ${registryHost}: ${installed} of the pinned packages are there at their pinned versions, the rewritten ones with this commit's notice; bun.lock, installed frozen, names each by its file and hash.`
  )
}, Effect.scoped)
