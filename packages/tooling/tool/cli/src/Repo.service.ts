/**
 * The repository as the rules see it: where its root is, where the command was started, its workspaces, and the few
 * ways a rule reads it (a file's text, a JSON file through a schema, the files under a folder, a tool's answer).
 *
 * **Details**
 *
 * Every rule reads the tree through this one service, so the root is found once and a test can point it at a folder
 * it wrote.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Random from "effect/Random"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { FileType } from "@beep/schema/FileType"

import { RepoError } from "./Cli.errors.ts"
import { Manifest } from "./Repo.schema.ts"
import { $I } from "./internal/identity.ts"
import { toolThreadArgs } from "./internal/toolThreads.ts"

/** One workspace: its folder (absolute) and its decoded `package.json`. */
class Workspace extends S.Opaque<Workspace, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.String,
    manifest: Manifest
  }).pipe($I.annotate("Workspace", { description: "One workspace folder and its decoded manifest" }))
) {}

/**
 * Schema fields for a tool's text streams and exit status.
 *
 * @category constants
 */
export const toolAnswerFields = {
  stdout: S.String.pipe(
    $I.annotate("Stdout", { description: "Standard output decoded as text" }),
    S.annotateKey({ description: "Standard output decoded as text" })
  ),
  stderr: S.String.pipe(
    $I.annotate("Stderr", { description: "Standard error decoded as text" }),
    S.annotateKey({ description: "Standard error decoded as text" })
  ),
  code: S.Int.pipe(
    $I.annotate("Code", { description: "The tool’s exit code" }),
    S.annotateKey({ description: "The tool’s exit code" })
  )
}

/** What a tool answered: its two streams as text and its exit code. */
class ToolAnswer extends S.Opaque<ToolAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "Standard output as the bytes the tool wrote" })),
    ...toolAnswerFields
  }).pipe($I.annotate("ToolAnswer", { description: "A tool’s output and exit code" }))
) {
  static readonly display = ({ code, stdout, stderr }: Pick<ToolAnswer, "code" | "stdout" | "stderr">) => ({
    code,
    output: Str.trim(`${stdout}\n${stderr}`)
  })
}

/**
 * Constructs a process answer from its captured streams and status.
 *
 * @category constructors
 */
export const toolAnswer = (input: (typeof ToolAnswer)["~type.make.in"]) => ToolAnswer.make(input)

/**
 * Projects both tool streams, in display order, with the original exit status.
 *
 * @category converting
 */
export const toolDisplay = ToolAnswer.display

/**
 * Cleanup of child processes started by `Repo.run` in this effect. The spawner normally waits for a graceful exit.
 * A time-limited lookup can set `forceKillAfter` so a process ignoring SIGTERM cannot hold up interruption.
 *
 * @category services
 */
export const ToolCleanup = Context.Reference<ChildProcess.KillOptions>($I.id("ToolCleanup"), {
  defaultValue: () => ({})
})

/** How a tool is run: from which folder (the root), with what on standard input and which variables beside its own. */
class RunOptions extends S.Opaque<RunOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    cwd: S.String.pipe(
      S.annotateKey({ description: "Working directory, defaulting to the repository root" }),
      S.OptionFromOptionalKey
    ),
    stdin: S.String.pipe(S.annotateKey({ description: "Text supplied on standard input" }), S.OptionFromOptionalKey),
    env: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Environment variables added to the inherited environment" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("RunOptions", { description: "Settings supplied when starting a tool" }))
) {
  static readonly decodeEffect = S.decodeEffect(RunOptions)
}

interface RunOptionsInput {
  readonly cwd?: string
  readonly stdin?: string
  readonly env?: R.ReadonlyRecord<string, string>
}

/**
 * A directory entry and its absolute path
 *
 * @category models
 */
export type { Entry }

/**
 * Options accepted by the repository service when starting a tool process.
 *
 * @category models
 */
export type { RunOptionsInput as RunOptions }

/**
 * A tool’s output and exit code
 *
 * @category models
 */
export type { ToolAnswer }

/**
 * One workspace folder and its decoded manifest
 *
 * @category models
 */
export type { Workspace }

/** One entry of a folder: its name and whether it is a folder itself. */
class Entry extends S.Opaque<Entry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    path: S.String,
    directory: S.Boolean
  }).pipe($I.annotate("Entry", { description: "A directory entry and its absolute path" }))
) {}

const decoder = new TextDecoder()

/**
 * What the repository service does: its root, its files and its tools.
 *
 * @category services
 */
