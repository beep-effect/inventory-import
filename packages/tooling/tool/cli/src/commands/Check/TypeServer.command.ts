/**
 * The user manager holds the singleton and enforces the memory limit outside the compiler.
 *
 * @packageDocumentation
 */

import * as Net from "node:net"

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as ScopedRef from "effect/ScopedRef"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Diagnostic } from "tsrs/async"
import { API, DiagnosticCategory } from "tsrs/async"

import { RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { FileDiagnostic, TypeCheckAnswer, TypeCheckQuestion, TypeReply } from "./TypeCheck.schema.ts"
import type { TypeCheckShape } from "./TypeCheck.service.ts"
import { TypeCheck } from "./TypeCheck.service.ts"
import { typeSocket } from "./TypeSocket.task.ts"

const unknownFile = TypeCheckAnswer.cases.Unanswered.make({ reason: "UnknownFile" })
const timedOut = TypeCheckAnswer.cases.Unanswered.make({ reason: "TimedOut" })
const changed = TypeCheckAnswer.cases.ContentChanged.make({})

interface ProjectFile {
  readonly api: API
  readonly path: Path.Path
  readonly root: string
  readonly file: string
}

const referencePath = ({ path, target }: { readonly path: Path.Path; readonly target: string }): string =>
  Str.endsWith(".json")(target) ? target : path.join(target, "tsconfig.json")

const referencedProject = Effect.fnUntraced(function* (
  input: ProjectFile & { readonly references: ReadonlyArray<{ readonly path: string }> }
): Effect.fn.Return<string | undefined, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  // A solution can delegate browser and worker files to separate projects.
  for (const reference of input.references) {
    const target = referencePath({ path: input.path, target: reference.path })
    if (!Str.startsWith(`${input.root}/`)(target) || !(yield* fs.exists(target))) continue
    const child = yield* Effect.promise(() => input.api.parseConfigFile(target))
    if (A.contains(child.fileNames, input.file)) return target
  }
  return undefined
})

const projectAt = Effect.fnUntraced(function* (
  input: ProjectFile & { readonly config: string }
): Effect.fn.Return<string | undefined, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const { config } = input
  if (!(yield* fs.exists(config))) return undefined
  const parsed = yield* Effect.promise(() => input.api.parseConfigFile(config))
  if (A.contains(parsed.fileNames, input.file)) return config
  return yield* referencedProject({ ...input, references: parsed.projectReferences ?? [] })
})

