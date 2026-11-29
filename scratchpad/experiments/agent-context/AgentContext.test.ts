// Which shape of "an agent may be acting" the prover reads. For each shape of `shapes/`: the proof of its three rules
// with the paths it checked, Verify's verdict on the aggregate, three mutants (the agent's cap removed from `decide`;
// the agent never named on the event; an agent named when a person acted alone) held against the proof and against the stories, and four stories on the memory
// host: a person alone, an agent for them, an agent capped at viewer, a viewer. What each expectation states is what
// the run printed; NOTE.md and research 10 of the alchemy-domain exploration say what follows from it.
import * as Prove from "@alchemy.run/domain/Prove"
import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { AgentRun } from "@inventory/kernel/AgentRun"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Str from "effect/String"
import { AskRecorded, NotPermitted, type Run } from "./Shared.schema.ts"
import * as AlwaysSecond from "./shapes/AlwaysSecond.aggregate.ts"
import * as FlatInActor from "./shapes/FlatInActor.aggregate.ts"
import * as NoAgent from "./shapes/NoAgent.aggregate.ts"
import * as OptionalKeyInActor from "./shapes/OptionalKeyInActor.aggregate.ts"
import * as OptionalKeyKernelRun from "./shapes/OptionalKeyKernelRun.aggregate.ts"
import * as OptionalSecond from "./shapes/OptionalSecond.aggregate.ts"
import * as OptionInActor from "./shapes/OptionInActor.aggregate.ts"

const suggester: Run = { agent: "Suggestions", maxRole: "editor" }
const held: Run = { agent: "Suggestions", maxRole: "viewer" }
const refused = Story.rejected(NotPermitted.make({ required: "editor" }))
const byDana = AskRecorded.make({ by: "dana" })
const byDanaThroughSuggestions = AskRecorded.make({ by: "dana", agent: "Suggestions" })

/** Whether a story failed: the model did something the story does not say. */
const failed = <X, E>(story: Effect.Effect<X, E>): Effect.Effect<boolean> => Effect.map(Effect.exit(story), Exit.isFailure)

/** The four stories of a shape, each as whether it failed. */
interface Scenes {
  readonly alone: Effect.Effect<boolean>
  readonly withAgent: Effect.Effect<boolean>
  readonly capped: Effect.Effect<boolean>
  readonly viewer: Effect.Effect<boolean>
}

const optionalSecond = (m: typeof OptionalSecond): Scenes => {
  const story = Story.make(m.Trial, {})
  const ledger = m.Ledger.ref("l1")
  const ask = Story.when(m.RecordAsk.make({ ledgerId: "l1" }))
  const dana = Story.provide(m.CurrentActor, { memberId: "dana", role: "editor" })
  return {
    alone: failed(story(dana, ask, Story.then(ledger, byDana))),
    withAgent: failed(story(dana, Story.provide(m.CurrentAgent, suggester), ask, Story.then(ledger, byDanaThroughSuggestions))),
    capped: failed(story(dana, Story.provide(m.CurrentAgent, held), ask, refused)),
    viewer: failed(story(Story.provide(m.CurrentActor, { memberId: "vic", role: "viewer" }), ask, refused))
  }
}

const alwaysSecond = (m: typeof AlwaysSecond): Scenes => {
  const story = Story.make(m.Trial, {})
  const ledger = m.Ledger.ref("l1")
  const ask = Story.when(m.RecordAsk.make({ ledgerId: "l1" }))
  const dana = Story.provide(m.CurrentActor, { memberId: "dana", role: "editor" })
  const nobody = Story.provide(m.CurrentAgent, O.none())
  return {
    alone: failed(story(dana, nobody, ask, Story.then(ledger, byDana))),
    withAgent: failed(story(
      dana,
      Story.provide(m.CurrentAgent, O.some(suggester)),
      ask,
      Story.then(ledger, byDanaThroughSuggestions)
    )),
    capped: failed(story(dana, Story.provide(m.CurrentAgent, O.some(held)), ask, refused)),
    viewer: failed(story(Story.provide(m.CurrentActor, { memberId: "vic", role: "viewer" }), nobody, ask, refused))
  }
}

const optionInActor = (m: typeof OptionInActor): Scenes => {
  const story = Story.make(m.Trial, {})
  const ledger = m.Ledger.ref("l1")
  const ask = Story.when(m.RecordAsk.make({ ledgerId: "l1" }))
  const as = (memberId: string, role: "viewer" | "editor", agent: O.Option<Run>) =>
    Story.provide(m.CurrentActor, { memberId, role, agent })
  return {
    alone: failed(story(as("dana", "editor", O.none()), ask, Story.then(ledger, byDana))),
    withAgent: failed(story(as("dana", "editor", O.some(suggester)), ask, Story.then(ledger, byDanaThroughSuggestions))),
    capped: failed(story(as("dana", "editor", O.some(held)), ask, refused)),
    viewer: failed(story(as("vic", "viewer", O.none()), ask, refused))
  }
}

