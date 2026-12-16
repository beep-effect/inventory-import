/**
 * Effect programs for generating, watching, and LSP-forwarding catalog-domain Oxlint boundary overrides.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Semaphore from "effect/Semaphore"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { UnknownValue } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { ToolFailed } from "../../Tool.schema.ts"
import { Unknown, deniedWorkspaceNamesFor } from "../Laws/Boundaries.check.ts"
import {
  didChangeWatchedFilesPayload,
  encodeLspMessage,
  extractLspFrames,
  extractTriggerUrisFromLspFrame,
  fileUriOf,
  isBoundaryManifestPath,
  isBoundaryWatchEventPath,
  normalizeEventPath,
  renderCatalogDomainOxlintConfig,
  snapshotChanged,
  snapshotFromWorkspaces,
  summarizeServerLspFrame
} from "./BoundaryOverrides.rules.ts"
import {
  BoundaryConfigChange,
  BoundaryManifestSnapshot,
  BoundaryOverrideSyncOutcome,
  BoundaryRefreshResult,
  catalogDomainConfigFile,
  catalogDomainPackageDir
} from "./BoundaryOverrides.schema.ts"

/**
 * Callback interface exposed by a live boundary-override refresh controller.
 *
 * @category models
 */
export interface BoundaryRefreshController {
  readonly handlePathChange: (pathOrUri: string) => Effect.Effect<BoundaryRefreshResult, RepoError, Repo>
  readonly handleWatchEvent: (event: {
    readonly pathOrUri: string
    readonly eventKind: "Create" | "Update" | "Remove"
  }) => Effect.Effect<BoundaryRefreshResult, RepoError, Repo>
  readonly snapshot: Effect.Effect<BoundaryManifestSnapshot>
}

/**
 * Optional notification and trace hooks accepted by `makeBoundaryRefreshController`.
 *
 * @category models
 */
export interface BoundaryRefreshControllerOptions {
  readonly onConfigChanged?: (change: BoundaryConfigChange) => Effect.Effect<void>
  readonly onTrace?: (result: BoundaryRefreshResult) => Effect.Effect<void>
}

const emptyBytes = new Uint8Array(0)

const outcomeTag = BoundaryOverrideSyncOutcome.match({
  Created: () => "Created" as const,
  Updated: () => "Updated" as const,
  Unchanged: () => "Unchanged" as const
})

const describeUnknown = Unknown.$match({
  Family: ({ word }) =>
    `unknown family ${O.getOrElse(word, () => "(missing)")} in ${catalogDomainPackageDir}/package.json`,
  Layer: ({ family, word }) =>
    `unknown layer ${O.getOrElse(word, () => "(missing)")} for family ${family} in ${catalogDomainPackageDir}/package.json`
})

const findCatalogDomainWorkspace = (input: {
  readonly workspaces: ReadonlyArray<Workspace>
  readonly relativeToRoot: (absolutePath: string) => string
}): O.Option<Workspace> =>
  A.findFirst(input.workspaces, (workspace) =>
    O.contains(
      normalizeEventPath({ eventPath: workspace.dir, relativeToRoot: input.relativeToRoot }),
      catalogDomainPackageDir
    )
  )

const writeConfigIfBytesChanged = Effect.fn("BoundaryOverrides.writeConfigIfBytesChanged")(function* (input: {
  readonly target: string
  readonly rendered: string
  readonly deniedCount: number
  readonly startedAt: number
}): Effect.fn.Return<BoundaryOverrideSyncOutcome, RepoError, Repo> {
  const repo = yield* Repo
  const existed = yield* repo.exists(input.target)
  const existingText = existed ? yield* Effect.asSome(repo.text(input.target)) : O.none()
  if (O.contains(existingText, input.rendered)) {
    const finishedAt = yield* Clock.currentTimeMillis
    return BoundaryOverrideSyncOutcome.cases.Unchanged.make({
      file: catalogDomainConfigFile,
      deniedCount: input.deniedCount,
      elapsed: Duration.millis(Math.max(0, finishedAt - input.startedAt))
    })
  }
  yield* repo.write(input.target, input.rendered)
  const finishedAt = yield* Clock.currentTimeMillis
  const fields = {
    file: catalogDomainConfigFile,
    deniedCount: input.deniedCount,
    elapsed: Duration.millis(Math.max(0, finishedAt - input.startedAt))
  }
  return existed
    ? BoundaryOverrideSyncOutcome.cases.Updated.make(fields)
    : BoundaryOverrideSyncOutcome.cases.Created.make(fields)
})

