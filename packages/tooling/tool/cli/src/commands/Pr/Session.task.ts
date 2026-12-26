/**
 * Which session is running the command, as the footer names it: the owning session, and the helper thread that does its work.
 *
 * **Details**
 *
 * A sub-agent's shell inherits its parent's `T3CODE_THREAD_ID`, `CLAUDE_CODE_SESSION_ID` and `CLAUDE_PID` (read on
 * this workstation), so those name the owning session; a T3 thread with a parent is walked up to its root, whose id
 * and title are used, and a Codex thread is walked up its spawn chain. The thread the walk started from is kept beside
 * the root as the helper, with its own title, so a message about the work can reach the thread that does it. A walk
 * that stops halfway keeps what it read: the parent it could not look up is named as the root, without a title. When
 * not even the first thread could be read, its own id stands alone, and T3's ids tell a reader whether it is a helper's.
 *
 * Detection is total: every lookup is bounded in time, and one that fails or takes too long leaves its part out
 * ("untitled", `unknown`) with a sentence naming it. It never fails the command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { readerOf } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Harness, NamedSlug, SessionFacts, SessionHelper, SessionKey, Title } from "./Provenance.schema.ts"
import { SessionSources, t3Lookup } from "./SessionSources.service.ts"
import type { LookupFailed, T3Thread } from "./Sources.schema.ts"

/**
 * How long one source may take: the T3 CLI starts in about a second, and a sub-agent's thread needs two calls.
 *
 * @category constants
 */
export const LOOKUP_BUDGET = Duration.seconds(3)

/** The furthest a T3 thread is walked up to find its root. */
const T3_DEPTH = 8

/** What detection found, and what it could not read, one sentence each. */
class Detected extends S.Opaque<Detected, { readonly brand: unique symbol }>()(
  S.Struct({
    facts: SessionFacts,
    titles: S.Boolean.pipe(S.annotateKey({ description: "Whether this clone publishes session titles" })),
    notes: S.Array(S.String).pipe(S.annotateKey({ description: "Session lookup diagnostics in reporting order" }))
  }).pipe(
    $I.annotate("Detected", {
      description: "The detected session facts, title setting and lookup diagnostics"
    })
  )
) {}

/**
 * The detected session facts, title setting and lookup diagnostics
 *
 * @category models
 */
export type { Detected }

/** One source's part: what it found and what it says. */
interface Part<A> {
  readonly found: A
  readonly notes: ReadonlyArray<string>
}

const variable: {
  <A>(schema: S.Codec<A, string>): (name: string) => Effect.Effect<O.Option<A>, never, never>
  <A>(name: string, schema: S.Codec<A, string>): Effect.Effect<O.Option<A>, never, never>
} = dual(2, <A>(name: string, schema: S.Codec<A, string>): Effect.Effect<O.Option<A>, never, never> =>
  Config.option(Config.schema(schema, name)).pipe(Effect.orElseSucceed(() => O.none<A>()))
)

/**
 * A lookup bounded by {@link LOOKUP_BUDGET} that never fails: its answer, or `empty` and a sentence saying what
 * happened and what the line shows instead.
 */
const bounded: {
  <A>(empty: A, instead: string): <R>(lookup: Effect.Effect<A, LookupFailed, R>) => Effect.Effect<Part<A>, never, R>
  <A, R>(lookup: Effect.Effect<A, LookupFailed, R>, empty: A, instead: string): Effect.Effect<Part<A>, never, R>
} = dual(
  3,
  <A, R>(lookup: Effect.Effect<A, LookupFailed, R>, empty: A, instead: string): Effect.Effect<Part<A>, never, R> =>
    lookup.pipe(
      Effect.timeoutOption(LOOKUP_BUDGET),
      Effect.map(
        O.match({
          onNone: (): Part<A> => ({
            found: empty,
            notes: [`provenance: ${instead}: the lookup took longer than ${Duration.format(LOOKUP_BUDGET)}`]
          }),
          onSome: (found): Part<A> => ({ found, notes: [] })
        })
      ),
      Effect.catch((failure) =>
        Effect.succeed<Part<A>>({
          found: empty,
          notes: [`provenance: ${instead}: ${failure.lookup} failed (${diagnosticPath({ text: failure.reason })})`]
        })
      )
    )
)