const optionalKeyInActor = (m: typeof OptionalKeyInActor): Scenes => {
  const story = Story.make(m.Trial, {})
  const ledger = m.Ledger.ref("l1")
  const ask = Story.when(m.RecordAsk.make({ ledgerId: "l1" }))
  return {
    alone: failed(story(
      Story.provide(m.CurrentActor, { memberId: "dana", role: "editor" }),
      ask,
      Story.then(ledger, byDana)
    )),
    withAgent: failed(story(
      Story.provide(m.CurrentActor, { memberId: "dana", role: "editor", agent: suggester }),
      ask,
      Story.then(ledger, byDanaThroughSuggestions)
    )),
    capped: failed(story(Story.provide(m.CurrentActor, { memberId: "dana", role: "editor", agent: held }), ask, refused)),
    viewer: failed(story(Story.provide(m.CurrentActor, { memberId: "vic", role: "viewer" }), ask, refused))
  }
}

const optionalKeyKernelRun = (m: typeof OptionalKeyKernelRun): Scenes => {
  const story = Story.make(m.Trial, {})
  const ledger = m.Ledger.ref("l1")
  const ask = Story.when(m.RecordAsk.make({ ledgerId: "l1" }))
  return {
    alone: failed(story(
      Story.provide(m.CurrentActor, { memberId: "dana", role: "editor" }),
      ask,
      Story.then(ledger, byDana)
    )),
    withAgent: failed(story(
      Story.provide(m.CurrentActor, { memberId: "dana", role: "editor", agent: AgentRun.make(suggester) }),
      ask,
      Story.then(ledger, byDanaThroughSuggestions)
    )),
    capped: failed(story(
      Story.provide(m.CurrentActor, { memberId: "dana", role: "editor", agent: AgentRun.make(held) }),
      ask,
      refused
    )),
    viewer: failed(story(Story.provide(m.CurrentActor, { memberId: "vic", role: "viewer" }), ask, refused))
  }
}

const flatInActor = (m: typeof FlatInActor): Scenes => {
  const story = Story.make(m.Trial, {})
  const ledger = m.Ledger.ref("l1")
  const ask = Story.when(m.RecordAsk.make({ ledgerId: "l1" }))
  const as = (memberId: string, role: "viewer" | "editor", agent: string, agentMaxRole: "viewer" | "editor") =>
    Story.provide(m.CurrentActor, { memberId, role, agent, agentMaxRole })
  return {
    alone: failed(story(as("dana", "editor", "", "viewer"), ask, Story.then(ledger, byDana))),
    withAgent: failed(story(as("dana", "editor", "Suggestions", "editor"), ask, Story.then(ledger, byDanaThroughSuggestions))),
    capped: failed(story(as("dana", "editor", "Suggestions", "viewer"), ask, refused)),
    viewer: failed(story(as("vic", "viewer", "", "viewer"), ask, refused))
  }
}

/** The module of a shape, as the proof and a mutant's stories need it. */
interface Module {
  readonly Ledger: Parameters<typeof Prove.report>[0]
}

/** One change to a shape's source: the text that goes, and what stands there instead. */
type Change = readonly [from: string, to: string]

interface Shape<M extends Module> {
  readonly name: string
  readonly module: M
  readonly scenes: (module: M) => Scenes
  /** The agent's cap taken out of `decide`. */
  readonly cap: Change
  /** The event never names the agent. */
  readonly field: Change
  /** The event names an agent when a person acted alone. */
  readonly alone: Change
}

const shape = <M extends Module>(given: Shape<M>): Shape<M> => given

const sourceOf = (name: string) => new URL(`./shapes/${name}.aggregate.ts`, import.meta.url)

/** A report as lines to compare: each rule with the verdict's own word, then the paths checked and compared. */
const said = (report: Prove.Report): ReadonlyArray<string> => [
  ...A.flatMap(report.transitions, (rule) =>
    A.map(rule.commands, (proof) => `${proof.verdict._tag}  ${rule.name}  (${proof.paths} paths)`)
  ),
  ...A.map(report.commands, (command) => `${command.command}: ${command.paths} paths, accepted ${command.accepted}`),
  `compared with the real code on ${report.agreement.compared} paths, ${report.agreement.differs.length} differ`,
  ...A.map(report.unread, (unread) => `unread: ${unread}`)
]