/**
 * Reads the root manifest workspace list and every active workspace manifest into a canonical snapshot.
 *
 * @category programs
 */
export const readBoundaryManifestSnapshot = Effect.fn("BoundaryOverrides.readBoundaryManifestSnapshot")(
  function* (): Effect.fn.Return<BoundaryManifestSnapshot, RepoError, Repo> {
    const repo = yield* Repo
    const rootManifest = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
    const workspaces = yield* repo.workspaces
    return snapshotFromWorkspaces({
      rootWorkspaces: O.getOrElse(rootManifest.workspaces, A.empty<string>),
      workspaces,
      relativeToRoot: (absolutePath) => repo.relative(absolutePath, repo.root)
    })
  }
)

/**
 * Generates `catalogDomainConfigFile` when its rendered bytes differ from disk.
 *
 * **Details**
 *
 * Existing identical files are never rewritten, preserving exact byte content and filesystem mtime on repeated runs.
 *
 * @category programs
 */
export const syncCatalogDomainBoundaryOverrides = Effect.fn("BoundaryOverrides.syncCatalogDomainBoundaryOverrides")(
  function* (): Effect.fn.Return<BoundaryOverrideSyncOutcome, RepoError, Repo> {
    const repo = yield* Repo
    const startedAt = yield* Clock.currentTimeMillis
    const workspaces = yield* repo.workspaces
    const sourceOption = findCatalogDomainWorkspace({
      workspaces,
      relativeToRoot: (absolutePath) => repo.relative(absolutePath, repo.root)
    })
    if (O.isNone(sourceOption)) {
      return yield* RepoError.make({
        path: catalogDomainPackageDir,
        message: `${catalogDomainPackageDir} workspace was not found`
      })
    }
    const deniedNames = yield* deniedWorkspaceNamesFor({
      source: sourceOption.value,
      workspaces
    }).pipe(
      Effect.fromResult,
      Effect.mapError((cause) => RepoError.make({ path: catalogDomainPackageDir, message: describeUnknown(cause) }))
    )
    const rendered = renderCatalogDomainOxlintConfig(deniedNames)
    return yield* writeConfigIfBytesChanged({
      target: repo.join(repo.root, catalogDomainConfigFile),
      rendered,
      deniedCount: A.length(deniedNames),
      startedAt
    })
  }
)

/**
 * Synchronizes `catalogDomainConfigFile` only when the catalog-domain package manifest exists.
 *
 * @category programs
 */
export const syncCatalogDomainBoundaryOverridesIfPresent = Effect.fn(
  "BoundaryOverrides.syncCatalogDomainBoundaryOverridesIfPresent"
)(function* (): Effect.fn.Return<O.Option<BoundaryOverrideSyncOutcome>, RepoError, Repo> {
  const repo = yield* Repo
  const manifestPath = repo.join(repo.root, catalogDomainPackageDir, "package.json")
  if (!(yield* repo.exists(manifestPath))) return O.none()
  const synced = yield* syncCatalogDomainBoundaryOverrides()
  return O.some(synced)
})

const notifyUpdatedConfig = Effect.fn("BoundaryOverrides.notifyUpdatedConfig")(function* (input: {
  readonly triggerPath: string
  readonly outcome: BoundaryOverrideSyncOutcome.Created | BoundaryOverrideSyncOutcome.Updated
  readonly onConfigChanged: ((change: BoundaryConfigChange) => Effect.Effect<void>) | undefined
}): Effect.fn.Return<BoundaryRefreshResult, never, Repo> {
  const repo = yield* Repo
  const notified = P.isNotUndefined(input.onConfigChanged)
  if (P.isNotUndefined(input.onConfigChanged)) {
    yield* input.onConfigChanged(
      BoundaryConfigChange.make({
        file: input.outcome.file,
        uri: fileUriOf(repo.join(repo.root, catalogDomainConfigFile)),
        created: BoundaryOverrideSyncOutcome.guards.Created(input.outcome),
        deniedCount: input.outcome.deniedCount
      })
    )
  }
  return BoundaryRefreshResult.cases.ConfigUpdated.make({
    path: input.triggerPath,
    outcome: input.outcome,
    notified
  })
})

