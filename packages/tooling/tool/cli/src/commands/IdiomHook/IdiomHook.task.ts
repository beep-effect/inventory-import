/**
 * The shared Claude Code `PostToolUse` hook program for idiom hints: decode the hook input from stdin, read and parse
 * the edited file once, run every scanner that accepts its path, drop the hints this session already saw, and print
 * the rest as `hookSpecificOutput.additionalContext`.
 *
 * **Details**
 *
 * The program never fails and prints nothing when there is no new hint, when the input does not decode, or on any
 * error: hints are advisory. Only an `Edit` or `Write` payload with a non-empty `session_id` decodes; a `MultiEdit`
 * payload does not, because a new string found in the final file does not prove which occurrence an earlier edit of
 * the same call wrote. The rule not to break: the state file holds only SHA-256 digests of the
 * `(session, file, ...key parts)` keys, at most 2000 of them, written owner-only, and a state path that is a symbolic
 * link is refused, so its target is never written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { constFalse, dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Random from "effect/Random"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Digest from "effect/crypto/Digest"

import type { IdiomScanner } from "./IdiomHook.rules.ts"
import { parseIdiomSource, writtenFragments } from "./IdiomHook.rules.ts"
import {
  IdiomHintKey,
  IdiomHookInput,
  IdiomHookOutput,
  IdiomScanSource,
  IdiomSeenHints,
  StatePath
} from "./IdiomHook.schema.ts"

const STATE_LIMIT = 2000

const STATE_FILE_MODE = 0o600

/**
 * How many times a hook tries for the state file's lock, and how far apart: about two seconds in all, after which it
 * prints nothing rather than show a hint another hook may be showing.
 */
const LOCK_TRIES = 40
const LOCK_SPACING = Duration.millis(50)

/** A lock older than this was left by a hook that ended holding it, and is taken over. */
const LOCK_STALE = Duration.seconds(30)

const decodeHookInput = S.decodeUnknownEffect(S.fromJsonString(IdiomHookInput))

const encodeHookOutput = S.encodeEffect(S.fromJsonString(IdiomHookOutput))

const encodeHintKey = S.encodeEffect(S.fromJsonString(IdiomHintKey))

const SeenHintsJson = S.fromJsonString(IdiomSeenHints)

/** A hint found by one scanner, with the digest it is remembered by. */
interface KeyedHint {
  readonly scanner: IdiomScanner
  readonly hint: unknown
  readonly key: string
}

/**
 * The digest a shown hint is remembered by: the SHA-256, in lowercase hexadecimal, of the key's JSON text.
 *
 * **Details**
 *
 * `key` — `[session, file, ...key parts]`.
 *
 * Returns the digest the state file stores.
 *
 *
 * @category programs
 */
export const idiomHintDigest = Effect.fn("IdiomHook.idiomHintDigest")(function* (
  key: IdiomHintKey
): Effect.fn.Return<string, S.SchemaError, Digest.Digest> {
  const digest = yield* Digest.Digest
  const text = yield* encodeHintKey(key)
  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text))
})

const isSymbolicLinkState = Effect.fn("IdiomHook.isSymbolicLinkState")(function* (
  statePath: O.Option<string>
): Effect.fn.Return<boolean, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* O.match(statePath, {
    onNone: () => Effect.succeed(false),
    onSome: (file) =>
      fs.lstat(file).pipe(
        Effect.map((info) => info.type === "SymbolicLink"),
        Effect.orElseSucceed(constFalse)
      )
  })
})

const readSeen = Effect.fn("IdiomHook.readSeenHints")(function* (
  statePath: O.Option<string>
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* O.match(statePath, {
    onNone: () => Effect.succeed(A.empty<string>()),
    onSome: (file) =>
      fs
        .readFileString(file)
        .pipe(Effect.flatMap(S.decodeUnknownEffect(SeenHintsJson)), Effect.orElseSucceed(A.empty<string>))
  })
})

const writeSeen: {
  (seen: ReadonlyArray<string>): (self: O.Option<string>) => Effect.Effect<void, never, FileSystem.FileSystem>
  (self: O.Option<string>, seen: ReadonlyArray<string>): Effect.Effect<void, never, FileSystem.FileSystem>
} = dual(
  2,
  Effect.fn("IdiomHook.writeSeenHints")(function* (
    self: O.Option<string>,
    seen: ReadonlyArray<string>
  ): Effect.fn.Return<void, never, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    yield* O.match(self, {
      onNone: () => Effect.void,
      onSome: (file) =>
        S.encodeEffect(SeenHintsJson)(A.takeRight(seen, STATE_LIMIT)).pipe(
          // Written beside it, then renamed over it: a hook that reads the file never sees half of it.
          Effect.flatMap((text) =>
            Effect.flatMap(Random.nextIntBetween(0, 2_147_483_647), (n) => {
              const temp = `${file}.${n.toString(36)}.tmp`
              return fs.writeFileString(temp, text, { mode: STATE_FILE_MODE }).pipe(
                Effect.andThen(fs.chmod(temp, STATE_FILE_MODE)),
                Effect.andThen(fs.rename(temp, file)),
                Effect.onError(() =>
                  fs.remove(temp, { force: true }).pipe(
                    Effect.ignore({
                      log: "Debug",
                      message: "A state file not renamed into place could not be removed"
                    })
                  )
                )
              )
            })
          ),
          Effect.ignore({ log: "Debug", message: "The seen hints could not be written" })
        )
    })
  })
)

