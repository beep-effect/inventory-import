/**
 * The knowledge CLI an agent runs, `bun run beep knowledge`: `propose` sends a claim to the site's Propose route, and
 * `get-work-item` and `list-my-proposals` read through the site's knowledge routes, each with the bearer grant the
 * environment holds. The one thing not to break: it writes nothing on the machine (no hook, memory file, start-up list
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
import * as Effect from "effect/Effect"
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
import { ListMyProposalsInput } from "@inventory/knowledge-contract/values/ListMyProposalsInput.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { knowledgePaths } from "./Knowledge.http.ts"
import { $I } from "./internal/identity.ts"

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
 * for a grant without the scope the route needs.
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
  /** The status and the site's own words. */
  override get message(): string {
    return `The site refused the call (${this.status}): ${this.answer}`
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

/**
 * A setting the knowledge CLI needs is not in the environment
 *
 * **Details**
 *
 * `KNOWLEDGE_SITE` is the site's address (an https URL, or plain http to this machine alone) and `KNOWLEDGE_TOKEN` the
 * bearer grant. Nothing was sent.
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
  /** The setting, named. */
  override get message(): string {
    return `Not sent: ${this.setting} is not set or cannot be read.`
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

/** The hosts plain http may reach: this machine alone, for local development. */
const loopbackHosts = ["localhost", "127.0.0.1", "[::1]"]

/** True when the grant may be sent to `site`: over https, or over plain http to this machine alone. */
const carriesGrantSafely = (site: URL): boolean =>
  site.protocol === "https:" || (site.protocol === "http:" && A.contains(loopbackHosts, site.hostname))

/**
 * The site's address and the bearer grant, read from the environment on each call and never written anywhere. An
 * address the grant would cross in clear text (plain http to another machine) is refused as unreadable, so the token
 * never leaves without TLS.
 */
const grant = Effect.all(
  {
    site: Config.URL("KNOWLEDGE_SITE").pipe(
      Effect.filterOrFail(carriesGrantSafely, () => KnowledgeUnset.make({ setting: "KNOWLEDGE_SITE" })),
      Effect.mapError(() => KnowledgeUnset.make({ setting: "KNOWLEDGE_SITE" }))
    ),
    token: Config.Redacted("KNOWLEDGE_TOKEN").pipe(
      Effect.mapError(() => KnowledgeUnset.make({ setting: "KNOWLEDGE_TOKEN" }))
    )
  },
  { concurrency: 1 }
)

/** Sends one call to the site with the grant, and prints the site's answer. */
const sent = Effect.fn("KnowledgeCli.sent")(function* (
  request: HttpClientRequest.HttpClientRequest
): Effect.fn.Return<
  void,
  KnowledgeUnset | KnowledgeNotSent | KnowledgeUnanswered | KnowledgeCallRefused,
  HttpClient.HttpClient
> {
  const { site, token } = yield* grant
  const client = yield* HttpClient.HttpClient
  const response = yield* client
    .execute(request.pipe(HttpClientRequest.prependUrl(site.origin), HttpClientRequest.bearerToken(token)))
    .pipe(Effect.mapError(() => KnowledgeNotSent.make({})))
  const answer = yield* response.text.pipe(Effect.mapError(() => KnowledgeUnanswered.make({})))
  if (response.status >= 300) return yield* KnowledgeCallRefused.make({ status: response.status, answer })
  yield* Console.log(answer)
})

/**
 * `knowledge propose`: sends one claim about a goal step to the site's Propose route.
 *
 * @category programs
 */
export const proposeCommand = Command.make(
  "propose",
  {
    claim: Flag.String("json").pipe(
      Flag.withSchema(S.fromJsonString(ProposePayload)),
      Flag.withDescription(
        "The claim as JSON: item, proposalId, state (Blocked or Cleared), reason, validFrom, support (the cited pointers), probes and head, and optionally correction, note, session and model"
      )
    )
  },
  Effect.fn("KnowledgeCli.propose")(function* ({
    claim
  }): Effect.fn.Return<
    void,
    KnowledgeUnset | KnowledgeNotSent | KnowledgeUnanswered | KnowledgeCallRefused,
    HttpClient.HttpClient
  > {
    const request = yield* HttpClientRequest.post(knowledgePaths.propose).pipe(
      HttpClientRequest.schemaBodyJson(ProposePayload)(claim),
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The ProposePayload body did not encode as JSON" }))
      )
    )
    yield* sent(request)
  })
).pipe(
  Command.withDescription(
    "Propose that a goal step is Blocked or Cleared, with the pointers that support it, for Benjamin to rule on. Needs a knowledge:propose grant in KNOWLEDGE_TOKEN and the site in KNOWLEDGE_SITE; prints the proposal's id and digest"
  ),
  example({
    words: `--json '{"item":"goals/knowledge-surfaces#5","proposalId":"p-1","state":"Blocked",...}'`,
    does: "Sends the claim to the site and prints its id and digest"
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
    )
  },
  Effect.fn("KnowledgeCli.getWorkItem")(function* ({
    item,
    validAt,
    knownAt
  }): Effect.fn.Return<
    void,
    KnowledgeUnset | KnowledgeNotSent | KnowledgeUnanswered | KnowledgeCallRefused,
    HttpClient.HttpClient
  > {
    const request = yield* HttpClientRequest.post(knowledgePaths.workItem).pipe(
      HttpClientRequest.schemaBodyJson(GetWorkItemInput)(GetWorkItemInput.make({ item, validAt, knownAt })),
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The GetWorkItemInput body did not encode as JSON" }))
      )
    )
    yield* sent(request)
  })
).pipe(
  Command.withDescription(
    "Read what is published about one goal step, as known at one time: Blocked or Cleared with its reason, withdrawn, or nothing known. Needs a knowledge:read grant in KNOWLEDGE_TOKEN"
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
    )
  },
  Effect.fn("KnowledgeCli.listMyProposals")(function* ({
    after
  }): Effect.fn.Return<
    void,
    KnowledgeUnset | KnowledgeNotSent | KnowledgeUnanswered | KnowledgeCallRefused,
    HttpClient.HttpClient
  > {
    const request = yield* HttpClientRequest.post(knowledgePaths.myProposals).pipe(
      HttpClientRequest.schemaBodyJson(ListMyProposalsInput)(ListMyProposalsInput.make({ after })),
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The ListMyProposalsInput body did not encode as JSON" }))
      )
    )
    yield* sent(request)
  })
).pipe(
  Command.withDescription(
    "Read a page of the claims this agent proposed, each with its review outcome and without private notes, and the next page's cursor. Needs a knowledge:read grant in KNOWLEDGE_TOKEN"
  ),
  example({ does: "Prints the first page of this agent's proposals as JSON" })
)

/**
 * The knowledge CLI, `bun run beep knowledge`.
 *
 * @category programs
 */
export const knowledgeCommand = Command.make("knowledge").pipe(
  Command.withDescription(
    "Propose a goal step's state and read what is published, through the site's knowledge routes with the grant in KNOWLEDGE_TOKEN; writes nothing on this machine"
  ),
  example({ words: "--help", does: "Lists the knowledge commands" }),
  Command.withSubcommands(
    A.make(
      proposeCommand,
      getWorkItemCommand,
      listMyProposalsCommand,
      helpTreeCommand({ root: (): Command.Command.Any => knowledgeCommand, door })
    )
  )
)
