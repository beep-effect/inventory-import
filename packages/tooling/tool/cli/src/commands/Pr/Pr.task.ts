/**
 * `pr open`, `pr body` and `pr footer`: a pull request opened and stamped with its provenance footer, a body
 * replaced with the footer kept, and the footer this session would write, printed (DECISIONS, 2026-11-29, "pull
 * request provenance").
 *
 * **Details**
 *
 * Must not break: nothing here pushes; `pr open` refuses a branch whose head is not on origin, naming the push to
 * run; an open pull request's title and body text are never changed by `pr open`; a stamp with nothing new makes no
 * write; and detection never fails a command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { loopLabel } from "@beep/agent-record-model/LoopProposal"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError, Unencodable } from "../../Cli.errors.ts"
import { readRemoteRefs } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine, readLines, readRepoPath } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { withRolledUpTrailers } from "../Commits/Commits.rules.ts"
import { rollupRange } from "../Commits/Commits.task.ts"
import { GitHub, SWEEP_LABEL, bodyUpdate, newPullRequest } from "./GitHub.service.ts"
import { KeptRef, keptRef } from "./PrHook.schema.ts"
import type { StampContext, TwinState } from "./Provenance.rules.ts"
import { stampContext, twinState } from "./Provenance.rules.ts"
import { merged, packetsOf, renderFooter, stamp } from "./Provenance.rules.ts"
import type { Role } from "./Provenance.schema.ts"
import type { Packet } from "./Provenance.schema.ts"
import { NamedPlace, PrNumber } from "./Provenance.schema.ts"
import { revertedMessage } from "./Reverts.rules.ts"
import { revertedOnto } from "./Reverts.task.ts"
import type { Detected } from "./Session.task.ts"
import { detectSession } from "./Session.task.ts"
import { SessionSources } from "./SessionSources.service.ts"
import type { PullRequest } from "./Sources.schema.ts"

/** git in the repository; its trimmed output, or a `RepoError` naming the step. */
const git = Effect.fn("Pr.git")(function* (call: {
  readonly step: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", call.args, { stdin: "" })
  if (answer.code !== 0) {
    const said = yield* readLine(answer.stderr)
    return yield* RepoError.make({ path: "git", message: `${call.step}: git said ${said}` })
  }
  return yield* readLine(answer.stdout)
})

/** The branch checked out; a detached head is refused. */
const currentBranch = git({ step: "Reading the branch", args: ["symbolic-ref", "--quiet", "--short", "HEAD"] }).pipe(
  Effect.mapError(() =>
    RepoError.make({ path: "HEAD", message: "pr: HEAD is detached. Check out the branch the pull request is for." })
  )
)

/** The clone's name: the folder its git directory sits in, the same for every worktree of it; none when it is not one. */
const workspaceName: Effect.Effect<O.Option<NamedPlace>, RepoError, Repo> = Effect.gen(function* () {
  const repo = yield* Repo
  const common = yield* git({
    step: "Reading the clone",
    args: ["rev-parse", "--path-format=absolute", "--git-common-dir"]
  })
  const clone = yield* readRepoPath(repo.dirname(common))
  return NamedPlace.decodeOption(clone.name)
})

/** The packets the branch's diff against `origin/<base>` touches; none, said, when the diff cannot be read. */
const packetsAgainst = Effect.fn("Pr.packetsAgainst")(function* (
  base: string
): Effect.fn.Return<
  { readonly packets: O.Option<ReadonlyArray<Packet>>; readonly notes: ReadonlyArray<string> },
  never,
  Repo
> {
  const repo = yield* Repo
  const answer = yield* repo
    .run("git", ["diff", "--name-only", `origin/${base}...HEAD`], { stdin: "" })
    .pipe(Effect.option)
  const said = O.filter(answer, (one) => one.code === 0)
  if (O.isNone(said)) {
    return {
      packets: O.none(),
      notes: [`provenance: the diff against origin/${base} was not read: the footer keeps the packets it had`]
    }
  }
  const files = yield* readLines(said.value.stdout)
  return { packets: O.some(packetsOf(files)), notes: A.empty<string>() }
})

const outcomeEvidence = {
  number: PrNumber,
  url: S.URLFromString.pipe(S.annotateKey({ description: "The pull request URL" })),
  twin: twinState.schema,
  notes: S.Array(S.String).pipe(S.annotateKey({ description: "The session and branch diagnostics" }))
}
const existing = {
  ...outcomeEvidence,
  ignored: S.Boolean.pipe(S.annotateKey({ description: "Whether title or body arguments were left unused" }))
}

/** What a command did, with ignored inputs recorded only when an existing PR was opened. */
const PrOutcome = S.TaggedUnion({
  Opened: outcomeEvidence,
  Stamped: existing,
  Current: existing,
  Replaced: outcomeEvidence,
  BodyCurrent: outcomeEvidence
}).pipe(
  $I.annotate("PrOutcome", { description: "The action taken on the pull request and its evidence" }),
  withStatics((schema) => ({
    outcomeSentence: schema.match({
      Opened: ({ number, url }) => `Opened #${number} with its provenance footer: ${url.href}`,
      Replaced: ({ number, url }) => `Replaced the body of #${number}, footer kept: ${url.href}`,
      Stamped: ({ number, url }) => `Stamped the provenance footer of #${number}: ${url.href}`,
      Current: ({ number, url }) =>
        `The provenance footer of #${number} already names this session; nothing written: ${url.href}`,
      BodyCurrent: ({ number, url }) =>
        `The provenance footer of #${number} already names this session; nothing written: ${url.href}`
    })
  }))
)
type PrOutcome = typeof PrOutcome.Type
/**
 * The action taken on the pull request and its evidence
 *
 * @category models
 */
export type { PrOutcome }

/**
 * Distinguishes the actions for consumers of the command result.
 *
 * @category predicates
 */
export const prOutcomeIs = PrOutcome.guards

/**
 * The lines a command prints for what it did, the detection's sentences first.
 *
 * @category formatting
 */
export const outcomeLines = (outcome: PrOutcome): ReadonlyArray<string> => [
  ...outcome.notes,
  ...(outcome.twin === "Unreadable"
    ? ["provenance: the footer's JSON did not decode: it now names this session alone"]
    : []),
  ...(PrOutcome.isAnyOf(["Stamped", "Current"])(outcome) && outcome.ignored
    ? [
        `pr open: #${outcome.number} is already open; its title and body were left as they are (replace the body with \`bun run beep pr body ${outcome.number} --body-file <file.md>\`)`
      ]
    : []),
  PrOutcome.outcomeSentence(outcome)
]
/** The context of a stamp: the session, the clone, the packets of the diff against `base`, and now. */
const contextFor = Effect.fn("Pr.contextFor")(function* (target: {
  readonly pr: O.Option<PrNumber>
  readonly branch: string
  readonly base: string
  readonly role: Role
}): Effect.fn.Return<
  { readonly context: StampContext; readonly notes: ReadonlyArray<string> },
  RepoError,
  Repo | SessionSources
> {
  const detected: Detected = yield* detectSession
  const workspace = yield* workspaceName
  const diff = yield* packetsAgainst(target.base)
  const now = yield* DateTime.now
  return {
    context: stampContext({
      pr: target.pr,
      branch: NamedPlace.decodeOption(target.branch),
      workspace,
      packets: diff.packets,
      facts: detected.facts,
      role: target.role,
      titles: detected.titles,
      now
    }),
    notes: [...detected.notes, ...diff.notes]
  }
})

/** Stamps a pull request as it stands on GitHub, writing only when the body changes. */
const stampLive = Effect.fn("Pr.stampLive")(function* (target: {
  readonly pr: PullRequest
  readonly role: Role
  readonly replacement: O.Option<string>
}): Effect.fn.Return<
  { readonly changed: boolean; readonly twin: TwinState; readonly notes: ReadonlyArray<string> },
  RepoError,
  Repo | GitHub | SessionSources
> {
  const github = yield* GitHub
  const { context, notes } = yield* contextFor({
    pr: O.some(target.pr.number),
    branch: target.pr.headRefName,
    base: target.pr.baseRefName,
    role: target.role
  })
  const stamped = yield* stamp({ live: target.pr.body, replacement: target.replacement, context }).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(Unencodable.make({ message: "the pull request's body with its provenance footer did not encode" }))
    )
  )
  if (stamped.changed) yield* github.setBody(bodyUpdate({ number: target.pr.number, body: stamped.body }))
  return { changed: stamped.changed, twin: stamped.twin, notes }
})