/**
 * One try for the state file's lock: a folder beside it, which `mkdir` makes for one hook only. `some(true)`: this
 * hook holds it. `some(false)`: another hook does; a lock older than {@link LOCK_STALE} was left by one that ended
 * holding it, and is removed so the next try can take it. `none`: no lock can be made there (its folder is absent or
 * not writable), so the state cannot be written either.
 */
const claimStateLock = Effect.fn("IdiomHook.claimStateLock")(function* (
  lock: string
): Effect.fn.Return<O.Option<boolean>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const made = yield* Effect.result(fs.makeDirectory(lock, { mode: 0o700 }))
  if (Result.isSuccess(made)) return O.some(true)
  const info = yield* Effect.option(fs.stat(lock))
  if (O.isNone(info)) return O.none()
  const now = yield* DateTime.now
  const stale = info.value.mtime.pipe(
    O.flatMap(S.decodeOption(S.DateTimeUtcFromDate)),
    O.exists((since) => since.pipe(DateTime.distance(now), Duration.isGreaterThan(LOCK_STALE)))
  )
  if (stale) {
    yield* fs
      .remove(lock, { recursive: true })
      .pipe(Effect.ignore({ log: "Debug", message: "A stale idiom hook lock could not be removed" }))
  }
  return O.some(false)
})

/** Tries for the lock {@link LOCK_TRIES} times, {@link LOCK_SPACING} apart, while another hook holds it. */
const takeStateLock = Effect.fn("IdiomHook.takeStateLock")(function* (
  lock: string
): Effect.fn.Return<O.Option<boolean>, never, FileSystem.FileSystem> {
  for (let tried = 1; tried <= LOCK_TRIES; tried += 1) {
    const claimed = yield* claimStateLock(lock)
    if (!O.contains(claimed, false)) return claimed
    if (tried < LOCK_TRIES) yield* Effect.sleep(LOCK_SPACING)
  }
  return O.some(false)
})

/**
 * Runs `use` while this hook holds the state file's lock, so reading the shown hints, choosing the new ones and
 * writing them back is one step for every hook at once. While another hook holds it past the wait, this one shows
 * nothing. Where no lock can be made, the state cannot be written either, and `use` runs as it did without one: its
 * hints are shown, advisory, each time.
 */
const withStateLock: {
  (
    file: string
  ): (
    use: Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem>
  ) => Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem>
  (
    use: Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem>,
    file: string
  ): Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem>
} = dual(2, (use: Effect.Effect<O.Option<string>, S.SchemaError, FileSystem.FileSystem>, file: string) => {
  const lock = `${file}.lock`
  return Effect.acquireUseRelease(
    takeStateLock(lock),
    (claimed) => (O.contains(claimed, false) ? Effect.succeed(O.none<string>()) : use),
    (claimed) =>
      O.contains(claimed, true)
        ? Effect.flatMap(FileSystem.FileSystem, (fs) =>
            fs
              .remove(lock, { recursive: true })
              .pipe(Effect.ignore({ log: "Warn", message: "The idiom hook's lock could not be released" }))
          )
        : Effect.void
  )
})

const renderFresh: {
  (scanners: ReadonlyArray<IdiomScanner>): (fresh: ReadonlyArray<KeyedHint>) => string
  (fresh: ReadonlyArray<KeyedHint>, scanners: ReadonlyArray<IdiomScanner>): string
} = dual(2, (fresh: ReadonlyArray<KeyedHint>, scanners: ReadonlyArray<IdiomScanner>): string =>
  A.join(
    A.filterMap(
      scanners,
      Filter.fromPredicateOption((scanner) =>
        A.match(
          A.map(
            A.filter(fresh, (keyed) => keyed.scanner === scanner),
            (keyed) => keyed.hint
          ),
          { onEmpty: O.none, onNonEmpty: (hints) => O.some(scanner.render(hints)) }
        )
      )
    ),
    "\n"
  )
)