export interface RepoShape {
  /** The repository's root, absolute. */
  readonly root: string
  /** The folder the command was started in, absolute. */
  readonly cwd: string
  /** Joins path segments. */
  readonly join: (...segments: ReadonlyArray<string>) => string
  /** `path` as seen from `from`. */
  readonly relative: {
    /**
     * Data-last. Showing a path from its parent.
     *
     * **Example** (Showing a path from its parent)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   return repo.relative(repo.root)(repo.join(repo.root, "reports"))
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => "reports"
     * ```
     */
    (from: string): (self: string) => string
    /**
     * Data-first. Finding a sibling directory.
     *
     * **Example** (Finding a sibling directory)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   return repo.relative(repo.join(repo.root, "reports"), repo.join(repo.root, "inputs"))
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => "../reports"
     * ```
     */
    (self: string, from: string): string
  }
  /** The folder a path is in. */
  readonly dirname: (path: string) => string
  /** An absolute path from segments, the first of which may be relative to the starting folder. */
  readonly resolve: (...segments: ReadonlyArray<string>) => string
  /**
   * Whether a file or folder exists. Only "not found" is `false`: any other failure to look (a folder that cannot be
   * searched, a path too long) is a `RepoError` the caller sees, never a file taken as absent.
   */
  readonly exists: (path: string) => Effect.Effect<boolean, RepoError>
  /** A file's text. */
  readonly text: (path: string) => Effect.Effect<string, RepoError>
  /** A file's bytes. */
  readonly bytes: (path: string) => Effect.Effect<Uint8Array, RepoError>
  /** Writes a file's text, making its folder first. */
  readonly write: {
    /**
     * Data-last. Creating the parent folder for a note.
     *
     * **Example** (Creating the parent folder for a note)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   const file = repo.join(repo.root, "notes", "first.txt")
     *   yield* repo.write("First note")(file)
     *   return yield* repo.text(file)
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => "First note"
     * ```
     */
    (text: string): (self: string) => Effect.Effect<void, RepoError>
    /**
     * Data-first. Replacing a file’s text.
     *
     * **Example** (Replacing a file’s text)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   const file = repo.join(repo.root, "note.txt")
     *   yield* repo.write(file, "Revised")
     *   return yield* repo.text(file)
     * })
     * const result = await Effect.runPromise(inTree({"note.txt": "Original"}, task))
     * result // => "Revised"
     * ```
     */
    (self: string, text: string): Effect.Effect<void, RepoError>
  }
  /**
   * Puts a whole file in place in one step, making its folder first: the text is written elsewhere in the repository
   * and moved over the path. A process that reads the path meanwhile gets the old text or the new, never a part, so
   * two processes may put the same files in place at once.
   */
  readonly replace: (input: { readonly path: string; readonly text: string }) => Effect.Effect<void, RepoError>
  /** Writes a file's bytes, making its folder first. */
  readonly writeBytes: {
    /**
     * Data-last. Saving a zero byte.
     *
     * **Example** (Saving a zero byte)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   const file = repo.join(repo.root, "out", "sample.bin")
     *   yield* repo.writeBytes(Uint8Array.of(0))(file)
     *   const bytes = yield* repo.bytes(file)
     *   return Array.from(bytes)
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => [0]
     * ```
     */
    (data: Uint8Array): (self: string) => Effect.Effect<void, RepoError>
    /**
     * Data-first. Preserving bytes outside ASCII.
     *
     * **Example** (Preserving bytes outside ASCII)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   const file = repo.join(repo.root, "sample.bin")
     *   yield* repo.writeBytes(file, Uint8Array.of(255, 128))
     *   const bytes = yield* repo.bytes(file)
     *   return Array.from(bytes)
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => [255, 128]
     * ```
     */
    (self: string, data: Uint8Array): Effect.Effect<void, RepoError>
  }
  /** Removes a file or a whole folder; one that is not there is not an error. */
  readonly remove: (path: string) => Effect.Effect<void, RepoError>
  /** A path with its `.` and `..` segments resolved, still relative if it was. */
  readonly normalize: (path: string) => string
  /** A JSON file decoded through a schema. */
  readonly json: <Sch extends S.Constraint>(
    schema: Sch
  ) => (path: string) => Effect.Effect<Sch["Type"], RepoError, Sch["DecodingServices"]>
  /**
   * A folder's entries, in the order the file system gives them. A folder that does not exist has none, and a file
   * another process removes meanwhile is none of them.
   */
  readonly entries: (dir: string) => Effect.Effect<ReadonlyArray<Entry>, RepoError>
  /** Every path under a folder, files and folders, each from that folder. A folder that does not exist has none. */
  readonly tree: (dir: string) => Effect.Effect<ReadonlyArray<string>, RepoError>
  /** Every file under a folder, depth first, in the order the file system gives them. */
  readonly files: (dir: string) => Effect.Effect<ReadonlyArray<string>, RepoError>
  /** Every workspace under `apps` and `packages`: a folder with a `package.json`, found at most five folders deep. */
  readonly workspaces: Effect.Effect<ReadonlyArray<Workspace>, RepoError>
  /** The SHA-256 of some bytes, in hexadecimal. */
  readonly sha256: (data: Uint8Array) => Effect.Effect<string>
  /** Runs a tool and waits for it. A tool that cannot be started is a `RepoError`; a non-zero exit is an answer. */
  readonly run: {
    /**
     * Data-last. Reading the child process output.
     *
     * **Example** (Reading the child process output)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   const answer = yield* repo.run(["-e", "process.stdout.write('ready')"], { cwd: repo.root })(process.execPath)
     *   return answer.stdout
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => "ready"
     * ```
     */
    (args: ReadonlyArray<string>, options?: RunOptionsInput): (self: string) => Effect.Effect<ToolAnswer, RepoError>
    /**
     * Data-first. Receiving a nonzero exit code.
     *
     * **Example** (Receiving a nonzero exit code)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Repo, type RepoShape } from "./Repo.service.ts"
     * import { inTree } from "../test/support/tree.ts"
     *
     * const task = Effect.gen(function* () {
     *   const repo: RepoShape = yield* Repo
     *   const answer = yield* repo.run(process.execPath, ["-e", "process.exit(3)"], { cwd: repo.root })
     *   return Number(answer.code)
     * })
     * const result = await Effect.runPromise(inTree({}, task))
     * result // => 3
     * ```
     */
    (self: string, args: ReadonlyArray<string>, options?: RunOptionsInput): Effect.Effect<ToolAnswer, RepoError>
  }
}

