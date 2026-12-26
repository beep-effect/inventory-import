/**
 * The knowledge CLI an agent runs, `bun run beep knowledge`: `propose` sends a claim to the site's Propose route, and
 * `get-work-item` and `list-my-proposals` read through the site's knowledge routes, each with the bearer grant the
 * environment holds or, with `--sign-in`, one Benjamin approves for that run. `example-proposal` and `check-proposal`
 * help write a claim and send nothing. The one thing not to break: it writes nothing on the machine (no hook, memory file, start-up list
 * or queue), so a call that cannot reach the site fails "Not sent: no connection." and is not kept to send later.
 *
 * **Details**
 *
 * Agents propose through this CLI with a `knowledge:propose` grant and read only when they ask, with a
 * `knowledge:read` grant; nothing here reads a claim at a session's start.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { examplesAt, helpTreeCommand } from "@beep/cli-help/Mount"

import { Invariant } from "@inventory/kernel/Invariant"
import { ProposePayload } from "@inventory/knowledge-contract/Propose.payload"
import { GetWorkItemInput } from "@inventory/knowledge-contract/values/GetWorkItemInput.value"
import type { KnowledgeScope } from "@inventory/knowledge-contract/values/KnowledgeScope.value"
import { ListMyProposalsInput } from "@inventory/knowledge-contract/values/ListMyProposalsInput.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { knowledgePaths } from "./Knowledge.http.ts"
import type { KnowledgeNotGranted } from "./internal/deviceGrant.ts"
import { askForGrant } from "./internal/deviceGrant.ts"
import { $I } from "./internal/identity.ts"
import { acceptedClaim, problemsOf } from "./internal/proposalCheck.ts"
import { adviceFor } from "./internal/refusalAdvice.ts"

/** What a person types to reach this CLI from the repository's root. */
const door = "bun run beep knowledge"

const { example } = examplesAt(door)

/**
 * A knowledge call could not reach the site
 *
 * **Details**
 *
 * Nothing was sent and nothing is kept: the pilot has no offline queue. Run the command again once the machine is
 * connected.
 *
 * @see {@link KnowledgeNotSent.Encoded} for the failure on the wire.
 * @category errors
 */