const applyManifestRefresh = Effect.fn("BoundaryOverrides.applyManifestRefresh")(function* (input: {
  readonly triggerPath: string
  readonly snapshotRef: Ref.Ref<BoundaryManifestSnapshot>
  readonly options: BoundaryRefreshControllerOptions
}): Effect.fn.Return<BoundaryRefreshResult, RepoError, Repo> {
  const nextResult = yield* Effect.result(readBoundaryManifestSnapshot())
  if (Result.isFailure(nextResult)) {
    return BoundaryRefreshResult.cases.SkippedUnreadable.make({
      path: input.triggerPath,
      reason: nextResult.failure.message
    })
  }
  const prevSnapshot = yield* Ref.get(input.snapshotRef)
  if (!snapshotChanged({ before: prevSnapshot, after: nextResult.success })) {
    return BoundaryRefreshResult.cases.ManifestUnchanged.make({ path: input.triggerPath })
  }
  yield* Ref.set(input.snapshotRef, nextResult.success)
  const outcome = yield* syncCatalogDomainBoundaryOverrides()
  return yield* BoundaryOverrideSyncOutcome.match(outcome, {
    Unchanged: (unchanged) =>
      Effect.succeed(
        BoundaryRefreshResult.cases.ConfigUnchanged.make({
          path: input.triggerPath,
          outcome: unchanged
        })
      ),
    Created: (created) =>
      notifyUpdatedConfig({
        triggerPath: input.triggerPath,
        outcome: created,
        onConfigChanged: input.options.onConfigChanged
      }),
    Updated: (updated) =>
      notifyUpdatedConfig({
        triggerPath: input.triggerPath,
        outcome: updated,
        onConfigChanged: input.options.onConfigChanged
      })
  })
})

/**
 * Creates a serialized controller that refreshes `catalogDomainConfigFile` only on manifest changes.
 *
 * @category constructors
 */
export const makeBoundaryRefreshController = Effect.fn("BoundaryOverrides.makeBoundaryRefreshController")(function* (
  options: BoundaryRefreshControllerOptions = {}
): Effect.fn.Return<BoundaryRefreshController, RepoError, Repo> {
  const initialSnapshot = yield* readBoundaryManifestSnapshot()
  const snapshotRef = yield* Ref.make(initialSnapshot)
  const mutex = yield* Semaphore.make(1)

  const recordTrace = (result: BoundaryRefreshResult): Effect.Effect<BoundaryRefreshResult> =>
    P.isUndefined(options.onTrace) ? Effect.succeed(result) : Effect.as(options.onTrace(result), result)

  const evaluateTrigger = (input: {
    readonly pathOrUri: string
    readonly matches: (relativePath: string) => boolean
  }): Effect.Effect<BoundaryRefreshResult, RepoError, Repo> =>
    mutex.withPermits(1)(
      Effect.gen(function* () {
        const repo = yield* Repo
        const normalized = normalizeEventPath({
          eventPath: input.pathOrUri,
          relativeToRoot: (absolutePath) => repo.relative(absolutePath, repo.root)
        })
        if (O.isNone(normalized) || !input.matches(normalized.value)) {
          return yield* recordTrace(BoundaryRefreshResult.cases.IgnoredPath.make({ path: input.pathOrUri }))
        }
        const refreshed = yield* applyManifestRefresh({
          triggerPath: normalized.value,
          snapshotRef,
          options
        })
        return yield* recordTrace(refreshed)
      })
    )

  return {
    handlePathChange: (pathOrUri) => evaluateTrigger({ pathOrUri, matches: isBoundaryManifestPath }),
    handleWatchEvent: (event) =>
      evaluateTrigger({
        pathOrUri: event.pathOrUri,
        matches: (rel) => isBoundaryWatchEventPath({ relativePath: rel, eventTag: event.eventKind })
      }),
    snapshot: Ref.get(snapshotRef)
  }
})

const resolveWatchedEventPath = (input: {
  readonly root: string
  readonly baseDir: string
  readonly prefix: string
  readonly eventPath: string
  readonly join: (...segments: ReadonlyArray<string>) => string
}): string => {
  if (Str.startsWith("/")(input.eventPath)) return input.eventPath
  const slashed = Str.replaceAll("\\", "/")(input.eventPath)
  if (Str.isNonEmpty(input.prefix) && (slashed === input.prefix || Str.startsWith(`${input.prefix}/`)(slashed))) {
    return input.join(input.root, slashed)
  }
  return input.join(input.baseDir, slashed)
}