const pushLine = (branch: string) => `git push -u origin ${branch}`

/** The refusal when the branch is not one a pull request comes from, or its head is not on origin. */
const pushed = Effect.fn("Pr.pushed")(function* (branch: string): Effect.fn.Return<void, RepoError, Repo> {
  if (O.exists(keptRef(branch), (ref) => !KeptRef.guards.Tag(ref))) {
    return yield* RepoError.make({
      path: branch,
      message: `pr open: a pull request comes from a work branch, never ${branch}. Make one (\`git switch -c <name>\`), then run \`git push -u origin <name>\`.`
    })
  }
  const head = yield* git({ step: "Reading HEAD", args: ["rev-parse", "HEAD"] })
  const remote = yield* git({
    step: "Asking origin for the branch",
    args: ["ls-remote", "origin", `refs/heads/${branch}`]
  })
  const refs = yield* readRemoteRefs(remote)
  const there = O.map(A.head(refs), ({ commit }) => commit)
  if (O.isNone(there)) {
    return yield* RepoError.make({
      path: branch,
      message: `pr open: origin has no ${branch}. Push it first: \`${pushLine(branch)}\`, then run this again.`
    })
  }
  if (there.value !== head) {
    return yield* RepoError.make({
      path: branch,
      message: `pr open: origin/${branch} is at ${Str.slice(0, 12)(there.value)}, HEAD is at ${Str.slice(0, 12)(head)}. Push first: \`${pushLine(branch)}\`, then run this again.`
    })
  }
})