/**
 * Walks from `threadId` up its chain of parents, and adds each thread to `seen` as it is read, so a walk that fails or
 * runs out of time leaves what it had. Its answer is that it reached the root.
 */
const threadChain = Effect.fn("Session.threadChain")(function* (lookup: {
  readonly cli: string
  readonly threadId: string
  readonly seen: Ref.Ref<ReadonlyArray<T3Thread>>
}): Effect.fn.Return<boolean, LookupFailed, SessionSources> {
  const sources = yield* SessionSources
  const own = yield* sources.t3Thread(t3Lookup({ cli: lookup.cli, threadId: lookup.threadId }))
  const seen = yield* Ref.updateAndGet(lookup.seen, A.append(own))
  if (O.isNone(own.parentThreadId) || A.length(seen) > T3_DEPTH) return true
  return yield* threadChain({ ...lookup, threadId: own.parentThreadId.value })
})

interface T3Found {
  readonly threadId: O.Option<SessionKey>
  readonly title: O.Option<Title>
  readonly model: O.Option<NamedSlug>
  readonly helper: O.Option<SessionHelper>
}

const noThread: T3Found = { threadId: O.none(), title: O.none(), model: O.none(), helper: O.none() }

/** The thread a walk started from, as the helper of the root it found; the root itself has none. */
const helperOf = (walk: { readonly own: T3Thread; readonly rootId: string }): O.Option<SessionHelper> =>
  SessionKey.decodeOption(walk.own.threadId).pipe(
    O.filter((threadId) => threadId !== walk.rootId),
    O.map((threadId) => SessionHelper.make({ threadId, title: O.flatMap(walk.own.title, Title.decodeOption) }))
  )

/** A helper as this clone publishes it: without its title where titles are off. */
const helperShown = (shown: { readonly helper: O.Option<SessionHelper>; readonly titles: boolean }) =>
  shown.titles
    ? shown.helper
    : O.map(shown.helper, (helper) => SessionHelper.make({ threadId: helper.threadId, title: O.none() }))

/**
 * The T3 thread: the root's id, title and model and the helper. A walk that stopped halfway gives the highest parent it
 * knows, without a title or model, and one that read nothing the variable's id alone.
 */
const t3Part = Effect.fn("Session.t3Part")(function* (
  variables: Variables
): Effect.fn.Return<Part<T3Found>, never, SessionSources> {
  if (O.isNone(variables.t3ThreadId)) return { found: noThread, notes: [] }
  const own: T3Found = { ...noThread, threadId: variables.t3ThreadId }
  if (O.isNone(variables.t3Cli)) {
    return { found: own, notes: ["provenance: the T3 thread's title was not read: T3CODE_CLI_PATH is not set"] }
  }
  const seen = yield* Ref.make<ReadonlyArray<T3Thread>>(A.empty())
  const walked = yield* bounded(
    threadChain({ cli: variables.t3Cli.value, threadId: variables.t3ThreadId.value, seen }),
    false,
    "the T3 thread's title was not read"
  )
  const chain = yield* Ref.get(seen)
  if (!A.isReadonlyArrayNonEmpty(chain)) return { found: own, notes: walked.notes }
  const last = A.lastNonEmpty(chain)
  const root = walked.found ? O.some(last) : O.none<T3Thread>()
  const rootId = O.match(root, {
    onNone: () => O.getOrElse(last.parentThreadId, () => last.threadId),
    onSome: (thread) => thread.threadId
  })
  return {
    found: {
      threadId: O.orElse(SessionKey.decodeOption(rootId), () => own.threadId),
      title: root.pipe(
        O.flatMap((thread) => thread.title),
        O.flatMap(Title.decodeOption)
      ),
      model: root.pipe(
        O.flatMap((thread) => thread.model),
        O.flatMap(NamedSlug.decodeOption)
      ),
      helper: helperOf({ own: A.headNonEmpty(chain), rootId })
    },
    notes: walked.notes
  }
})

interface HarnessFound {
  readonly sessionId: O.Option<SessionKey>
  readonly name: O.Option<Title>
  readonly entrypoint: O.Option<NamedSlug>
  readonly model: O.Option<NamedSlug>
}

const nothing: HarnessFound = { sessionId: O.none(), name: O.none(), entrypoint: O.none(), model: O.none() }