const configFor = Effect.fnUntraced(function* (
  input: ProjectFile
): Effect.fn.Return<string | undefined, PlatformError.PlatformError, FileSystem.FileSystem> {
  let dir = input.path.dirname(input.file)
  while (dir === input.root || Str.startsWith(`${input.root}/`)(dir)) {
    for (const name of ["tsconfig.test.json", "tsconfig.json"]) {
      const config = input.path.join(dir, name)
      const project = yield* projectAt({ ...input, config })
      if (P.isNotUndefined(project)) return project
    }
    const parent = input.path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return undefined
})

const diagnostic = (entry: Diagnostic): O.Option<FileDiagnostic> => {
  if (entry.category !== DiagnosticCategory.Error || P.isUndefined(entry.startPosition)) return O.none()
  return O.some(
    FileDiagnostic.make({
      line: entry.startPosition.line + 1,
      column: entry.startPosition.character + 1,
      code: entry.code,
      message: entry.text
    })
  )
}

const answerFor = (entries: ReadonlyArray<Diagnostic>): TypeCheckAnswer => {
  const errors = A.filterMap(entries, Filter.fromPredicateOption(diagnostic))
  return A.isReadonlyArrayNonEmpty(errors)
    ? TypeCheckAnswer.cases.Errors.make({ diagnostics: errors })
    : TypeCheckAnswer.cases.Clean.make({})
}

/**
 * How much memory the compiler may keep between two questions.
 *
 * @category models
 */
export interface CompilerMemory {
  /**
   * The bytes in use now.
   */
  readonly used: Effect.Effect<number, RepoError>
  /**
   * The compiler is replaced when an answer leaves more than this in use.
   */
  readonly keepAtMost: number
}

/**
 * A type checker that says when its compiler no longer answers.
 *
 * @category models
 */
export interface Checker extends TypeCheckShape {
  /**
   * Fails once the compiler has kept a question waiting too long. The checker cannot be used after that.
   */
  readonly silent: Effect.Effect<never, RepoError>
}

// The slowest of 731 trial answers took 0.8 seconds, a new compiler's first answer less than 0.6 seconds and the
// slowest of 1,502 recorded edits 2.3 seconds. An edit stops waiting after 3.5 seconds, so this limit only decides
// how long a silent compiler can hold up the questions behind it.
const compilerLimit = Duration.seconds(10)

const silence = () =>
  RepoError.make({
    path: "check type-server",
    message: `The compiler gave no answer within ${Duration.format(compilerLimit)}, so the server stops.`
  })

/**
 * Keep only the latest physical project. A different checkout or configuration replaces it.
 *
 * **Details**
 *
 * The compiler keeps memory from every project it has answered for. When an answer leaves more in use than
 * `memory` allows, a new compiler replaces it before the next question starts. A question asked meanwhile waits.
 * A compiler that failed during a question is replaced the same way.
 *
 * The question, the release of its project and the replacement share one time limit. When it passes, the question
 * is unanswered and `silent` fails.
 *
 * @category constructors
 */
export const makeChecker = Effect.fn("TypeCheck.makeChecker")(function* (
  memory: CompilerMemory
): Effect.fn.Return<Checker, never, Path.Path | FileSystem.FileSystem | Digest.Digest | Scope.Scope> {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const digest = yield* Digest.Digest
  const silent = yield* Deferred.make<never, RepoError>()
  // The client starts its process at its first request, so a replacement uses no memory while the old one closes.
  const openCompiler = Effect.acquireRelease(
    Effect.sync(() => new API()),
    Effect.fnUntraced(function* (client): Effect.fn.Return<void> {
      const closing = yield* Effect.promise(() => client.close()).pipe(
        Effect.ignoreCause({ log: true }),
        Effect.forkDetach
      )
      // Closing asks the compiler to release its projects, which a silent one never does.
      if (!(yield* Deferred.isDone(silent))) yield* Fiber.join(closing)
    })
  )
  const compiler = yield* ScopedRef.fromAcquire(openCompiler)
  const lock = yield* Semaphore.make(1)
  let previous: string | undefined
  const inspectProject = Effect.fnUntraced(function* (input: {
    readonly config: string
    readonly file: string
    readonly bytes: Uint8Array
    readonly hash: string
  }): Effect.fn.Return<TypeCheckAnswer, PlatformError.PlatformError, Scope.Scope> {
    const { config, file, bytes, hash } = input
    const api = yield* ScopedRef.get(compiler)
    // Other sessions can change any dependency between edits. Refresh the whole project before answering.
    const closeProjects = P.isNotUndefined(previous) && previous !== config ? [previous] : []
    const snapshot = yield* Effect.acquireRelease(
      Effect.promise(() =>
        api.createSnapshot({ openProjects: [config], closeProjects, fileNotifications: { invalidateAll: true } })
      ),
      (current) => Effect.promise(() => current.dispose())
    )
    previous = config
    const project = snapshot.getConfiguredProject(config)
    if (P.isUndefined(project)) return unknownFile
    const { program } = project
    const source = yield* Effect.promise(() => program.getSourceFile(file))
    if (P.isUndefined(source)) return unknownFile
    if (source.text !== new TextDecoder("utf-8", { fatal: true }).decode(bytes)) return changed
    const syntax = yield* Effect.promise(() => program.getSyntacticDiagnostics(file))
    const semantic = yield* Effect.promise(() => program.getSemanticDiagnostics(file))
    const current = yield* fs.readFile(file)
    const latest = yield* digest.digestHex(Digest.sha256, current)
    return latest === hash ? answerFor([...syntax, ...semantic]) : changed
  })
  const check = Effect.fnUntraced(function* (
    question: TypeCheckQuestion
  ): Effect.fn.Return<TypeCheckAnswer, PlatformError.PlatformError, FileSystem.FileSystem | Scope.Scope> {
    const { root } = question
    const file = path.resolve(root, question.file)
    if (!/\.tsx?$/.test(file) || !Str.startsWith(`${root}/`)(file) || (yield* fs.realPath(file)) !== file)
      return unknownFile
    const bytes = yield* fs.readFile(file)
    const hash = yield* digest.digestHex(Digest.sha256, bytes)
    if (hash !== question.sha256) return changed
    const api = yield* ScopedRef.get(compiler)
    const config = yield* configFor({ api, path, root, file })
    if (P.isUndefined(config)) return unknownFile
    return yield* inspectProject({ config, file, bytes, hash })
  })
  const replaceSpentCompiler = Effect.fnUntraced(
    function* (answered: Exit.Exit<TypeCheckAnswer, PlatformError.PlatformError>): Effect.fn.Return<void, RepoError> {
      // A compiler whose process ended refuses every later question.
      const failed = Exit.hasDies(answered)
      const used = yield* memory.used
      if (!failed && used <= memory.keepAtMost) return
      previous = undefined
      yield* ScopedRef.set(compiler, openCompiler)
      yield* Effect.logInfo(`Replaced the compiler ${failed ? "after it failed" : `at ${used} bytes in use`}.`)
    },
    // The question already has its answer, which a failure here must not take away.
    Effect.ignoreCause({ log: true })
  )
  const answer = (question: TypeCheckQuestion) =>
    check(question).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.scoped,
      Effect.exit,
      Effect.tap(replaceSpentCompiler),
      Effect.map((answered) => (Exit.isSuccess(answered) ? answered.value : unknownFile))
    )
  const ask = Effect.fn("TypeCheck.ask")(function* (question: TypeCheckQuestion): Effect.fn.Return<TypeCheckAnswer> {
    // The release of a project cannot be interrupted, so the limit stops waiting for it instead.
    const answering = yield* Effect.forkDetach(answer(question))
    const answered = yield* Fiber.join(answering).pipe(Effect.timeoutOption(compilerLimit))
    if (O.isSome(answered)) return answered.value
    yield* Deferred.fail(silent, silence())
    return timedOut
  }, lock.withPermits(1))
  return { ...TypeCheck.of({ ask }), silent: Deferred.await(silent) }
})