/** What `pr open` is given. */
class OpenRequest extends S.Opaque<OpenRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.Option(S.String).pipe(S.annotateKey({ description: "Title supplied when opening a pull request" })),
    bodyFile: S.Option(S.String).pipe(S.annotateKey({ description: "Body file relative to the starting directory" })),
    base: S.String.pipe(S.annotateKey({ description: "Branch to merge into" })),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether to open the pull request as a draft" })),
    agentLoop: S.Boolean.pipe(
      S.annotateKey({ description: "Whether this is a new proposal from the agent loop" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    sweep: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the pull request is a sweep, which opens only while no other is open" })
    ),
    revert: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the pull request undoes changes of its base on purpose" })
    )
  }).pipe($I.annotate("OpenRequest", { description: "A request to open or stamp a pull request" }))
) {}

/**
 * A request to open or stamp a pull request
 *
 * @category models
 */
export type { OpenRequest }

/**
 * Builds a request to open or stamp a pull request.
 *
 * @category constructors
 */
export const openRequest = (input: (typeof OpenRequest)["~type.make.in"]) => OpenRequest.make(input)

/**
 * The refusal when a sweep is asked for while another sweep's pull request is open: one at a time
 * (explorations/merge-conflicts, decision "sweep protocol"; docs/standards/sweeps.md).
 */
const oneSweep = Effect.fn("Pr.oneSweep")(function* (branch: string): Effect.fn.Return<void, RepoError, GitHub> {
  const github = yield* GitHub
  const sweeps = yield* github.openSweeps
  const others = A.filter(sweeps, (pr) => pr.headRefName !== branch)
  const first = A.head(others)
  if (O.isSome(first)) {
    return yield* RepoError.make({
      path: branch,
      message: `pr open: #${first.value.number} (${first.value.headRefName}) is the sweep open now, and one sweep is open at a time (docs/standards/sweeps.md). Open this one once it has merged or closed: ${first.value.url.href}`
    })
  }
})

/**
 * The refusal when the branch holds a file as it was before a change its base already has, which merging it would
 * undo (goals/merge-conflicts; pull request 263 put 13 files back that way).
 */
const notReverting = Effect.fn("Pr.notReverting")(function* (base: string): Effect.fn.Return<void, RepoError, Repo> {
  const reverted = yield* revertedOnto(base)
  if (A.isReadonlyArrayNonEmpty(reverted)) {
    return yield* RepoError.make({ path: base, message: revertedMessage({ base, reverted }) })
  }
})

/** A body file's text. */
const bodyText = Effect.fn("Pr.bodyText")(function* (file: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  return yield* repo.text(repo.resolve(file)).pipe(
    Effect.mapError((error) =>
      RepoError.make({
        path: error.path,
        message: `${error.message}\nWrite the Markdown body to that path or pass an existing readable file with --body-file.`
      })
    )
  )
})

const isLoopTarget = (input: { readonly base: string; readonly branch: string }) =>
  input.base === "main" && /^agent-loop\/proposal-[a-f0-9]{40}$/.test(input.branch)

const verifyOpenTarget = Effect.fn("Pr.verifyOpenTarget")(function* (input: {
  readonly request: OpenRequest
  readonly branch: string
}): Effect.fn.Return<void, RepoError, Repo | GitHub> {
  const { request, branch } = input
  if (request.agentLoop && !isLoopTarget({ base: request.base, branch }))
    return yield* RepoError.make({
      path: branch,
      message: "Open a loop proposal into main from its prepared branch through agents loop-proposal."
    })
  yield* pushed(branch)
  if (!request.revert) yield* notReverting(`origin/${request.base}`)
  if (request.sweep) yield* oneSweep(branch)
})