/** Claude Code: the live index's name and entrypoint (when it is this session's), else the title sidecar; the model. */
const claudePart = Effect.fn("Session.claudePart")(function* (
  variables: Variables
): Effect.fn.Return<Part<HarnessFound>, never, SessionSources> {
  if (O.isNone(variables.claudeSessionId)) return { found: nothing, notes: [] }
  const sources = yield* SessionSources
  const id = variables.claudeSessionId.value
  const index = yield* O.match(variables.claudePid, {
    onNone: () =>
      Effect.succeed<Part<O.Option<{ readonly name: O.Option<string>; readonly entrypoint: O.Option<string> }>>>({
        found: O.none(),
        notes: []
      }),
    onSome: (pid) =>
      bounded(
        sources.claudeIndex(pid).pipe(Effect.map(O.filter((found) => found.sessionId === id))),
        O.none(),
        "the Claude session's name was not read from its index"
      )
  })
  const indexName = O.flatMap(index.found, (found) => found.name)
  const sidecar =
    O.isSome(indexName) || !variables.titles
      ? { found: O.none<string>(), notes: A.empty<string>() }
      : yield* bounded(sources.claudeTitle(id), O.none(), "the Claude session's title was not read")
  const model = yield* bounded(sources.claudeModel(id), O.none(), "the Claude session's model was not read")
  return {
    found: {
      sessionId: SessionKey.decodeOption(id),
      name: indexName.pipe(
        O.orElse(() => sidecar.found),
        O.flatMap(Title.decodeOption)
      ),
      entrypoint: variables.claudeEntrypoint.pipe(
        O.orElse(() => O.flatMap(index.found, (found) => found.entrypoint)),
        O.flatMap(NamedSlug.decodeOption)
      ),
      model: O.flatMap(model.found, NamedSlug.decodeOption)
    },
    notes: [...index.notes, ...sidecar.notes, ...model.notes]
  }
})

/**
 * How a Codex thread was started, as its row says. The row's word is read as any string and asked with this kit, so a
 * word Codex adds later names no entrypoint instead of refusing the row.
 */
// literal-case: Codex's thread sources
const CodexSource = LiteralKit(["cli", "exec", "vscode"]).pipe(
  withStatics((schema) => ({
    /** The entrypoint each way of starting Codex is named by in a footer. */
    codexEntrypoint: schema.match({
      cli: () => "codex-tui",
      exec: () => "codex-exec",
      vscode: () => "codex-app"
    })
  }))
)

/** Codex: the root thread of the spawn chain, its `name` (never its `title`), its model, how it was started. */
const codexPart = Effect.fn("Session.codexPart")(function* (
  variables: Variables
): Effect.fn.Return<Part<HarnessFound>, never, SessionSources> {
  if (O.isNone(variables.codexThreadId)) return { found: nothing, notes: [] }
  const sources = yield* SessionSources
  const id = variables.codexThreadId.value
  const root = yield* bounded(sources.codexRoot(id), O.none(), "the Codex thread's name was not read")
  const rootId = O.match(root.found, { onNone: () => id, onSome: (row) => row.id })
  const named = O.flatMap(root.found, (row) => row.name)
  const indexed =
    O.isSome(named) || !variables.titles
      ? { found: O.none<string>(), notes: A.empty<string>() }
      : yield* bounded(sources.codexIndexName(rootId), O.none(), "the Codex thread's name was not read from its index")
  return {
    found: {
      sessionId: SessionKey.decodeOption(rootId),
      name: named.pipe(
        O.orElse(() => indexed.found),
        O.flatMap(Title.decodeOption)
      ),
      entrypoint: root.found.pipe(
        O.flatMap((row) => row.source),
        O.filter(CodexSource.is),
        O.map(CodexSource.codexEntrypoint),
        O.flatMap(NamedSlug.decodeOption)
      ),
      model: root.found.pipe(
        O.flatMap((row) => row.model),
        O.flatMap(NamedSlug.decodeOption)
      )
    },
    notes: [...root.notes, ...indexed.notes]
  }
})

/** The session's variables, each decoded; one that is missing or malformed is none. */
interface Variables {
  readonly t3ThreadId: O.Option<SessionKey>
  readonly t3Cli: O.Option<string>
  readonly claudeSessionId: O.Option<SessionKey>
  readonly claudePid: O.Option<number>
  readonly claudeEntrypoint: O.Option<string>
  readonly codexThreadId: O.Option<SessionKey>
  /** Whether titles may be read: false when the clone publishes none, so no title lookup is made. */
  readonly titles: boolean
}

