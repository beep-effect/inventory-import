/**
 * The {@link Access} model under Verify: each decision's proof again, then a search of every sequence of up to
 * three commands through {@link AccessMemberApi}, {@link AccessServerApi} and {@link AccessAdminApi}. Each event
 * is delivered twice. `AccessWalks.verify.test.ts` runs longer sequences, beside this file. What comes back is said
 * plainly: the rules of the three aggregates, of the four decisions and the relation of an organization and its
 * members are proved for every state and every input; the two invariants over every instance at once (the counts are
 * the members, the claims are the members) are only searched; and the four `sometimes` rules are reached, which means
 * one sequence was found for each.
 *
 * `Access.lock.json` beside this test keeps each rule's text as written, in the form Verify writes it: in CI a rule it
 * does not list fails, a rule taken out or renamed fails, and so does one whose text changed (but for an aggregate's
 * invariant that still says at least as much). To change a rule on purpose, run this once outside CI with
 * UPDATE_VERIFY_LOCK=1 and commit the file the run writes, never to make a failing run pass. The rules that must stay
 * proved are the lock's own rules of the kinds a proof covers, read from the file by kind, so no list of names is
 * kept by hand.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import * as R from "effect/Record"

import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Access } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"

import lock from "./Access.lock.json" with { type: "json" }
import { accessHandlersInMemory } from "./people.ts"

// literal-case: the rule kinds Verify proves, as its lock file names them.
const ProvedKind = LiteralKit(["invariant", "transition", "relation"]).annotate({
  description: "A kind of rule a proof covers: an aggregate's invariant or transition, a decision's rule, a relation"
})

/** Report names for the rules in the lock whose kinds pass {@link ProvedKind}. */
const mustStayProved = A.map(
  A.filter(R.toEntries(lock.rules.Access), ([, rule]) => ProvedKind.is(rule.kind)),
  ([name]) => name
)

/**
 * The search's depth. At two, a change of role and a removal are never reached: each needs an organization founded
 * and a person added before it.
 */
const DEPTH = 3

/**
 * Run each sequence on the {@link Access} model as a story. {@link accessHandlersInMemory} provides the twin
 * that stores the people rows.
 */
const story = Story.make(Access, { layer: accessHandlersInMemory })

/** The decision line Verify adds to its assumptions for a model with decisions: their commit is taken for granted. */
const decisionsCommitTogether =
  "a decision's events commit on every instance it recorded on, or on none: how a platform commits them is not checked"

/** The line of the two invariants the proof over the whole model cannot read. */
const countsAndClaimsArePure =
  "TheCountsAreTheMembers, TheClaimsAreTheMembers are each a pure function: the same result for the same arguments, nothing changed, and a result its place in a state or an event allows"

/** The middleware line: a proof holds for every actor a request context allows, and says nothing of who is let in. */
const everyCallerIsLetIn = "middleware lets every caller in: who sends a command is anyone its request context allows"

layer(NodeServices.layer)("Access", (it) => {
  it.effect(
    "the lock's proved rules stay proved, its invariants hold in every sequence of up to three commands, and every act can be taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      // An empty list would require nothing; the count moves with the lock, on purpose: four aggregate rules,
      // thirty-two of the four decisions and the relation.
      expect(A.isReadonlyArrayNonEmpty(mustStayProved)).toBe(true)
      expect(mustStayProved).toHaveLength(37)
      const report = yield* Verify.replayed(Access, {
        apis: [AccessMemberApi, AccessServerApi, AccessAdminApi],
        story,
        source: new URL("../src/Access.model.ts", import.meta.url),
        depth: DEPTH,
        // The longer sequences are a test file of their own, which runs beside this one.
        walks: { count: 0 },
        lock: "./Access.lock.json",
        require: { proved: mustStayProved },
        // MailOnAdd reads its recipient through a port the search cannot follow. MailOnAdd.story.test.ts runs it.
        allow: { skipped: ["MailOnAdd"] }
      })
      const said = Verify.render(report)
      expect(Verify.verified(report), said).toBe(true)
      // Nothing left undone at the depth asked, and no rule relocked: a relocking run is not a checking run.
      expect({ depth: report.explored.depth, undone: report.undone, relocked: report.relocked }, said).toEqual({
        depth: DEPTH,
        undone: [],
        relocked: []
      })
      // What the lines above take for granted, in Verify's words: eight lines, with these three among them. Who is let in
      // is the session's, not this search's, and a decision's commit is the host's. The two invariants are read by the
      // search. Only the proof over the whole model cannot read them: it takes them as given and proves nothing of them.
      expect(report.assumptions, said).toHaveLength(8)
      expect(report.assumptions, said).toEqual(
        expect.arrayContaining([everyCallerIsLetIn, decisionsCommitTogether, countsAndClaimsArePure])
      )
    }),
    3_000_000
  )
})