const failure = () =>
  RepoError.make({ path: "check type-server", message: "Use the capped inventory-type-check user service." })

// One question can briefly need about 0.5 GiB more than it keeps, and the service stops at 2 GiB.
const keptMemory = 1.25 * 1024 ** 3

// The group's total also counts file cache, which the kernel frees by itself.
const anonymousMemory = Effect.fnUntraced(function* (
  group: string
): Effect.fn.Return<number, RepoError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const stat = yield* fs.readFileString(`/sys/fs/cgroup${group}/memory.stat`).pipe(Effect.mapError(failure))
  const bytes = Str.match(/^anon (\d+)$/m)(stat).pipe(O.flatMap(A.get(1)), O.flatMap(Num.parse))
  return yield* Effect.fromOption(bytes).pipe(Effect.mapError(failure))
})

const serve = (checker: TypeCheckShape) =>
  Effect.callback<never, RepoError>((resume) => {
    const server = SecureRandom.uuidV4Unsafe()
    const listener = Net.createServer((client) => {
      let body = ""
      client.setEncoding("utf8")
      client.on("error", () => client.destroy())
      client.setTimeout(5000, () => client.destroy())
      client.on("data", (chunk: string) => {
        body += chunk
        if (body.length > 16384) {
          client.destroy()
          return
        }
        if (!Str.includes("\n")(body)) return
        client.removeAllListeners("data")
        const question = TypeCheckQuestion.FromJson.decodeUnknownOption(body)
        if (O.isNone(question)) {
          client.destroy()
          return
        }
        const reply = checker
          .ask(question.value)
          .pipe(Effect.flatMap((answer) => TypeReply.FromJson.encodeEffect(TypeReply.make({ server, answer }))))
        Effect.runCallback(reply, {
          onExit: (exit) => {
            if (Exit.isSuccess(exit)) client.end(exit.value)
            else client.destroy()
          }
        })
      })
    })
    listener.on("error", () => resume(Effect.fail(failure())))
    listener.listen(typeSocket)
    return Effect.sync(() => {
      listener.close()
    })
  })

const runServer = Effect.fn("TypeCheck.runServer")(function* (): Effect.fn.Return<
  never,
  RepoError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const membership = yield* fs.readFileString("/proc/self/cgroup").pipe(Effect.mapError(failure))
  const group = Str.replace(/^0::/, "")(Str.trim(membership))
  if (!Str.endsWith("/inventory-type-check.service")(group)) return yield* failure()
  const limit = yield* fs.readFileString(`/sys/fs/cgroup${group}/memory.max`).pipe(Effect.mapError(failure))
  if (Str.trim(limit) !== "2147483648") return yield* failure()
  const used = anonymousMemory(group).pipe(Effect.provideService(FileSystem.FileSystem, fs))
  // An unreadable count would leave the compiler growing to the limit, so it refuses the start.
  yield* used
  const checker = yield* makeChecker({ used, keepAtMost: keptMemory })
  // The process ends with this failure, and its service starts a new one.
  return yield* Effect.raceFirst(serve(checker), checker.silent)
})

/**
 * Run the shared compiler inside its memory-limited user service.
 *
 * @category programs
 */
export const typeServerCommand = Command.make("type-server", {}, () => Effect.scoped(runServer())).pipe(
  Command.withDescription("Answer single-file edit questions inside the capped inventory-type-check user service"),
  example({ does: "Listens on the private user socket until the service stops" })
)