const watchEventKind = Match.typeTags<FileSystem.WatchEvent>()({
  Create: () => "Create" as const,
  Update: () => "Update" as const,
  Remove: () => "Remove" as const
})

const watchTargetStream = Effect.fn("BoundaryOverrides.watchTargetStream")(function* (input: {
  readonly target: string
  readonly baseDir: string
  readonly prefix: string
  readonly recursive: boolean
}): Effect.fn.Return<
  Stream.Stream<{ readonly eventKind: "Create" | "Update" | "Remove"; readonly path: string }>,
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  if (!(yield* repo.exists(input.target))) return Stream.empty
  return fs.watch(input.target, { recursive: input.recursive }).pipe(
    Stream.map((event) => ({
      eventKind: watchEventKind(event),
      path: resolveWatchedEventPath({
        root: repo.root,
        baseDir: input.baseDir,
        prefix: input.prefix,
        eventPath: event.path,
        join: repo.join
      })
    })),
    Stream.catchIf(
      (_error): _error is PlatformError.PlatformError => true,
      () => Stream.empty
    )
  )
})

const runWatchLoopWithController = Effect.fn("BoundaryOverrides.runWatchLoopWithController")(function* (
  controller: BoundaryRefreshController
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const appsDir = repo.join(repo.root, "apps")
  const packagesDir = repo.join(repo.root, "packages")
  const streams = yield* Effect.all(
    [
      watchTargetStream({ target: repo.root, baseDir: repo.root, prefix: "", recursive: false }),
      watchTargetStream({ target: appsDir, baseDir: appsDir, prefix: "apps", recursive: true }),
      watchTargetStream({ target: packagesDir, baseDir: packagesDir, prefix: "packages", recursive: true })
    ],
    { concurrency: 1 }
  )
  yield* Stream.mergeAll(streams, { concurrency: "unbounded" }).pipe(
    Stream.runForEach((event) => controller.handleWatchEvent({ pathOrUri: event.path, eventKind: event.eventKind }))
  )
})

/**
 * Watches workspace manifests continuously and rewrites `catalogDomainConfigFile` on relevant changes.
 *
 * @category programs
 */
export const watchBoundaryManifests = Effect.fn("BoundaryOverrides.watchBoundaryManifests")(function* (
  options: BoundaryRefreshControllerOptions = {}
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  yield* syncCatalogDomainBoundaryOverrides()
  const controller = yield* makeBoundaryRefreshController(options)
  yield* runWatchLoopWithController(controller)
})

const runOxlintDirect = Effect.fn("BoundaryOverrides.runOxlintDirect")(function* (input: {
  readonly binary: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError | ToolFailed, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const repo = yield* Repo
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner
    .spawn(
      ChildProcess.make(input.binary, input.args, {
        cwd: repo.cwd,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
        extendEnv: true
      })
    )
    .pipe(
      Effect.flatMap((handle) => handle.exitCode),
      Effect.scoped,
      Effect.mapBoth({
        onFailure: (cause) => RepoError.fromPathError(input.binary)(cause),
        onSuccess: Number
      })
    )
  if (code !== 0) {
    return yield* ToolFailed.make({ tool: "oxlint", code })
  }
})

type TraceWriter = (event: R.ReadonlyRecord<string, unknown>) => Effect.Effect<void>

const makeTraceWriter = Effect.fn("BoundaryOverrides.makeTraceWriter")(function* (): Effect.fn.Return<
  O.Option<TraceWriter>,
  RepoError,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const tracePath = yield* Config.option(Config.String("BEEP_OXLINT_TRACE_FILE")).pipe(
    Effect.mapError((cause) => RepoError.make({ path: "BEEP_OXLINT_TRACE_FILE", message: cause.message }))
  )
  if (O.isNone(tracePath)) return O.none()
  const traceMutex = yield* Semaphore.make(1)
  const writeTrace: TraceWriter = (event) =>
    traceMutex.withPermits(1)(
      Effect.gen(function* () {
        const atMs = yield* Clock.currentTimeMillis
        yield* UnknownValue.FromJson.encodeUnknownEffect({ atMs, ...event }).pipe(
          Effect.flatMap((encoded) => fs.writeFileString(tracePath.value, `${encoded}\n`, { flag: "a" })),
          Effect.result
        )
      })
    )
  return O.some(writeTrace)
})