const openingLabels = (request: OpenRequest): ReadonlyArray<string> => [
  ...(request.sweep ? [SWEEP_LABEL] : []),
  ...(request.agentLoop ? [loopLabel] : [])
]

/** Appends the branch's rolled-up Change-Class and Advances trailers to `body`, leaving `body` untouched on git error. */
const rolledUpBody = Effect.fnUntraced(function* (input: {
  readonly body: string
  readonly base: string
}): Effect.fn.Return<string, never, Repo> {
  const rolled = yield* rollupRange(`origin/${input.base}..HEAD`).pipe(Effect.option)
  return O.match(rolled, {
    onNone: () => input.body,
    onSome: (record) => withRolledUpTrailers({ body: input.body, record })
  })
})

/**
 * `pr open`: refuses unless the branch's head is on origin, a branch that puts a file back to its copy before a change
 * its base has (unless `revert`), and a sweep while another sweep is open; opens the pull
 * request with the body and labels and stamps it `opened`, or, when one is open for the branch,
 * leaves its title, body text and labels alone and stamps it again.
 *
 * @category programs
 */
export const openPr = Effect.fn("Pr.open")(function* (
  request: OpenRequest
): Effect.fn.Return<PrOutcome, RepoError, Repo | GitHub | SessionSources> {
  const github = yield* GitHub
  const branch = yield* currentBranch
  yield* verifyOpenTarget({ request, branch })
  const open = yield* github.openFor(branch)
  if (O.isSome(open)) {
    const result = yield* stampLive({ pr: open.value, role: "Pushed", replacement: O.none() })
    const evidence = {
      number: open.value.number,
      url: open.value.url,
      twin: result.twin,
      ignored: O.isSome(request.title) || O.isSome(request.bodyFile),
      notes: result.notes
    }
    return result.changed ? PrOutcome.cases.Stamped.make(evidence) : PrOutcome.cases.Current.make(evidence)
  }
  const asked = O.all({ title: request.title, bodyFile: request.bodyFile })
  if (O.isNone(asked)) {
    return yield* RepoError.make({
      path: branch,
      message: `pr open: no pull request is open for ${branch}; opening one needs --title and --body-file.`
    })
  }
  const rawBody = yield* bodyText(asked.value.bodyFile)
  const body = yield* rolledUpBody({ body: rawBody, base: request.base })
  const number = yield* github.create(
    newPullRequest({
      title: asked.value.title,
      body,
      base: request.base,
      head: branch,
      draft: request.draft,
      labels: openingLabels(request)
    })
  )
  const created = yield* github.view(number)
  const result = yield* stampLive({ pr: created, role: "Opened", replacement: O.none() })
  return PrOutcome.cases.Opened.make({
    number,
    url: created.url,
    twin: result.twin,
    notes: result.notes
  })
})

/**
 * `pr body <n>`: the body's text replaced by the file's, the footer kept and stamped for this session.
 *
 * @category programs
 */
export const replaceBody = Effect.fn("Pr.body")(function* (request: {
  readonly number: PrNumber
  readonly bodyFile: string
}): Effect.fn.Return<PrOutcome, RepoError, Repo | GitHub | SessionSources> {
  const github = yield* GitHub
  const text = yield* bodyText(request.bodyFile)
  const live = yield* github.view(request.number)
  const result = yield* stampLive({ pr: live, role: "Pushed", replacement: O.some(text) })
  const evidence = {
    number: live.number,
    url: live.url,
    twin: result.twin,
    notes: result.notes
  }
  return result.changed ? PrOutcome.cases.Replaced.make(evidence) : PrOutcome.cases.BodyCurrent.make(evidence)
})

/**
 * `pr footer`: the footer this session would write for the branch checked out, as a pull request with no footer
 * yet would get it. Reads git and the session's sources; reaches GitHub not at all.
 *
 * @category programs
 */
export const previewFooter = Effect.fn("Pr.footer")(function* (request: {
  readonly pr: O.Option<PrNumber>
  readonly base: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | SessionSources> {
  const branch = yield* currentBranch
  const { context, notes } = yield* contextFor({ pr: request.pr, branch, base: request.base, role: "Opened" })
  const footer = yield* O.none().pipe(
    merged(context),
    renderFooter,
    Effect.catchTag("SchemaError", () =>
      Effect.die(Unencodable.make({ message: "the provenance footer did not encode" }))
    )
  )
  return [...notes, Str.trimEnd(footer)]
})
