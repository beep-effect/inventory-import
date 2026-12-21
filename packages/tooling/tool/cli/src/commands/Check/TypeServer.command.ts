/**
 * The user manager holds the singleton and enforces the memory limit outside the compiler.
 *
 * @packageDocumentation
 */

import * as Net from "node:net"
import * as Process from "node:process"
import * as Util from "node:util"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ts } from "ts-morph"

import { RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { FileDiagnostic, TypeCheckAnswer, TypeCheckQuestion, TypeReply } from "./TypeCheck.schema.ts"
import type { TypeCheckShape } from "./TypeCheck.service.ts"
import { TypeCheck } from "./TypeCheck.service.ts"
import { typeSocket } from "./TypeSocket.task.ts"

const unknownFile = TypeCheckAnswer.cases.Unanswered.make({ reason: "UnknownFile" })
const changed = TypeCheckAnswer.cases.ContentChanged.make({})

const readConfig = (config: string) => {
  if (!ts.sys.fileExists(config)) return undefined
  return ts.getParsedCommandLineOfConfigFile(
    config,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: () => undefined
    }
  )
}

const configFor = (input: { readonly path: Path.Path; readonly root: string; readonly file: string }) => {
  let dir = input.path.dirname(input.file)
  while (dir === input.root || Str.startsWith(`${input.root}/`)(dir)) {
    for (const name of ["tsconfig.test.json", "tsconfig.json"]) {
      const config = input.path.join(dir, name)
      const parsed = readConfig(config)
      if (P.isNotUndefined(parsed) && A.contains(parsed.fileNames, input.file)) return { config, parsed }
    }
    dir = input.path.dirname(dir)
  }
  return undefined
}

const physicalSource = (input: { readonly root: string; readonly file: string }): boolean =>
  /\.tsx?$/.test(input.file) &&
  Str.startsWith(`${input.root}/`)(input.file) &&
  ts.sys.realpath?.(input.file) === input.file

const diagnostic = (entry: ts.Diagnostic): O.Option<FileDiagnostic> => {
  if (entry.category !== ts.DiagnosticCategory.Error || P.isUndefined(entry.file) || P.isUndefined(entry.start))
    return O.none()
  const place = entry.file.getLineAndCharacterOfPosition(entry.start)
  return O.some(
    FileDiagnostic.make({
      line: place.line + 1,
      column: place.character + 1,
      code: entry.code,
      message: ts.flattenDiagnosticMessageText(entry.messageText, "\n")
    })
  )
}

const answerFor = ({
  program,
  source
}: {
  readonly program: ts.Program
  readonly source: ts.SourceFile
}): TypeCheckAnswer => {
  const errors = A.filterMap(
    [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)],
    Filter.fromPredicateOption(diagnostic)
  )
  return A.isReadonlyArrayNonEmpty(errors)
    ? TypeCheckAnswer.cases.Errors.make({ diagnostics: errors })
    : TypeCheckAnswer.cases.Clean.make({})
}

const projectReader = (input: {
  readonly path: Path.Path
  readonly root: string
  readonly parsed: ts.ParsedCommandLine
}) => {
  const { root, parsed } = input
  const lib = input.path.join(root, "node_modules/@typescript", `typescript-${Process.platform}-${Process.arch}`, "lib")
  if (!ts.sys.fileExists(input.path.join(lib, "lib.esnext.d.ts"))) return undefined
  return ts.createLanguageService({
    ...ts.sys,
    getCurrentDirectory: () => root,
    useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
    getCompilationSettings: () => parsed.options,
    getScriptFileNames: () => parsed.fileNames,
    getDefaultLibFileName: (options) => input.path.join(lib, ts.getDefaultLibFileName(options)),
    getScriptVersion: (path) => {
      const modified = ts.sys.getModifiedTime?.(path)
      return P.isUndefined(modified) ? "missing" : `${modified.getTime()}/${ts.sys.getFileSize?.(path)}`
    },
    getScriptSnapshot: (path) => {
      const text = ts.sys.readFile(path)
      return P.isUndefined(text) ? undefined : ts.ScriptSnapshot.fromString(text)
    }
  })
}

/**
 * Keep only the latest physical project. A different checkout or configuration replaces it.
 *
 * @category constructors
 */
export const makeChecker = Effect.fn("TypeCheck.makeChecker")(function* (): Effect.fn.Return<
  TypeCheckShape,
  never,
  Path.Path | FileSystem.FileSystem | Digest.Digest
> {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const digest = yield* Digest.Digest
  let previous:
    | { readonly config: string; readonly parsed: ts.ParsedCommandLine; readonly service: ts.LanguageService }
    | undefined
  const programFor = (input: { readonly root: string; readonly file: string }) => {
    const project = configFor({ ...input, path })
    if (P.isUndefined(project)) return undefined
    const { config, parsed } = project
    if (
      previous?.config !== config ||
      !Util.isDeepStrictEqual(previous.parsed.options, parsed.options) ||
      !Util.isDeepStrictEqual(previous.parsed.fileNames, parsed.fileNames)
    ) {
      previous?.service.dispose()
      previous = undefined
      const service = projectReader({ path, root: input.root, parsed })
      if (P.isUndefined(service)) return undefined
      previous = { config, parsed, service }
    }
    return previous.service.getProgram()
  }
  const ask = Effect.fn("TypeCheck.ask")(
    function* (question: TypeCheckQuestion): Effect.fn.Return<TypeCheckAnswer, PlatformError.PlatformError> {
      const { root } = question
      const file = path.resolve(root, question.file)
      if (!physicalSource({ root, file })) return unknownFile
      const bytes = yield* fs.readFile(file)
      const hash = yield* digest.digestHex(Digest.sha256, bytes)
      if (hash !== question.sha256) return changed
      const program = programFor({ root, file })
      if (P.isUndefined(program)) return unknownFile
      const source = program.getSourceFile(file)
      if (P.isUndefined(source) || source.text !== new TextDecoder("utf-8", { fatal: true }).decode(bytes))
        return changed
      const answer = answerFor({ program, source })
      const current = yield* fs.readFile(file)
      const latest = yield* digest.digestHex(Digest.sha256, current)
      return latest === hash ? answer : changed
    },
    Effect.catchCause(() => Effect.succeed(unknownFile))
  )
  return TypeCheck.of({ ask })
})

const failure = () =>
  RepoError.make({ path: "check type-server", message: "Use the capped inventory-type-check user service." })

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
  FileSystem.FileSystem | Path.Path | Digest.Digest
> {
  const fs = yield* FileSystem.FileSystem
  const membership = yield* fs.readFileString("/proc/self/cgroup").pipe(Effect.mapError(failure))
  const group = Str.replace(/^0::/, "")(Str.trim(membership))
  if (!Str.endsWith("/inventory-type-check.service")(group)) return yield* failure()
  const limit = yield* fs.readFileString(`/sys/fs/cgroup${group}/memory.max`).pipe(Effect.mapError(failure))
  if (Str.trim(limit) !== "2147483648") return yield* failure()
  const checker = yield* makeChecker()
  return yield* serve(checker)
})

/**
 * Run the shared compiler inside its memory-limited user service.
 *
 * @category programs
 */
export const typeServerCommand = Command.make("type-server", {}, () => runServer()).pipe(
  Command.withDescription("Answer single-file edit questions inside the capped inventory-type-check user service"),
  example({ does: "Listens on the private user socket until the service stops" })
)