/**
 * The repository's files and tools.
 *
 * @category services
 */
export class Repo extends Context.Service<Repo, RepoShape>()($I.id("Repo")) {
  /**
   * The repository around a starting folder (the process's own when none is given): the nearest folder upward whose
   * `package.json` has `workspaces`.
   */
  static readonly layer = (
    options: { readonly cwd?: string } = {}
  ): Layer.Layer<
    Repo,
    RepoError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
  > =>
    Layer.effect(
      Repo,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const digest = yield* Digest.Digest
        const cwd: RepoShape["cwd"] = path.resolve(options.cwd ?? ".")

        // Root discovery can itself fail. Once it succeeds, diagnostics use the root this service found.
        let displayRoot: string | undefined
        const failure = (fields: Pick<RepoError.Encoded, "path" | "message">) =>
          RepoError.make({ ...fields, root: displayRoot })
        // FileSystem.exists answers false for NotFound alone and fails with every other platform error.
        const exists: RepoShape["exists"] = (file) =>
          fs.exists(file).pipe(
            Effect.mapError((cause) =>
              failure({
                path: file,
                message: `${file} could not be checked for: ${Formatter.format(cause)}`
              })
            )
          )
        const text: RepoShape["text"] = (file) =>
          fs.readFileString(file).pipe(RepoError.mapReadError({ path: file, root: displayRoot }))
        const bytes: RepoShape["bytes"] = (file) =>
          fs.readFile(file).pipe(RepoError.mapReadError({ path: file, root: displayRoot }))
        const writeText: RepoShape["write"] = dual(2, (file: string, content: string) =>
          fs
            .makeDirectory(path.dirname(file), { recursive: true })
            .pipe(
              Effect.andThen(fs.writeFileString(file, content)),
              RepoError.mapWriteError({ path: file, root: displayRoot })
            )
        )
        const replace: RepoShape["replace"] = Effect.fn("Repo.replace")(function* ({
          path: file,
          text: content
        }): Effect.fn.Return<void, RepoError> {
          // Inside the repository, so the move stays on one file system, and in the folder turbo keeps its own files
          // in, which no law reads: a file left by a stopped process is in nobody's way.
          const folder = path.join(root, ".turbo", "replacing")
          const name = `${yield* Random.nextIntBetween(0, Number.MAX_SAFE_INTEGER)}`
          const whole = path.join(folder, name)
          yield* fs.makeDirectory(folder, { recursive: true }).pipe(
            Effect.andThen(fs.makeDirectory(path.dirname(file), { recursive: true })),
            Effect.andThen(fs.writeFileString(whole, content)),
            Effect.andThen(fs.rename(whole, file)),
            Effect.onError(() =>
              fs
                .remove(whole, { force: true })
                .pipe(
                  Effect.ignore({ log: "Debug", message: "The text written to replace a file could not be removed" })
                )
            ),
            RepoError.mapWriteError({ path: file, root: displayRoot })
          )
        })
        const writeData: RepoShape["writeBytes"] = dual(2, (file: string, data: Uint8Array) =>
          fs
            .makeDirectory(path.dirname(file), { recursive: true })
            .pipe(Effect.andThen(fs.writeFile(file, data)), RepoError.mapWriteError({ path: file, root: displayRoot }))
        )
        const remove: RepoShape["remove"] = (file) =>
          fs
            .remove(file, { recursive: true, force: true })
            .pipe(RepoError.mapWriteError({ path: file, root: displayRoot }))
        const json: RepoShape["json"] =
          <Sch extends S.Constraint>(schema: Sch) =>
          (file: string): Effect.Effect<Sch["Type"], RepoError, Sch["DecodingServices"]> =>
            text(file).pipe(
              Effect.flatMap((content) =>
                S.decodeEffect(S.fromJsonString(schema))(content).pipe(
                  Effect.mapError((cause) =>
                    failure({ path: file, message: `${file} is not what was expected: ${cause.message}` })
                  )
                )
              )
            )
        const entries: RepoShape["entries"] = Effect.fn("Repo.entries")(function* (
          dir: string
        ): Effect.fn.Return<ReadonlyArray<Entry>, RepoError> {
          if (!(yield* exists(dir))) return A.empty<Entry>()
          const names = yield* fs.readDirectory(dir).pipe(
            // The folder went after it was asked for.
            Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())),
            RepoError.mapReadError({ path: dir, root: displayRoot })
          )
          const found = yield* Effect.forEach(
            names,
            (name) => {
              const full = path.join(dir, name)
              return fs.stat(full).pipe(
                Effect.map((info) =>
                  O.some(Entry.make({ name, path: full, directory: FileType.is.Directory(info.type) }))
                ),
                // Another process removed the file after its folder was listed, so it is no entry. A link whose target
                // is missing is still there, and stays a failure.
                Effect.catchReason("PlatformError", "NotFound", (_reason, error) =>
                  fs.readLink(full).pipe(
                    Effect.option,
                    Effect.flatMap((target) => (O.isSome(target) ? Effect.fail(error) : Effect.succeedNone))
                  )
                ),
                RepoError.mapReadError({ path: full, root: displayRoot })
              )
            },
            { concurrency: 1 }
          )
          return A.getSomes(found)
        })
        const files: RepoShape["files"] = Effect.fn("Repo.files")(function* (
          dir: string
        ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
          const found = yield* entries(dir)
          const nested = yield* Effect.forEach(
            found,
            (entry) => (entry.directory ? files(entry.path) : Effect.succeed(A.of(entry.path))),
            { concurrency: 1 }
          )
          return A.flatten(nested)
        })
        const tree: RepoShape["tree"] = Effect.fn("Repo.tree")(function* (
          dir: string
        ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
          if (!(yield* exists(dir))) return A.empty<string>()
          return yield* fs
            .readDirectory(dir, { recursive: true })
            .pipe(RepoError.mapReadError({ path: dir, root: displayRoot }))
        })
        const manifestOf = json(Manifest)

        const rootFrom: (dir: string) => Effect.Effect<string, RepoError> = Effect.fn("Repo.rootFrom")(function* (
          dir: string
        ): Effect.fn.Return<string, RepoError> {
          const file = path.join(dir, "package.json")
          if (yield* exists(file)) {
            const manifest = yield* manifestOf(file)
            if (O.isSome(manifest.workspaces)) return dir
          }
          const parent = path.dirname(dir)
          if (parent === dir) {
            return yield* failure({
              path: cwd,
              message: `${cwd} is not inside a repository: no package.json with workspaces above it`
            })
          }
          return yield* rootFrom(parent)
        })
        const root: RepoShape["root"] = yield* rootFrom(cwd)
        displayRoot = root

        const walk: {
          (depth: number): (self: string) => Effect.Effect<ReadonlyArray<Workspace>, RepoError>
          (self: string, depth: number): Effect.Effect<ReadonlyArray<Workspace>, RepoError>
        } = dual(
          2,
          Effect.fn("Repo.walk")(function* (
            dir: string,
            depth: number
          ): Effect.fn.Return<ReadonlyArray<Workspace>, RepoError> {
            if (depth > 4) return A.empty<Workspace>()
            const found = yield* entries(dir)
            const nested = yield* Effect.forEach(
              A.filter(
                found,
                (entry) => entry.directory && entry.name !== "node_modules" && !Str.startsWith(".")(entry.name)
              ),
              Effect.fnUntraced(function* (entry): Effect.fn.Return<ReadonlyArray<Workspace>, RepoError> {
                const file = path.join(entry.path, "package.json")
                if (yield* exists(file))
                  return A.of(Workspace.make({ dir: entry.path, manifest: yield* manifestOf(file) }))
                return yield* walk(entry.path, depth + 1)
              }),
              { concurrency: 1 }
            )
            return A.flatten(nested)
          })
        )
        const workspaces: RepoShape["workspaces"] = Effect.all(
          [walk(path.join(root, "apps"), 0), walk(path.join(root, "packages"), 0)],
          {
            concurrency: 1
          }
        ).pipe(Effect.map(A.flatten))

        const runTool = Effect.fn("Repo.runTool")(
          function* ([command, args, input = {}]: readonly [
            string,
            ReadonlyArray<string>,
            RunOptionsInput?
          ]): Effect.fn.Return<ToolAnswer, RepoError | PlatformError.PlatformError, Scope.Scope> {
            const runOptions = yield* RunOptions.decodeEffect(input).pipe(
              Effect.mapError((cause) => failure({ path: command, message: cause.message }))
            )
            const threadArgs = yield* toolThreadArgs({ tool: path.basename(command), args })
            const cleanup = yield* ToolCleanup
            const handle = yield* spawner.spawn(
              ChildProcess.make(command, threadArgs, {
                ...cleanup,
                cwd: O.getOrElse(runOptions.cwd, () => root),
                ...(O.isNone(runOptions.stdin)
                  ? {}
                  : { stdin: Stream.make(runOptions.stdin.value).pipe(Stream.encodeText) }),
                // Every tool is run to read what it says, so it says it without colour, in a terminal or on CI
                // (where a tool colours its output because `CI` is set): a caller's own variables come after.
                // gh obeys CLICOLOR_FORCE over NO_COLOR, so a session that exports it would colour `gh --json`.
                env: {
                  NO_COLOR: "1",
                  FORCE_COLOR: "0",
                  CLICOLOR_FORCE: "0",
                  ...O.getOrElse(runOptions.env, R.empty<string, string>)
                },
                extendEnv: true
              })
            )
            const [chunks, stderr, code] = yield* Effect.all(
              [
                Stream.runCollect(handle.stdout),
                handle.stderr.pipe(Stream.decodeText, Stream.mkString),
                handle.exitCode
              ],
              { concurrency: "unbounded" }
            )
            const bytes = Bytes.concat(chunks)
            return ToolAnswer.make({ bytes, stdout: decoder.decode(bytes), stderr, code })
          },
          Effect.scoped,
          (effect, [command]) =>
            Effect.mapError(effect, (cause) =>
              failure({ path: command, message: `${command} could not be run: ${Formatter.format(cause)}` })
            )
        )

        const join: RepoShape["join"] = (...segments) => path.join(...segments)
        const relative: RepoShape["relative"] = dual(2, (self: string, from: string) => path.relative(from, self))
        const dirname: RepoShape["dirname"] = (file) => path.dirname(file)
        const resolve: RepoShape["resolve"] = (...segments) => path.resolve(cwd, ...segments)
        const write: RepoShape["write"] = dual(2, (self: string, text: string) => writeText(self, text))
        const writeBytes: RepoShape["writeBytes"] = dual(2, (self: string, data: Uint8Array) => writeData(self, data))
        const normalize: RepoShape["normalize"] = (file) => path.normalize(file)
        const sha256: RepoShape["sha256"] = Effect.fn("Repo.sha256")((data: Uint8Array) =>
          digest.digestHex(Digest.sha256, data)
        )
        const run: RepoShape["run"] = dual(
          (args) => P.isString(args[0]),
          (self: string, args: ReadonlyArray<string>, options?: RunOptionsInput) => runTool([self, args, options ?? {}])
        )
        return Repo.of({
          root,
          cwd,
          join,
          relative,
          dirname,
          resolve,
          exists,
          text,
          bytes,
          write,
          replace,
          writeBytes,
          remove,
          normalize,
          json,
          entries,
          tree,
          files,
          workspaces,
          sha256,
          run
        })
      })
    )
}

/**
 * Read repository-relative text files in the order supplied.
 *
 * @category programs
 */
export const readRepoTexts = Effect.fn("Repo.readTexts")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<{ readonly file: string; readonly text: string }>, RepoError, Repo> {
  const repo = yield* Repo
  return yield* Effect.forEach(
    files,
    (file) => Effect.map(repo.text(repo.join(repo.root, file)), (text) => ({ file, text })),
    { concurrency: 1 }
  )
})