/** Writes a shape's source with one change made, beside the shapes, and loads it. */
const mutant = Effect.fnUntraced(function* <M extends Module>(given: Shape<M>, kind: "cap" | "field" | "alone") {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(sourceOf(given.name).pathname)
  const [from, to] = given[kind]
  expect(Str.includes(from)(text), `${given.name} holds the text the ${kind} mutant changes`).toBe(true)
  const url = new URL(`./mutants/${given.name}.${kind}.aggregate.ts`, import.meta.url)
  yield* fs.makeDirectory(new URL("./mutants/", import.meta.url).pathname, { recursive: true })
  yield* fs.writeFileString(url.pathname, Str.replace(from, to)(text))
  // The mutant is the shape's own file with one expression changed, so it has the shape's exports.
  const module: M = yield* Effect.promise(() => import(/* @vite-ignore */ url.href))
  const report = yield* Prove.report(module.Ledger, { source: url })
  return { module, report }
})

const twoPart = "O.isSome(agent) ? { by: actor.memberId, agent: agent.value.agent } : { by: actor.memberId }"

const optionalSecondShape = shape({
  name: "OptionalSecond",
  module: OptionalSecond,
  scenes: optionalSecond,
  cap: [' || (O.isSome(agent) && agent.value.maxRole === "viewer")', ""],
  field: [twoPart, "{ by: actor.memberId }"],
  alone: [": { by: actor.memberId }", ': { by: actor.memberId, agent: "nobody" }']
})

/** A shape whole: its proof, Verify, its stories, and each mutant against the proof and the stories. */
const whole = Effect.fnUntraced(function* <M extends Module>(given: Shape<M>) {
  const report = yield* Prove.report(given.module.Ledger, { source: sourceOf(given.name) })
  const verified = yield* Effect.exit(Verify.aggregate(given.module.Ledger, { source: sourceOf(given.name) }))
  const scenes = given.scenes(given.module)
  const stories = {
    alone: yield* scenes.alone,
    withAgent: yield* scenes.withAgent,
    capped: yield* scenes.capped,
    viewer: yield* scenes.viewer
  }
  const cap = yield* mutant(given, "cap")
  const field = yield* mutant(given, "field")
  const alone = yield* mutant(given, "alone")
  const found = {
    shape: given.name,
    proof: said(report),
    verified: Exit.isSuccess(verified),
    storiesFailing: stories,
    capRemoved: {
      proof: A.filter(said(cap.report), (line) => !Str.startsWith("Proved")(line)),
      cappedStoryFails: yield* given.scenes(cap.module).capped
    },
    agentNeverNamed: {
      proof: A.filter(said(field.report), (line) => !Str.startsWith("Proved")(line)),
      withAgentStoryFails: yield* given.scenes(field.module).withAgent
    },
    agentNamedWhenAlone: {
      proof: A.filter(said(alone.report), (line) => !Str.startsWith("Proved")(line)),
      aloneStoryFails: yield* given.scenes(alone.module).alone
    }
  }
  return found
  })

/** A shape the prover reads, with what must hold of it: all proved, every story as written, every mutant caught twice. */
const proves = <M extends Module>(given: Shape<M>, paths: number) => ({
  name: `${given.name}: proved with and without an agent, each mutant caught by a rule and by a story`,
  run: Effect.gen(function* () {
    const found = yield* whole(given)
    expect(found.proof).toEqual([
      `Proved  AViewerChangesNothing  (${paths} paths)`,
      `Proved  AnAgentActsNoHigherThanItsRole  (${paths} paths)`,
      `Proved  TheRecordNamesWhoActed  (${paths} paths)`,
      `RecordAsk: ${paths} paths, accepted true`,
      `compared with the real code on ${paths} paths, 0 differ`
    ])
    expect(found.verified).toBe(true)
    expect(found.storiesFailing).toEqual({ alone: false, withAgent: false, capped: false, viewer: false })
    expect(A.filter(found.capRemoved.proof, Str.startsWith("Violated"))).toEqual([
      `Violated  AnAgentActsNoHigherThanItsRole  (${paths} paths)`
    ])
    expect(found.capRemoved.cappedStoryFails).toBe(true)
    expect(A.filter(found.agentNeverNamed.proof, Str.startsWith("Violated"))).toEqual([
      `Violated  TheRecordNamesWhoActed  (${paths} paths)`
    ])
    expect(found.agentNeverNamed.withAgentStoryFails).toBe(true)
    expect(A.filter(found.agentNamedWhenAlone.proof, Str.startsWith("Violated"))).toEqual([
      `Violated  TheRecordNamesWhoActed  (${paths} paths)`
    ])
    expect(found.agentNamedWhenAlone.aloneStoryFails).toBe(true)
  })
})