const writeTraceIfEnabled = (input: {
  readonly traceWriter: O.Option<TraceWriter>
  readonly event: R.ReadonlyRecord<string, unknown>
}): Effect.Effect<void> =>
  O.match(input.traceWriter, {
    onNone: () => Effect.void,
    onSome: (write) => write(input.event)
  })

const serializeRefreshTrace = (result: BoundaryRefreshResult): R.ReadonlyRecord<string, unknown> =>
  BoundaryRefreshResult.match(result, {
    IgnoredPath: ({ path }) => ({ event: "RefreshIgnored", path }),
    SkippedUnreadable: ({ path, reason }) => ({ event: "RefreshUnreadable", path, reason }),
    ManifestUnchanged: ({ path }) => ({ event: "RefreshUnchangedManifest", path }),
    ConfigUnchanged: ({ path, outcome }) => ({
      event: "RefreshConfigUnchanged",
      triggerPath: path,
      deniedCount: outcome.deniedCount,
      elapsedMs: Duration.toMillis(outcome.elapsed)
    }),
    ConfigUpdated: ({ path, outcome, notified }) => ({
      event: "RefreshConfigWritten",
      triggerPath: path,
      tag: outcomeTag(outcome),
      deniedCount: outcome.deniedCount,
      notifiedLsp: notified,
      elapsedMs: Duration.toMillis(outcome.elapsed)
    })
  })

const forwardClientStdin = Effect.fn("BoundaryOverrides.forwardClientStdin")(function* (input: {
  readonly clientStdin: Stream.Stream<Uint8Array, PlatformError.PlatformError>
  readonly stdinQueue: Queue.Queue<Uint8Array, Cause.Done>
  readonly stdinMutex: Semaphore.Semaphore
  readonly controller: BoundaryRefreshController
  readonly traceWriter: O.Option<TraceWriter>
}): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo> {
  const bufferRef = yield* Ref.make<Uint8Array>(emptyBytes)

  const handleFrame = Effect.fn("BoundaryOverrides.forwardClientStdin.handleFrame")(function* (
    frame: Uint8Array
  ): Effect.fn.Return<void, RepoError, Repo> {
    yield* input.stdinMutex.withPermits(1)(Queue.offer(input.stdinQueue, frame))
    const triggerUris = extractTriggerUrisFromLspFrame(frame)
    yield* Effect.forEach(
      triggerUris,
      Effect.fnUntraced(function* (uri): Effect.fn.Return<void, RepoError, Repo> {
        yield* writeTraceIfEnabled({ traceWriter: input.traceWriter, event: { event: "ClientManifestTrigger", uri } })
        yield* input.controller.handlePathChange(uri)
      }),
      { concurrency: 1, discard: true }
    )
  })

  const drainStdin = input.clientStdin.pipe(
    Stream.runForEach(
      Effect.fnUntraced(function* (chunk): Effect.fn.Return<void, RepoError, Repo> {
        const previous = yield* Ref.get(bufferRef)
        const { frames, rest } = extractLspFrames(Bytes.concat([previous, chunk]))
        yield* Ref.set(bufferRef, rest)
        yield* Effect.forEach(frames, handleFrame, { concurrency: 1, discard: true })
      })
    )
  )

  yield* drainStdin.pipe(
    Effect.ensuring(
      Effect.gen(function* () {
        const remaining = yield* Ref.get(bufferRef)
        if (remaining.byteLength > 0) {
          yield* input.stdinMutex.withPermits(1)(Queue.offer(input.stdinQueue, remaining))
        }
        yield* Queue.end(input.stdinQueue)
      })
    )
  )
})

const traceServerChunk = Effect.fn("BoundaryOverrides.traceServerChunk")(function* (input: {
  readonly chunk: Uint8Array
  readonly traceBufferRef: Ref.Ref<Uint8Array>
  readonly writeTrace: TraceWriter
}): Effect.fn.Return<void> {
  const previous = yield* Ref.get(input.traceBufferRef)
  const { frames, rest } = extractLspFrames(Bytes.concat([previous, input.chunk]))
  yield* Ref.set(input.traceBufferRef, rest)
  yield* Effect.forEach(
    frames,
    (frame) =>
      O.match(summarizeServerLspFrame(frame), {
        onNone: () => Effect.void,
        onSome: ({ kind, detail }) => input.writeTrace({ event: kind, ...detail })
      }),
    { concurrency: 1, discard: true }
  )
})