/**
 * Compute the hook's stdout for one `PostToolUse` payload and a list of scanners.
 *
 * **Details**
 *
 * Runs only the scanners whose `accepts` takes the edited file, and reads and parses that file once for all of them.
 * With a state file, each hint is shown once per `(session, file, ...key parts)` key, remembered there as a SHA-256
 * digest; a hint that is not shown consumes no key. A state path that is a symbolic link is refused: nothing is
 * printed and its target is not written. Each scanner with new hints contributes one message, in scanner order,
 * joined by newlines. The output is encoded before the shown keys are recorded.
 *
 * `self` — The scanners to run, in message order.
 *
 * `stdin` — The raw hook payload.
 *
 * `statePath` — The file that remembers hints already shown, if any.
 *
 * Returns the JSON line to print, or none.
 *
 *
 * @category programs
 */
export const idiomHookOutput: {
  /**
   * Data-last. Ignoring an edit outside TypeScript.
   *
   * **Example** (Ignoring an edit outside TypeScript)
   *
   * ```ts
   * import { idiomHookOutput } from "./IdiomHook.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Layer from "effect/Layer"
   * import * as Digest from "effect/crypto/Digest"
   * import * as NodeServices from "@effect/platform-node/NodeServices"
   *
   * const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
   *
   * const input = '{"tool_name":"Write","session_id":"sample","tool_input":{"file_path":"notes.txt","content":"notes"}}'
   * const answer = await Effect.runPromise(idiomHookOutput(input, O.none())([]).pipe(Effect.provide(services)))
   * O.isNone(answer) // => true
   * ```
   */
  (
    stdin: string,
    statePath: O.Option<string>
  ): (
    self: ReadonlyArray<IdiomScanner>
  ) => Effect.Effect<O.Option<string>, never, FileSystem.FileSystem | Digest.Digest>
  /**
   * Data-first. Ignoring malformed hook input.
   *
   * **Example** (Ignoring malformed hook input)
   *
   * ```ts
   * import { idiomHookOutput } from "./IdiomHook.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Layer from "effect/Layer"
   * import * as Digest from "effect/crypto/Digest"
   * import * as NodeServices from "@effect/platform-node/NodeServices"
   *
   * const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
   *
   * const answer = await Effect.runPromise(idiomHookOutput([], "invalid", O.none()).pipe(Effect.provide(services)))
   * O.isNone(answer) // => true
   * ```
   */
  (
    self: ReadonlyArray<IdiomScanner>,
    stdin: string,
    statePath: O.Option<string>
  ): Effect.Effect<O.Option<string>, never, FileSystem.FileSystem | Digest.Digest>
} = dual(
  3,
  Effect.fn("IdiomHook.idiomHookOutput")(
    function* (
      self: ReadonlyArray<IdiomScanner>,
      stdin: string,
      statePath: O.Option<string>
    ): Effect.fn.Return<
      O.Option<string>,
      S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Digest.Digest
    > {
      const fs = yield* FileSystem.FileSystem
      const input = yield* decodeHookInput(stdin)
      const file = input.tool_input.file_path
      const refusedState = yield* isSymbolicLinkState(statePath)
      const accepting = A.filter(self, (scanner) => scanner.accepts(file))
      if (refusedState || !A.isReadonlyArrayNonEmpty(accepting)) {
        return O.none<string>()
      }
      const text = yield* fs.readFileString(file)
      const source = IdiomScanSource.make({ file, text, written: writtenFragments(input) })
      const parsed = parseIdiomSource(file, text)
      const found = A.flatMap(accepting, (scanner) =>
        A.map(scanner.hints(source, parsed), (hint) => ({ scanner, hint }))
      )
      const keyed = yield* Effect.forEach(
        found,
        ({ scanner, hint }) =>
          Effect.map(idiomHintDigest([input.session_id, file, ...scanner.keyParts(hint)]), (key): KeyedHint => ({
            scanner,
            hint,
            key
          })),
        { concurrency: 1 }
      )
      if (!A.isReadonlyArrayNonEmpty(keyed)) {
        return O.none<string>()
      }
      const shownOnce = Effect.fnUntraced(function* (): Effect.fn.Return<
        O.Option<string>,
        S.SchemaError,
        FileSystem.FileSystem
      > {
        const seen = yield* readSeen(statePath)
        const seenSet = HashSet.fromIterable(seen)
        const fresh = A.filter(keyed, (entry) => !HashSet.has(seenSet, entry.key))
        if (!A.isReadonlyArrayNonEmpty(fresh)) {
          return O.none<string>()
        }
        const output = yield* encodeHookOutput(
          IdiomHookOutput.make({
            hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: renderFresh(fresh, accepting) }
          })
        )
        yield* writeSeen(
          statePath,
          A.appendAll(
            seen,
            A.map(fresh, (entry) => entry.key)
          )
        )
        return O.some(output)
      })
      // With a state file, read, choose and write under its lock: two hooks at once never both show a hint, nor drop
      // the keys the other wrote.
      return yield* O.match(statePath, { onNone: shownOnce, onSome: (file) => withStateLock(shownOnce(), file) })
    },
    Effect.catchCause(() => Effect.succeed(O.none<string>()))
  )
)