/** Every shape the prover reads: each holds the same four stories, the same three rules and the same two mutants. */
const read = [
  proves({
    name: "AlwaysSecond",
    module: AlwaysSecond,
    scenes: alwaysSecond,
    cap: [' || (O.isSome(agent) && agent.value.maxRole === "viewer")', ""],
    field: [twoPart, "{ by: actor.memberId }"],
    alone: [": { by: actor.memberId }", ': { by: actor.memberId, agent: "nobody" }']
  }, 10),
  proves({
    name: "OptionInActor",
    module: OptionInActor,
    scenes: optionInActor,
    cap: [' || (O.isSome(actor.agent) && actor.agent.value.maxRole === "viewer")', ""],
    field: [
      "O.isSome(actor.agent) ? { by: actor.memberId, agent: actor.agent.value.agent } : { by: actor.memberId }",
      "{ by: actor.memberId }"
    ],
    alone: [": { by: actor.memberId }", ': { by: actor.memberId, agent: "nobody" }']
  }, 9),
  proves({
    name: "OptionalKeyInActor",
    module: OptionalKeyInActor,
    scenes: optionalKeyInActor,
    cap: [' || (actor.agent !== undefined && actor.agent.maxRole === "viewer")', ""],
    field: [
      "actor.agent === undefined ? { by: actor.memberId } : { by: actor.memberId, agent: actor.agent.agent }",
      "{ by: actor.memberId }"
    ],
    alone: ["? { by: actor.memberId } :", '? { by: actor.memberId, agent: "nobody" } :']
  }, 9),
  proves({
    name: "OptionalKeyKernelRun",
    module: OptionalKeyKernelRun,
    scenes: optionalKeyKernelRun,
    cap: [' || (actor.agent !== undefined && actor.agent.maxRole === "viewer")', ""],
    field: [
      "actor.agent === undefined ? { by: actor.memberId } : { by: actor.memberId, agent: actor.agent.agent }",
      "{ by: actor.memberId }"
    ],
    alone: ["? { by: actor.memberId } :", '? { by: actor.memberId, agent: "nobody" } :']
  }, 9),
  proves({
    name: "FlatInActor",
    module: FlatInActor,
    scenes: flatInActor,
    cap: [' || (actor.agent !== "" && actor.agentMaxRole === "viewer")', ""],
    field: [
      'actor.agent === "" ? { by: actor.memberId } : { by: actor.memberId, agent: actor.agent }',
      "{ by: actor.memberId }"
    ],
    alone: ["? { by: actor.memberId } :", '? { by: actor.memberId, agent: "nobody" } :']
  }, 9)
]


layer(NodeServices.layer)("agent-context", (it) => {
  it.effect(
    "the control, with no agent anywhere",
    Effect.fnUntraced(function* () {
      const report = yield* Prove.report(NoAgent.Ledger, { source: sourceOf("NoAgent") })
      expect(said(report)).toEqual([
        "Proved  AViewerChangesNothing  (3 paths)",
        "Proved  TheRecordNamesWhoActed  (3 paths)",
        "RecordAsk: 3 paths, accepted true",
        "compared with the real code on 3 paths, 0 differ"
      ])
    }),
    300_000
  )

  it.effect(
    "an optional second context read with Effect.serviceOption runs on the memory host and is not read by the prover",
    Effect.fnUntraced(function* () {
      const found = yield* whole(optionalSecondShape)
      // The model itself is right: the four stories pass.
      expect(found.storiesFailing).toEqual({ alone: false, withAgent: false, capped: false, viewer: false })
      // Nothing of it is proved: every rule is NotTranslated, and no path was checked.
      expect(found.proof).toEqual([
        "NotTranslated  AViewerChangesNothing  (1 paths)",
        "NotTranslated  AnAgentActsNoHigherThanItsRole  (1 paths)",
        "NotTranslated  TheRecordNamesWhoActed  (1 paths)",
        "RecordAsk: 1 paths, accepted undefined",
        "compared with the real code on 0 paths, 0 differ"
      ])
      expect(found.verified).toBe(false)
      // So no mutant is seen by the proof: only the stories hold them.
      expect(found.capRemoved.proof).toEqual(found.proof)
      expect(found.capRemoved.cappedStoryFails).toBe(true)
      expect(found.agentNeverNamed.withAgentStoryFails).toBe(true)
      expect(found.agentNamedWhenAlone.aloneStoryFails).toBe(true)
      // The words the report gives for it.
      const report = yield* Prove.report(OptionalSecond.Ledger, { source: sourceOf("OptionalSecond") })
      expect(Prove.render(report)).toContain("calls Effect.serviceOption, which the prover has no model for")
    }),
    300_000
  )

  for (const given of read) it.effect(given.name, () => given.run, 300_000)

  it.effect(
    "the mutants are not kept",
    Effect.fnUntraced(function* () {
      const fs = yield* FileSystem.FileSystem
      yield* fs.remove(new URL("./mutants/", import.meta.url).pathname, { recursive: true, force: true })
    })
  )
})