const forwardServerStdout = Effect.fn("BoundaryOverrides.forwardServerStdout")(function* (input: {
  readonly serverStdout: Stream.Stream<Uint8Array, PlatformError.PlatformError>
  readonly stdio: Stdio.Stdio
  readonly traceWriter: O.Option<TraceWriter>
}): Effect.fn.Return<void, PlatformError.PlatformError> {
  if (O.isNone(input.traceWriter)) {
    yield* Stream.run(input.serverStdout, input.stdio.stdout({ endOnDone: false }))
    return
  }
  const writeTrace = input.traceWriter.value
  const traceBufferRef = yield* Ref.make<Uint8Array>(emptyBytes)
  yield* input.serverStdout.pipe(
    Stream.tap((chunk) => traceServerChunk({ chunk, traceBufferRef, writeTrace })),
    Stream.run(input.stdio.stdout({ endOnDone: false }))
  )
})

const runOxlintLspSession = Effect.fn("BoundaryOverrides.runOxlintLspSession")(function* (input: {
  readonly binary: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  RepoError | ToolFailed | PlatformError.PlatformError,
  Repo | FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner | Stdio.Stdio
> {
  const repo = yield* Repo
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const stdio = yield* Stdio.Stdio
  const traceWriter = yield* makeTraceWriter()

  const initialSync = yield* syncCatalogDomainBoundaryOverrides()
  yield* writeTraceIfEnabled({
    traceWriter,
    event: {
      event: "InitialSync",
      tag: outcomeTag(initialSync),
      file: initialSync.file,
      deniedCount: initialSync.deniedCount,
      elapsedMs: Duration.toMillis(initialSync.elapsed)
    }
  })

  const stdinQueue = yield* Queue.unbounded<Uint8Array, Cause.Done>()
  const stdinMutex = yield* Semaphore.make(1)
  const controller = yield* makeBoundaryRefreshController({
    onConfigChanged: (change) =>
      stdinMutex
        .withPermits(1)(Queue.offer(stdinQueue, encodeLspMessage(didChangeWatchedFilesPayload(change))))
        .pipe(
          Effect.andThen(
            writeTraceIfEnabled({
              traceWriter,
              event: {
                event: "LspConfigChangeSent",
                file: change.file,
                uri: change.uri,
                created: change.created,
                deniedCount: change.deniedCount
              }
            })
          )
        ),
    onTrace: (result) => writeTraceIfEnabled({ traceWriter, event: serializeRefreshTrace(result) })
  })

  const exitCode = yield* Effect.scoped(
    Effect.gen(function* () {
      const handle = yield* spawner.spawn(
        ChildProcess.make(input.binary, input.args, {
          cwd: repo.cwd,
          stdin: Stream.fromQueue(stdinQueue),
          stdout: "pipe",
          stderr: "inherit",
          extendEnv: true
        })
      )
      yield* runWatchLoopWithController(controller).pipe(Effect.result, Effect.asVoid, Effect.forkScoped)
      yield* forwardClientStdin({
        clientStdin: stdio.stdin,
        stdinQueue,
        stdinMutex,
        controller,
        traceWriter
      }).pipe(Effect.result, Effect.asVoid, Effect.forkScoped)
      const stdoutFiber = yield* forwardServerStdout({
        serverStdout: handle.stdout,
        stdio,
        traceWriter
      }).pipe(Effect.forkScoped)
      const code = yield* handle.exitCode
      yield* Fiber.join(stdoutFiber)
      return Number(code)
    })
  )

  if (exitCode !== 0) {
    return yield* ToolFailed.make({ tool: "oxlint", code: exitCode })
  }
})

/**
 * Runs the repository's native `oxlint` binary directly or in wrapped LSP mode with live boundary-override refresh.
 *
 * @category programs
 */
export const runOxlintWithBoundaryRefresh = Effect.fn("BoundaryOverrides.runOxlintWithBoundaryRefresh")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<
  void,
  RepoError | ToolFailed | PlatformError.PlatformError,
  Repo | FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner | Stdio.Stdio
> {
  const repo = yield* Repo
  const binary = repo.join(repo.root, "node_modules", ".bin", "oxlint")
  if (A.contains(args, "--lsp")) {
    yield* runOxlintLspSession({ binary, args })
    return
  }
  yield* runOxlintDirect({ binary, args })
})