const variables: Effect.Effect<Omit<Variables, "titles">> = Effect.all(
  {
    t3ThreadId: variable("T3CODE_THREAD_ID", SessionKey),
    t3Cli: variable("T3CODE_CLI_PATH", S.NonEmptyString),
    claudeSessionId: variable("CLAUDE_CODE_SESSION_ID", SessionKey),
    claudePid: variable("CLAUDE_PID", S.FiniteFromString.pipe(S.decodeTo(S.Int))),
    claudeEntrypoint: variable("CLAUDE_CODE_ENTRYPOINT", S.NonEmptyString),
    codexThreadId: variable("CODEX_THREAD_ID", SessionKey)
  },
  { concurrency: 1 }
)

/** Which harness runs the session: Codex when its thread is set (it wins inside Claude Code), else Claude Code. */
const harnessOf = (found: Omit<Variables, "titles">): Harness =>
  O.isSome(found.codexThreadId)
    ? Harness.Enum.Codex
    : O.isSome(found.claudeSessionId)
      ? Harness.Enum.ClaudeCode
      : Harness.Enum.Unknown

/**
 * The session running the command, as the footer names it, with a sentence for each lookup that failed. Never fails.
 *
 * @category detection
 */
// Whether the footer names the session's titles, as `beep.provenance.titles` says: anything but "off" is on.
const TitlesOn = S.String.pipe(
  S.decodeTo(S.Boolean, {
    decode: SchemaGetter.transform((value: string) => Str.toLowerCase(value) !== "off"),
    encode: SchemaGetter.transform((on: boolean) => (on ? "on" : "off"))
  })
)
const readTitlesOn = readerOf({ codec: TitlesOn, name: "TitlesOn" })

/**
 * How the session was started: `t3-code` under a T3 thread when its harness said nothing or is Codex (T3 runs Codex
 * in its own app server, which names itself), else what the harness said, or none.
 */
const entrypointOf = (found: {
  readonly said: O.Option<NamedSlug>
  readonly threadId: O.Option<SessionKey>
  readonly harness: Harness
}): O.Option<NamedSlug> =>
  O.isSome(found.threadId) && (O.isNone(found.said) || Harness.is.Codex(found.harness)) ? O.some("t3-code") : found.said

/**
 * Resolve the active agent session from the available workstation session sources.
 *
 * @category programs
 */
export const detectSession: Effect.Effect<Detected, never, SessionSources> = Effect.gen(function* () {
  const sources = yield* SessionSources
  const read = yield* variables
  const harness = harnessOf(read)
  const setting = yield* bounded(sources.titlesSetting, O.none(), "git config beep.provenance.titles was not read")
  const titles = O.isNone(setting.found) || (yield* readTitlesOn(setting.found.value))
  const found: Variables = { ...read, titles }
  const [t3, own] = yield* Effect.all(
    [
      t3Part(found),
      Harness.match(harness, {
        Codex: () => codexPart(found),
        ClaudeCode: () => claudePart(found),
        Unknown: () => Effect.succeed<Part<HarnessFound>>({ found: nothing, notes: [] })
      })
    ],
    { concurrency: "unbounded" }
  )
  const threadTitle = titles ? t3.found.title : O.none<Title>()
  const sessionName = titles ? own.found.name : O.none<Title>()
  const facts = SessionFacts.make({
    threadId: t3.found.threadId,
    sessionId: own.found.sessionId,
    threadTitle,
    helper: helperShown({ helper: t3.found.helper, titles }),
    sessionName,
    harness,
    entrypoint: entrypointOf({ said: own.found.entrypoint, threadId: t3.found.threadId, harness }),
    model: O.orElse(own.found.model, () => t3.found.model)
  })
  const untitled =
    titles && O.isNone(threadTitle) && O.isNone(sessionName)
      ? ['provenance: no title was found for this session: its line reads "untitled" until a later stamp finds one']
      : []
  return Detected.make({ facts, titles, notes: [...setting.notes, ...t3.notes, ...own.notes, ...untitled] })
}).pipe(Effect.withSpan("Session.detectSession"))