/**
 * The hook program: read the payload from stdin and the state file path from the named environment variable, run
 * the scanners, then print the output line when there is one. An unset or empty state variable means no state file,
 * so every hint is shown. The program never fails.
 *
 * **Details**
 *
 * `self` — The scanners to run, in message order.
 *
 * `stateEnv` — Environment variable naming the state file.
 *
 * Returns a program that prints at most one line.
 *
 *
 * @category programs
 */
export const idiomHookMain: {
  /**
   * Data-last. Ignoring malformed input without writing to stdout.
   *
   * **Example** (Ignoring malformed input without writing to stdout)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as Digest from "effect/crypto/Digest"
   * import { HookIO } from "../../../test/support/hookIO.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { idiomHookMain } from "./IdiomHook.task.ts"
   * import { schemaIdiomScanner } from "../SchemaIdioms/SchemaIdiomsHook.task.ts"
   *
   * const run = Effect.gen(function* () {
   *   const fixture = yield* HookIO
   *   yield* fixture.reset({ stdin: "incomplete JSON" })
   *   yield* idiomHookMain("SAMPLE_STATE")([schemaIdiomScanner])
   *   return yield* fixture.output
   * })
   * const isolated = Effect.gen(function* () {
   *   const services = yield* HookIO.layer.pipe(Layer.merge(Digest.layerWebCrypto), Layer.build)
   *   return yield* Effect.provideContext(run, services)
   * })
   * const printed = await Effect.runPromise(inTree({}, isolated))
   * printed // => ""
   * ```
   */
  (
    stateEnv: string
  ): (
    self: ReadonlyArray<IdiomScanner>
  ) => Effect.Effect<void, never, FileSystem.FileSystem | Stdio.Stdio | Digest.Digest>
  /**
   * Data-first. Printing a schema hint for the written file.
   *
   * **Example** (Printing a schema hint for the written file)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import * as Digest from "effect/crypto/Digest"
   * import { HookIO } from "../../../test/support/hookIO.ts"
   * import { inTree, json } from "../../../test/support/tree.ts"
   * import { Repo } from "../../Repo.service.ts"
   * import { idiomHookMain } from "./IdiomHook.task.ts"
   * import { schemaIdiomScanner } from "../SchemaIdioms/SchemaIdiomsHook.task.ts"
   *
   * const text = 'import * as S from "effect/Schema"; export const Wire = S.Struct({ timeoutMs: S.Number })'
   * const run = Effect.gen(function* () {
   *   const fixture = yield* HookIO
   *   const repo = yield* Repo
   *   const stdin = json({ session_id: "sample", tool_name: "Write", tool_input: { file_path: repo.join(repo.root, "Wire.ts"), content: text } })
   *   yield* fixture.reset({ stdin })
   *   yield* idiomHookMain([schemaIdiomScanner], "SAMPLE_STATE")
   *   return yield* fixture.output
   * })
   * const isolated = Effect.gen(function* () {
   *   const services = yield* HookIO.layer.pipe(Layer.merge(Digest.layerWebCrypto), Layer.build)
   *   return yield* Effect.provideContext(run, services)
   * })
   * const printed = await Effect.runPromise(inTree({ "Wire.ts": text }, isolated))
   * Str.includes("timeoutMs")(printed) // => true
   * ```
   */
  (
    self: ReadonlyArray<IdiomScanner>,
    stateEnv: string
  ): Effect.Effect<void, never, FileSystem.FileSystem | Stdio.Stdio | Digest.Digest>
} = dual(
  2,
  Effect.fn("IdiomHook.idiomHookMain")(
    function* (
      self: ReadonlyArray<IdiomScanner>,
      stateEnv: string
    ): Effect.fn.Return<
      void,
      PlatformError.PlatformError | Config.ConfigError,
      FileSystem.FileSystem | Stdio.Stdio | Digest.Digest
    > {
      const stdio = yield* Stdio.Stdio
      const stdin = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
      const statePath = yield* Config.option(Config.schema(StatePath, stateEnv)).pipe(Config.map(O.flatten))
      const output = yield* idiomHookOutput(self, stdin, statePath)
      yield* O.match(output, {
        onNone: () => Effect.void,
        onSome: (line) => Stream.run(Stream.make(`${line}\n`), stdio.stdout())
      })
    },
    Effect.ignoreCause({ log: "Debug", message: "The idiom hook failed; a hook never stops an edit" })
  )
)