export class KnowledgeNotSent extends S.TaggedError<KnowledgeNotSent, { readonly brand: unique symbol }>(
  $I.id("KnowledgeNotSent")
)("KnowledgeNotSent", {}, { description: "A knowledge call could not reach the site" }) {
  /** The one sentence an offline call ends with. */
  override get message(): string {
    return "Not sent: no connection."
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace KnowledgeNotSent {
  /**
   * The encoded form of KnowledgeNotSent.
   *
   * @see {@link KnowledgeNotSent} for what the CLI says.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeNotSent"
  }
}

/**
 * The site took a knowledge call and its answer could not be read
 *
 * **Details**
 *
 * The call may have landed: read it back before sending it again.
 *
 * @see {@link KnowledgeUnanswered.Encoded} for the failure on the wire.
 * @category errors
 */
export class KnowledgeUnanswered extends S.TaggedError<KnowledgeUnanswered, { readonly brand: unique symbol }>(
  $I.id("KnowledgeUnanswered")
)("KnowledgeUnanswered", {}, { description: "The site took a knowledge call and its answer could not be read" }) {
  /** What the CLI says. */
  override get message(): string {
    return "Sent, but the site's answer could not be read: read it back before sending it again."
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace KnowledgeUnanswered {
  /**
   * The encoded form of KnowledgeUnanswered.
   *
   * @see {@link KnowledgeUnanswered} for what the CLI says.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeUnanswered"
  }
}

/**
 * The site refused a knowledge call
 *
 * **Details**
 *
 * `answer` is the site's own JSON, which names the refusal: `{"refused":"KnowledgeRefused","reason":"ScopeMissing"}`
 * for a grant without the scope the route needs. The message adds what to do next for each refusal the routes name.
 *
 * @see {@link KnowledgeCallRefused.Encoded} for the failure on the wire.
 * @category errors
 */
export class KnowledgeCallRefused extends S.TaggedError<KnowledgeCallRefused, { readonly brand: unique symbol }>(
  $I.id("KnowledgeCallRefused")
)(
  "KnowledgeCallRefused",
  {
    status: S.Int.pipe(S.annotateKey({ description: "The HTTP status the site answered" })),
    answer: S.String.pipe(S.annotateKey({ description: "The site's answer, as it sent it" }))
  },
  { description: "The site refused a knowledge call" }
) {
  /** The status and the site's own words, then what to do next when the refusal is a known one. */
  override get message(): string {
    return A.join(
      [`The site refused the call (${this.status}): ${this.answer}`, ...O.toArray(adviceFor(this.answer))],
      "\n"
    )
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace KnowledgeCallRefused {
  /**
   * The encoded form of KnowledgeCallRefused.
   *
   * @see {@link KnowledgeCallRefused} for what the CLI says.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeCallRefused"
    readonly status: number
    readonly answer: string
  }
}

/** How to give each setting, said with its name when it is missing. */
const howToSet: R.ReadonlyRecord<string, string> = {
  KNOWLEDGE_SITE:
    "Set it to the site's https address, which docs/knowledge-proposals.md gives; plain http reaches this machine alone.",
  KNOWLEDGE_TOKEN: "Run the command again with --sign-in to ask Benjamin for a grant.",
  KNOWLEDGE_CLIENT:
    "--sign-in asks as a registered client: set it to the client's id, which docs/knowledge-proposals.md gives."
}

/**
 * A setting the knowledge CLI needs is not in the environment
 *
 * **Details**
 *
 * `KNOWLEDGE_SITE` is the site's address (an https URL, or plain http to this machine alone), `KNOWLEDGE_TOKEN` the
 * bearer grant and `KNOWLEDGE_CLIENT` the registered client `--sign-in` asks as. Nothing was sent.
 *
 * @see {@link KnowledgeUnset.Encoded} for the failure on the wire.
 * @category errors
 */
export class KnowledgeUnset extends S.TaggedError<KnowledgeUnset, { readonly brand: unique symbol }>(
  $I.id("KnowledgeUnset")
)(
  "KnowledgeUnset",
  { setting: S.String.pipe(S.annotateKey({ description: "The environment variable that is missing or unreadable" })) },
  { description: "A setting the knowledge CLI needs is not in the environment" }
) {
  /** The setting, named, and how to give it when the setting is one of the three. */
  override get message(): string {
    return A.join(
      [`Not sent: ${this.setting} is not set or cannot be read.`, ...O.toArray(R.get(howToSet, this.setting))],
      " "
    )
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace KnowledgeUnset {
  /**
   * The encoded form of KnowledgeUnset.
   *
   * @see {@link KnowledgeUnset} for what the CLI says.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeUnset"
    readonly setting: string
  }
}

/**
 * A claim has problems this machine can see, so it was not sent
 *
 * @see {@link KnowledgeClaimUnready.Encoded} for the failure on the wire.
 * @category errors
 */
export class KnowledgeClaimUnready extends S.TaggedError<KnowledgeClaimUnready, { readonly brand: unique symbol }>(
  $I.id("KnowledgeClaimUnready")
)(
  "KnowledgeClaimUnready",
  {
    problems: S.NonEmptyArray(S.String.annotateKey({ description: "One problem and what to do" })).annotateKey({
      description: "Every problem found"
    })
  },
  { description: "A claim has problems this machine can see, so it was not sent" }
) {
  /** Every problem, one a line. */
  override get message(): string {
    return A.join(["Not sent: the claim is not ready.", ...A.map(this.problems, (problem) => `- ${problem}`)], "\n")
  }

  /** The same lines, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace KnowledgeClaimUnready {
  /**
   * The encoded form of KnowledgeClaimUnready.
   *
   * @see {@link KnowledgeClaimUnready} for what the CLI says.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeClaimUnready"
    readonly problems: readonly [string, ...ReadonlyArray<string>]
  }
}

/** Where the site's signing page is, before the proposal's id. */
const signingPath = "/knowledge/sign/"

/** The hosts plain http may reach: this machine alone, for local development. */
const loopbackHosts = ["localhost", "127.0.0.1", "[::1]"]

/** True when the grant may be sent to `site`: over https, or over plain http to this machine alone. */
const carriesGrantSafely = (site: URL): boolean =>
  site.protocol === "https:" || (site.protocol === "http:" && A.contains(loopbackHosts, site.hostname))

/** One setting of the environment, or its name when it is missing or unreadable. */
const setting = <A, E>(name: string, config: Effect.Effect<A, E>): Effect.Effect<A, KnowledgeUnset> =>
  Effect.mapError(config, () => KnowledgeUnset.make({ setting: name }))

/**
 * The site's address, read from the environment on each call. An address the grant would cross in clear text (plain
 * http to another machine) is refused as unreadable, so the token never leaves without TLS.
 */
const siteAddress = setting(
  "KNOWLEDGE_SITE",
  Config.URL("KNOWLEDGE_SITE").pipe(
    Effect.filterOrFail(carriesGrantSafely, () => KnowledgeUnset.make({ setting: "KNOWLEDGE_SITE" }))
  )
)

/** `--sign-in`: ask Benjamin for a grant for this run instead of reading one from the environment. */
const signInFlag = Flag.Boolean("sign-in").pipe(
  Flag.withDescription(
    "Ask Benjamin for a one-hour grant for this run: prints a link and a code he approves in his own browser, and waits. Needs KNOWLEDGE_CLIENT; KNOWLEDGE_TOKEN is not read"
  ),
  Flag.withDefault(false)
)

/** Why a command that calls the site can fail. */
type CallFailure = KnowledgeUnset | KnowledgeNotGranted | KnowledgeNotSent | KnowledgeUnanswered | KnowledgeCallRefused

/** The bearer grant of one call: approved for this run with `--sign-in`, else the environment's. Never written. */
const grantFor = Effect.fn("KnowledgeCli.grantFor")(function* (call: {
  readonly site: URL
  readonly signIn: boolean
  readonly scope: KnowledgeScope
}): Effect.fn.Return<Redacted.Redacted<string>, KnowledgeUnset | KnowledgeNotGranted, HttpClient.HttpClient> {
  if (!call.signIn) return yield* setting("KNOWLEDGE_TOKEN", Config.Redacted("KNOWLEDGE_TOKEN"))
  const clientId = yield* setting("KNOWLEDGE_CLIENT", Config.NonEmptyString("KNOWLEDGE_CLIENT"))
  return yield* askForGrant({ site: call.site, clientId, scope: call.scope })
})

/** Sends one call to the site with a grant for `scope`, prints the site's answer and returns the site's address. */
const sent = Effect.fn("KnowledgeCli.sent")(function* (call: {
  readonly request: HttpClientRequest.HttpClientRequest
  readonly signIn: boolean
  readonly scope: KnowledgeScope
}): Effect.fn.Return<URL, CallFailure, HttpClient.HttpClient> {
  const site = yield* siteAddress
  const token = yield* grantFor({ site, signIn: call.signIn, scope: call.scope })
  const client = yield* HttpClient.HttpClient
  const response = yield* client
    .execute(call.request.pipe(HttpClientRequest.prependUrl(site.origin), HttpClientRequest.bearerToken(token)))
    .pipe(Effect.mapError(() => KnowledgeNotSent.make({})))
  const answer = yield* response.text.pipe(Effect.mapError(() => KnowledgeUnanswered.make({})))
  if (response.status >= 300) return yield* KnowledgeCallRefused.make({ status: response.status, answer })
  yield* Console.log(answer)
  return site
})

/** `--json`: the claim, decoded with the schema the Propose route decodes it with. */
const claimFlag = Flag.String("json").pipe(
  Flag.withSchema(S.fromJsonString(ProposePayload)),
  Flag.withDescription(
    "The claim as JSON: item, proposalId, state (Blocked or Cleared), reason, validFrom, support (the cited pointers), probes and head, and optionally correction, note, session and model; example-proposal prints one"
  )
)

/** Fails with every problem this machine can see in the claim, all at once. */
const checked = Effect.fn("KnowledgeCli.checked")(function* (
  claim: ProposePayload
): Effect.fn.Return<void, KnowledgeClaimUnready> {
  const now = yield* DateTime.now
  const problems = problemsOf({ claim, now })
  if (A.isReadonlyArrayNonEmpty(problems)) return yield* KnowledgeClaimUnready.make({ problems })
})

/**
 * `knowledge example-proposal`: prints one complete claim to copy the shape of.
 *
 * @category programs
 */
export const exampleProposalCommand = Command.make("example-proposal", {}, () =>
  S.encodeEffect(S.fromJsonString(ProposePayload, { space: 2 }))(acceptedClaim).pipe(
    Effect.catch(() => Effect.die(Invariant.make({ message: "The example claim did not encode as JSON" }))),
    Effect.flatMap(Console.log)
  )
).pipe(
  Command.withDescription(
    "Print one complete claim as JSON, taken from the first one Benjamin accepted, to copy the shape of; it is published already, so never send it as it is. Needs no grant and no site"
  ),
  example({ does: "Prints the example claim, ready to edit" })
)

/**
 * `knowledge check-proposal`: checks a claim on this machine and sends nothing.
 *
 * @category programs
 */
export const checkProposalCommand = Command.make(
  "check-proposal",
  { claim: claimFlag },
  Effect.fn("KnowledgeCli.checkProposal")(function* ({ claim }): Effect.fn.Return<void, KnowledgeClaimUnready> {
    yield* checked(claim)
    yield* Console.log(
      "The claim is complete. Not checked here: the site opens the evidence, runs the probes and compares head when you propose it."
    )
  })
).pipe(
  Command.withDescription(
    "Check a claim's shape and the rules that need no site, and name every problem at once. Sends nothing and needs no grant; propose runs the same check first"
  ),
  example({ words: '--json "$(cat .scratch/claim.json)"', does: "Says the claim is complete, or what to fix" })
)

/**
 * `knowledge propose`: sends one claim about a goal step to the site's Propose route.
 *
 * **Details**
 *
 * A claim that `check-proposal` would refuse is not sent, and nobody is asked for a grant. After the receipt, the page
 * where Benjamin rules is named on standard error, so standard output stays the site's answer.
 *
 * @category programs
 */
export const proposeCommand = Command.make(
  "propose",
  { claim: claimFlag, signIn: signInFlag },
  Effect.fn("KnowledgeCli.propose")(function* ({
    claim,
    signIn
  }): Effect.fn.Return<void, CallFailure | KnowledgeClaimUnready, HttpClient.HttpClient> {
    yield* checked(claim)
    const request = yield* HttpClientRequest.post(knowledgePaths.propose).pipe(
      HttpClientRequest.schemaBodyJson(ProposePayload)(claim),
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The ProposePayload body did not encode as JSON" }))
      )
    )
    const site = yield* sent({ request, signIn, scope: "knowledge:propose" })
    yield* Console.error(
      `Waiting for Benjamin's ruling: ${site.origin}${signingPath}${encodeURIComponent(claim.proposalId)}`
    )
  })
).pipe(
  Command.withDescription(
    "Propose that a goal step is Blocked or Cleared, with the pointers that support it, for Benjamin to rule on. Needs the site in KNOWLEDGE_SITE and a knowledge:propose grant, from --sign-in or in KNOWLEDGE_TOKEN; checks the claim first, prints the proposal's id and digest and names the page where he rules"
  ),
  example({
    words: '--json "$(cat .scratch/claim.json)" --sign-in',
    does: "Checks the claim, waits for Benjamin's approval, sends it and prints its id and digest"
  })
)

/**
 * `knowledge get-work-item`: reads what is published about one goal step at two times.
 *
 * @category programs
 */
export const getWorkItemCommand = Command.make(
  "get-work-item",
  {
    item: Flag.String("item").pipe(
      Flag.withSchema(WorkItemRef),
      Flag.withDescription("The goal step, as goals/<slug>#<step>")
    ),
    validAt: Flag.String("valid-at").pipe(
      Flag.withSchema(S.DateTimeUtcFromString),
      Flag.withDescription("The time the question concerns, as an ISO 8601 instant")
    ),
    knownAt: Flag.String("known-at").pipe(
      Flag.withSchema(S.DateTimeUtcFromString),
      Flag.withDescription("The latest recording time to admit, as an ISO 8601 instant")
    ),
    signIn: signInFlag
  },
  Effect.fn("KnowledgeCli.getWorkItem")(function* ({
    item,
    validAt,
    knownAt,
    signIn
  }): Effect.fn.Return<void, CallFailure, HttpClient.HttpClient> {
    const request = yield* HttpClientRequest.post(knowledgePaths.workItem).pipe(
      HttpClientRequest.schemaBodyJson(GetWorkItemInput)(GetWorkItemInput.make({ item, validAt, knownAt })),
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The GetWorkItemInput body did not encode as JSON" }))
      )
    )
    yield* sent({ request, signIn, scope: "knowledge:read" })
  })
).pipe(
  Command.withDescription(
    "Read what is published about one goal step, as known at one time: Blocked or Cleared with its reason, withdrawn, or nothing known. Needs a knowledge:read grant, from --sign-in or in KNOWLEDGE_TOKEN"
  ),
  example({
    words: "--item goals/knowledge-surfaces#5 --valid-at 2026-12-17T00:00:00Z --known-at 2026-12-17T00:00:00Z",
    does: "Prints the step's published answer as JSON"
  })
)

/**
 * `knowledge list-my-proposals`: reads a page of the calling agent's own proposals.
 *
 * @category programs
 */
export const listMyProposalsCommand = Command.make(
  "list-my-proposals",
  {
    after: Flag.String("after").pipe(
      Flag.withSchema(S.NonEmptyString),
      Flag.withDescription("The cursor a previous page answered; the first page without it"),
      Flag.optional
    ),
    signIn: signInFlag
  },
  Effect.fn("KnowledgeCli.listMyProposals")(function* ({
    after,
    signIn
  }): Effect.fn.Return<void, CallFailure, HttpClient.HttpClient> {
    const request = yield* HttpClientRequest.post(knowledgePaths.myProposals).pipe(
      HttpClientRequest.schemaBodyJson(ListMyProposalsInput)(ListMyProposalsInput.make({ after })),
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The ListMyProposalsInput body did not encode as JSON" }))
      )
    )
    yield* sent({ request, signIn, scope: "knowledge:read" })
  })
).pipe(
  Command.withDescription(
    "Read a page of the claims this agent proposed, each with its review outcome and without private notes, and the next page's cursor. Needs a knowledge:read grant, from --sign-in or in KNOWLEDGE_TOKEN"
  ),
  example({ words: "--sign-in", does: "Waits for Benjamin's approval, then prints the first page as JSON" })
)

/**
 * The knowledge CLI, `bun run beep knowledge`.
 *
 * @category programs
 */
export const knowledgeCommand = Command.make("knowledge").pipe(
  Command.withDescription(
    "Propose a goal step's state and read what is published, through the site's knowledge routes with a grant Benjamin approves (--sign-in) or the one in KNOWLEDGE_TOKEN; writes nothing on this machine"
  ),
  example({ words: "--help", does: "Lists the knowledge commands" }),
  Command.withSubcommands(
    A.make(
      exampleProposalCommand,
      checkProposalCommand,
      proposeCommand,
      getWorkItemCommand,
      listMyProposalsCommand,
      helpTreeCommand({ root: (): Command.Command.Any => knowledgeCommand, door })
    )
  )
)
