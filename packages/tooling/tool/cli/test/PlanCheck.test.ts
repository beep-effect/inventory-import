/**
 * `infra plan-check`: the guard the deploy workflow runs between a stage's plan and its deploy. The lines below are
 * the ones Alchemy's plain renderer printed (`formatPlanLines`, then `prettyLine`) at the commit `vendor/alchemy`
 * keeps, plain and with a terminal's colours: copied from a run of that function, not written from its source.
 * Not seen: a plan of a real stage. No account is reached here.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as Toml from "effect/encoding/Toml"

import type { ActionLike } from "alchemy/Action"
import { formatPlanLines } from "alchemy/Cli/LoggingCli"
import * as Plan from "alchemy/Plan"
import type { ProviderService } from "alchemy/Provider"
import type { ResourceLike } from "alchemy/Resource"
import type { State } from "alchemy/State"
import { inMemoryState } from "alchemy/State"
import { ts } from "ts-morph"

import { UnknownValue } from "@beep/schema/Wire"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { JsoncText } from "../src/Text.schema.ts"
import {
  PlanAction,
  PlanFinding,
  RepositoryResource,
  databaseResource,
  modelWorkerResource,
  planCheck,
  planFinding
} from "../src/commands/Infra/PlanCheck.check.ts"
import { githubStackSource, modelWorkerSource, stackSource, trialStackSource } from "./support/rootSources.ts"
import { inTree } from "./support/tree.ts"

const suppliesCollector = (source: string): boolean => {
  const file = ts.createSourceFile(stackSource, source, ts.ScriptTarget.Latest, true)
  const printer = ts.createPrinter({ removeComments: true })
  const memberCall: {
    (owner: string, member: string): (node: ts.Node) => node is ts.CallExpression
    (node: ts.Node, owner: string, member: string): node is ts.CallExpression
  } = dual(
    3,
    (node: ts.Node, owner: string, member: string): node is ts.CallExpression =>
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === owner &&
      node.expression.name.text === member
  )

  const visit = (node: ts.Node): true | undefined => {
    if (
      ts.isYieldExpression(node) &&
      P.isNotUndefined(node.asteriskToken) &&
      P.isNotUndefined(node.expression) &&
      memberCall(node.expression, "ModelWorker", "pipe") &&
      A.some(node.expression.arguments, (argument) => {
        if (!memberCall(argument, "Effect", "provideService")) return false
        const [service, value] = argument.arguments
        return (
          P.isNotUndefined(service) &&
          ts.isIdentifier(service) &&
          service.text === "ModelWorkerCollector" &&
          P.isNotUndefined(value) &&
          Str.replaceAll(/\s+/g, "")(printer.printNode(ts.EmitHint.Expression, value, file)) ===
            "sendsTo.pipe(modelCollectorFor,O.map((to)=>Collector.make(to)))"
        )
      })
    )
      return true
    return ts.forEachChild(node, visit)
  }
  return visit(file) === true
}

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** One line for a shell: find the telemetry container of the checkout the session is in, then join its network. */
const grafanaArgs = [
  "-c",
  A.join(
    [
      "root=$(git rev-parse --show-toplevel);",
      'id=$(docker ps -q --filter label=com.docker.compose.project.working_dir="$root/apps/inventory/telemetry" | head -n1);',
      '[ -n "$id" ] || { echo "Run bun run beep app telemetry up first" >&2; exit 1; };',
      "exec docker run --rm -i --entrypoint /app/mcp-grafana --network=container:$id",
      "-e GRAFANA_URL=http://127.0.0.1:3000 grafana/mcp-grafana:2.5.0 --transport stdio --disable-write",
      "--enabled-tools=datasource,prometheus,loki,tempo,dashboard,search"
    ],
    " "
  )
]

const readField =
  (key: string) =>
  (value: unknown): O.Option<unknown> =>
    P.hasProperty(value, key) ? O.some(value[key]) : O.none()

const matchesArgs =
  (expected: ReadonlyArray<string>) =>
  (actual: unknown): boolean =>
    A.isArray(actual) && actual.length === expected.length && A.every(actual, (arg, index) => arg === expected[index])

const matchesStdio = (entry: unknown): boolean =>
  P.hasProperty(entry, "command") &&
  P.hasProperty(entry, "args") &&
  R.size(entry) === 2 &&
  entry.command === "sh" &&
  matchesArgs(grafanaArgs)(entry.args)

const matchesOpenCode = (entry: unknown): boolean =>
  P.hasProperty(entry, "command") &&
  P.hasProperty(entry, "type") &&
  R.size(entry) === 2 &&
  entry.type === "local" &&
  matchesArgs(["sh", ...grafanaArgs])(entry.command)

layer(here)("project Grafana registrations", (it) => {
  it.effect(
    "find the checkout's own telemetry container, use the same pinned read-only launch and contain no credential settings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo

      yield* Effect.forEach(
        [".mcp.json", ".cursor/mcp.json", ".junie/mcp/mcp.json", ".agents/mcp_config.json", ".gemini/settings.json"],
        (file) =>
          repo.text(repo.join(repo.root, file)).pipe(
            Effect.map((text) => {
              const matches = UnknownValue.FromJson.decodeOption(text).pipe(
                O.flatMap(readField("mcpServers")),
                O.flatMap(readField("grafana")),
                O.exists(matchesStdio)
              )
              assertTrue(matches, file)
            })
          ),
        { concurrency: 1, discard: true }
      )
      yield* Effect.forEach(
        [".codex/config.toml", ".grok/config.toml"],
        (file) =>
          repo.text(repo.join(repo.root, file)).pipe(
            Effect.map((text) => {
              const matches = Result.getSuccess(Toml.parse(text)).pipe(
                O.flatMap(readField("mcp_servers")),
                O.flatMap(readField("grafana")),
                // Codex's file also holds the switch that keeps the server off by default.
                O.filter(P.isObject),
                O.map(Struct.omit(["enabled"])),
                O.exists(matchesStdio)
              )
              assertTrue(matches, file)
            })
          ),
        { concurrency: 1, discard: true }
      )
      const text = yield* repo.text(repo.join(repo.root, "opencode.jsonc"))
      const matches = JsoncText.decodeOption(text).pipe(
        O.flatMap(readField("mcp")),
        O.flatMap(readField("servers")),
        O.flatMap(readField("grafana")),
        O.exists(matchesOpenCode)
      )
      assertTrue(matches, "opencode.jsonc")
    })
  )
})

const printed = (...lines: ReadonlyArray<string>) =>
  A.join(
    A.map(lines, (line) => `[18:00:00.000] INFO: ${line}`),
    "\n"
  )

const rendererPlan = (empty: Plan.Plan) => {
  const provider: ProviderService = {
    list: () => Effect.succeed([]),
    reconcile: () => Effect.succeed({}),
    delete: () => Effect.void
  }
  const resource = (fqn: string): ResourceLike => ({
    Type: "PlanCheckFixture",
    FQN: fqn,
    LogicalId: A.lastNonEmpty(Str.split("/")(fqn)),
    Props: {},
    Attributes: {},
    Binding: undefined,
    Providers: undefined,
    Lookup: undefined,
    Namespace: undefined,
    RemovalPolicy: "destroy",
    Adopt: undefined,
    Mode: undefined,
    RequiresImplementation: undefined,
    FormerFqns: undefined
  })
  const task: ActionLike = {
    Kind: "action",
    Type: "PlanCheckFixture",
    Namespace: undefined,
    FQN: "Model/Backfill",
    LogicalId: "Backfill",
    Input: {},
    Captures: {},
    Run: () => Effect.void,
    Output: undefined
  }
  const pending = (resource: ResourceLike): Plan.Create => ({
    action: "create",
    resource,
    provider,
    mode: undefined,
    downstream: [],
    bindings: [],
    props: {},
    state: undefined
  })
  const kept = (resource: ResourceLike): Plan.NoopUpdate => ({
    resource,
    provider,
    action: "noop",
    mode: "live",
    downstream: [],
    bindings: [],
    state: {
      status: "created",
      resourceType: "PlanCheckFixture",
      namespace: undefined,
      fqn: resource.FQN,
      logicalId: resource.LogicalId,
      instanceId: "fixture",
      providerVersion: 0,
      downstream: [],
      bindings: [],
      props: {},
      attr: {}
    }
  })
  const plan: Plan.Plan = {
    ...empty,
    resources: {
      Database: kept(resource("Database")),
      ModelWorker: {
        ...kept(resource("ModelWorker")),
        bindings: [
          { sid: "Cron(0 0 * * *)", action: "create", data: {} },
          { sid: "Old", action: "delete", data: {} }
        ]
      },
      Namespace: kept(resource("Namespace")),
      "Namespace/Worker": pending(resource("Namespace/Worker")),
      "Namespace/New": {
        ...kept(resource("Namespace/New")),
        action: "update",
        mode: "local",
        props: {},
        renamedFrom: ["Namespace/Old", "Namespace/Before"]
      }
    },
    actions: {
      "Model/Backfill": {
        kind: "action",
        def: task,
        downstream: [],
        action: "run",
        state: undefined,
        input: {},
        forced: false
      }
    },
    defaultMode: "live"
  }
  return printed(...formatPlanLines(plan))
}

const unchanged = printed("Plan: no changes", "[Database] noop", "[SignInSecret] noop", "[Website] noop")
const update = printed("Plan: 1 to update", "[Database] noop", "[SignInSecret] noop", "[Website] update")
const first = printed("Plan: 3 to create", "[Database] create", "[SignInSecret] create", "[Website] create")
const replaced = printed("Plan: 1 to update, 1 to replace", "[Database] replace", "[Website] update")
const deleted = printed("Plan: 1 to delete", "[Database] delete", "[Website] noop")
const orphaned = printed("Plan: 1 to orphaned", "[Database] orphaned", "[Website] noop")
// As a terminal that takes colours gets it.
const coloured =
  "\u001b[33m[18:00:00.000]\u001b[39m \u001b[33mINFO\u001b[39m: \u001b[1mPlan:\u001b[22m \u001b[37m1 to replace\u001b[39m\n" +
  "\u001b[33m[18:00:00.000]\u001b[39m \u001b[33mINFO\u001b[39m: \u001b[33m[Database]\u001b[39m \u001b[37mreplace\u001b[39m"

describe("a printed plan", () => {
  it("keeps the rows when the database is made, changed in place or left alone", () => {
    expect(A.map([unchanged, update, first], planFinding)).toEqual([
      PlanFinding.cases.Keeps.make({ resources: 3 }),
      PlanFinding.cases.Keeps.make({ resources: 3 }),
      PlanFinding.cases.Keeps.make({ resources: 3 })
    ])
    expect(planFinding(printed("Plan: no resources"))).toEqual(PlanFinding.cases.Keeps.make({ resources: 0 }))
  })

  it("is refused when the database is replaced, deleted or dropped from the state, in colour too", () => {
    expect(A.map([replaced, deleted, orphaned, coloured], planFinding)).toEqual([
      PlanFinding.cases.LosesDatabase.make({ action: "replace" }),
      PlanFinding.cases.LosesDatabase.make({ action: "delete" }),
      PlanFinding.cases.LosesDatabase.make({ action: "orphaned" }),
      PlanFinding.cases.LosesDatabase.make({ action: "replace" })
    ])
  })

  it("another resource deleted or replaced is not the database's loss", () => {
    expect(
      planFinding(
        printed("Plan: 1 to replace, 1 to delete", "[Database] noop", "[Website] replace", "[Website/Old] delete")
      )
    ).toEqual(PlanFinding.cases.Keeps.make({ resources: 3 }))
    // A resource under another whose own name is the database's is not the app's database.
    expect(planFinding(printed("Plan: 1 to delete", "[Other/Database] delete", "[Database] noop"))).toEqual(
      PlanFinding.cases.Keeps.make({ resources: 2 })
    )
  })

  it("is refused when the model's Worker is replaced, deleted or dropped from the state: its objects go with it", () => {
    expect(
      A.map(["replace", "delete", "orphaned"], (action) =>
        planFinding(printed(`Plan: 1 to ${action}`, "[Database] noop", `[ModelWorker] ${action}`, "[Website] update"))
      )
    ).toEqual([
      PlanFinding.cases.LosesModels.make({ action: "replace" }),
      PlanFinding.cases.LosesModels.make({ action: "delete" }),
      PlanFinding.cases.LosesModels.make({ action: "orphaned" })
    ])
    // The database's loss is named first when a plan loses both.
    expect(planFinding(printed("Plan: 2 to delete", "[Database] delete", "[ModelWorker] delete"))).toEqual(
      PlanFinding.cases.LosesDatabase.make({ action: "delete" })
    )
  })

  it("keeps the models when the Worker is made, changed in place or left alone, whatever a backfill run does", () => {
    expect(
      A.map(
        [
          printed(
            "Plan: 4 to create",
            "[Database] create",
            "[ModelWorker] create",
            "[SignInSecret] create",
            "[Website] create"
          ),
          printed("Plan: 1 to update", "[Database] noop", "[ModelWorker] update", "[Website] noop"),
          // A model's backfill run is its own resource: made, replaced or removed, it holds no record.
          printed(
            "Plan: 1 to replace, 1 to delete",
            "[ModelWorker] noop",
            "[Usage.DomainBackfillRun] replace",
            "[ModelWorker/Usage.DomainBackfillRun] delete"
          ),
          // A resource under another whose own name is the Worker's is not the model's Worker.
          printed("Plan: 1 to delete", "[Other/ModelWorker] delete", "[ModelWorker] noop")
        ],
        planFinding
      )
    ).toEqual([
      PlanFinding.cases.Keeps.make({ resources: 4 }),
      PlanFinding.cases.Keeps.make({ resources: 3 }),
      PlanFinding.cases.Keeps.make({ resources: 3 }),
      PlanFinding.cases.Keeps.make({ resources: 2 })
    ])
  })

  it("is refused when GitHub's repository or an environment is replaced, deleted or dropped from the state", () => {
    const losses = A.cartesian(RepositoryResource.literals, PlanAction.pick(["replace", "delete", "orphaned"]).literals)
    expect(
      A.map(losses, ([resource, action]) =>
        planFinding(printed(`Plan: 1 to ${action}`, "[Main] noop", `[${resource}] ${action}`))
      )
    ).toEqual(
      A.map(losses, ([resource, action]) => PlanFinding.cases.LosesRepositorySettings.make({ resource, action }))
    )
    const refusal = render(PlanFinding.planSentence)([
      planFinding(printed("Plan: 1 to replace", "[Production] replace"))
    ])
    expect(refusal.failed).toBe(true)
    expect(
      A.join(
        A.map(refusal.lines, (line) => line.text),
        "\n"
      )
    ).toContain("the plan says [Production] replace")
  })

  it("keeps the repository's settings when they are made, adopted, changed in place or left alone", () => {
    const kept = A.cartesian(
      RepositoryResource.literals,
      PlanAction.pick(["create", "update", "adopted", "noop"]).literals
    )
    expect(
      A.map(kept, ([resource, action]) =>
        planFinding(
          printed(PlanAction.is.noop(action) ? "Plan: no changes" : `Plan: 1 to ${action}`, `[${resource}] ${action}`)
        )
      )
    ).toEqual(A.map(kept, () => PlanFinding.cases.Keeps.make({ resources: 1 })))
    // A key that leaves GitHub is not the environment it was in.
    expect(planFinding(printed("Plan: 1 to delete", "[Production] noop", "[ProductionModelKey] delete"))).toEqual(
      PlanFinding.cases.Keeps.make({ resources: 2 })
    )
  })

  it("is refused when it is no plan: a command that failed, nothing at all, or changes with no resource named", () => {
    expect(A.map(["", "error: the state store was not found", printed("Plan: 1 to replace")], planFinding)).toEqual([
      PlanFinding.cases.Unreadable.make({ why: 'no line says "Plan:"' }),
      PlanFinding.cases.Unreadable.make({ why: 'no line says "Plan:"' }),
      PlanFinding.cases.Unreadable.make({ why: "the plan names no resource" })
    ])
  })

  it("is refused when its summary counts a loss no row names, as a capture cut short or garbled does", () => {
    const unread = PlanFinding.cases.Unreadable.make({
      why: "the summary counts a loss whose row was not read, or a row one it does not count"
    })
    expect(
      A.map(
        [
          printed("Plan: 1 to update, 1 to replace", "[Main] update"),
          printed("Plan: 2 to delete", "[Main] noop", "[OldKey] delete"),
          printed("Plan: 1 to orphaned", "[Main] noop", "[Repository] orph"),
          printed("Plan: no changes", "[Main] noop", "[OldKey] delete")
        ],
        planFinding
      )
    ).toEqual([unread, unread, unread, unread])
    expect(planFinding(printed("Plan: something changed", "[Main] noop"))).toEqual(
      PlanFinding.cases.Unreadable.make({ why: "invalid plan summary" })
    )
  })

  it("fails the command on a loss and on an unreadable plan, and passes one that keeps the rows", () => {
    const failed = (text: string) => render(PlanFinding.planSentence)([planFinding(text)]).failed
    const modelsLost = printed("Plan: 1 to replace", "[ModelWorker] replace")
    expect(A.map([unchanged, update, first, replaced, deleted, orphaned, modelsLost, ""], failed)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
      true
    ])
  })

  it.effect("staging requires the managed database and model Worker to keep their state", () =>
    inTree(
      {
        "database-create.txt": printed("Plan: 1 to create", "[Database] create", "[ModelWorker] noop"),
        "model-create.txt": printed("Plan: 1 to create", "[Database] noop", "[ModelWorker] create"),
        "database-adopt.txt": printed("Plan: 1 to adopted", "[Database] adopted", "[ModelWorker] noop"),
        "missing-model.txt": unchanged,
        "missing-database.txt": printed("Plan: no changes", "[ModelWorker] noop"),
        "kept-data.txt": printed("Plan: 1 to update", "[Database] noop", "[ModelWorker] update")
      },
      Effect.gen(function* () {
        const read = (file: string) => planCheck({ file, requireExistingData: true })
        const databaseCreate = yield* read("database-create.txt")
        expect(databaseCreate).toEqual([PlanFinding.cases.LosesDatabase.make({ action: "create" })])
        const modelCreate = yield* read("model-create.txt")
        expect(modelCreate).toEqual([PlanFinding.cases.LosesModels.make({ action: "create" })])
        const databaseAdopt = yield* read("database-adopt.txt")
        expect(databaseAdopt).toEqual([PlanFinding.cases.LosesDatabase.make({ action: "adopted" })])
        const missingModel = yield* read("missing-model.txt")
        expect(missingModel).toEqual([
          PlanFinding.cases.Unreadable.make({ why: "the plan does not show an existing ModelWorker resource" })
        ])
        const missingDatabase = yield* read("missing-database.txt")
        expect(missingDatabase).toEqual([
          PlanFinding.cases.Unreadable.make({ why: "the plan does not show an existing Database resource" })
        ])
        const keptData = yield* read("kept-data.txt")
        expect(keptData).toEqual([PlanFinding.cases.Keeps.make({ resources: 2 })])
      })
    )
  )

  it.effect("staging refuses malformed, ambiguous and inconsistent plans", () => {
    const kept = ["[Database] noop", "[ModelWorker] noop"]
    const files = {
      "summary.txt": printed("Plan: something changed", ...kept),
      "second-summary.txt": printed("Plan: no changes", ...kept, "Plan: no changes"),
      "duplicate-database.txt": printed("Plan: no changes", ...kept, "[Database] noop"),
      "duplicate-model.txt": printed("Plan: no changes", ...kept, "[ModelWorker] noop"),
      "unknown-row.txt": printed("Plan: no changes", ...kept, "[Website] retire"),
      "truncated-row.txt": printed("Plan: 1 to update", ...kept, "[Website] up"),
      "truncated-plan.txt": printed("Plan: 1 to update", ...kept),
      "unexpected-change.txt": printed("Plan: no changes", ...kept, "[Website] update"),
      "truncated-binding.txt": printed("Plan: 1 binding changes", ...kept),
      "truncated-task.txt": printed("Plan: 1 tasks", ...kept, "[Backfill] run"),
      "orphan-binding.txt": printed("Plan: 1 binding changes", ...kept, "[Website/Old] unbind"),
      "unexpected-task.txt": printed("Plan: no changes", ...kept, "[Backfill] run [action]"),
      "database-task.txt": printed("Plan: 1 tasks", "[ModelWorker] noop", "[Database] run [action]")
    }
    return inTree(
      files,
      Effect.forEach(
        R.keys(files),
        (file) =>
          Effect.map(planCheck({ file, requireExistingData: true }), (findings) =>
            expect(PlanFinding.guards.Unreadable(findings[0]), file).toBe(true)
          ),
        { discard: true, concurrency: 1 }
      )
    )
  })

  it.effect("reads the plan from the file the workflow wrote it to", () =>
    inTree(
      { "plan.txt": replaced },
      Effect.map(planCheck({ file: "plan.txt", requireExistingData: false }), (findings) =>
        expect(findings).toEqual([PlanFinding.cases.LosesDatabase.make({ action: "replace" })])
      )
    )
  )
})

layer(inMemoryState())("the pinned Alchemy formatter", (it) => {
  it.effect(
    "staging accepts bindings, tasks, namespaces and mode notes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, State> {
      const empty = yield* Plan.make({
        name: "plan-check-fixture",
        stage: "staging",
        resources: {},
        bindings: {},
        actions: {},
        output: undefined
      })
      yield* inTree(
        { "plan.txt": rendererPlan(empty) },
        Effect.map(planCheck({ file: "plan.txt", requireExistingData: true }), (findings) =>
          expect(render(PlanFinding.planSentence)(findings).failed).toBe(false)
        )
      )
    })
  )
})

layer(here)("the database the guard names", (it) => {
  it.effect(
    "is the stack's own name for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const stack = yield* repo.text(repo.join(repo.root, stackSource))
      expect(Str.includes(`Cloudflare.D1.Database("${databaseResource}"`)(stack)).toBe(true)
    })
  )
})

layer(here)("the repository and the environments the guard names", (it) => {
  it.effect(
    "are the ones GitHub's stacks declare, every environment among them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const stacks = yield* Effect.forEach(
        [githubStackSource, trialStackSource],
        (path) => repo.text(repo.join(repo.root, path)),
        { concurrency: 1 }
      )
      const declared = A.filterMap(
        A.fromIterable(Str.matchAll(/GitHub\.(?:Repository|Environment)\("([^"]+)"/g)(A.join(stacks, "\n"))),
        Filter.fromPredicateOption((found) => O.fromUndefinedOr(found[1]))
      )
      expect(A.sort(declared, Order.String)).toEqual(A.sort(RepositoryResource.literals, Order.String))
    })
  )
})

layer(here)("the model's Worker the guard names", (it) => {
  it.effect(
    "is the Worker's own name for itself, which the stack yields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const worker = yield* repo.text(repo.join(repo.root, modelWorkerSource))
      expect(
        Str.match(/extends Cloudflare\.Worker<\w+>\(\)\(\s*"([^"]+)"/)(worker).pipe(
          O.flatMap((found) => O.fromUndefinedOr(found[1]))
        )
      ).toEqual(O.some(modelWorkerResource))
      const stack = yield* repo.text(repo.join(repo.root, stackSource))
      expect(Str.includes("yield* ModelWorker.pipe(")(stack)).toBe(true)
    })
  )

  // The Worker's collector defaults to none (the model app's `Telemetry.layer.ts`), so a stack that stopped handing it one
  // would still type-check and staging and production would send none of the Worker's own telemetry. Which collector
  // a stage hands is the stage's rule (`modelCollectorFor`, held by the infrastructure package's `StagePlan.test.ts`); here, that the
  // stack hands it to the Worker it yields.
  it.effect(
    "is handed the stage's collector by the stack, by the site's rule",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const stack = yield* repo.text(repo.join(repo.root, stackSource))
      expect(suppliesCollector(stack)).toBe(true)
    })
  )
})

it("rejects a collector that appears only in a comment", () => {
  expect(
    suppliesCollector(`
    function* stack() {
      yield* ModelWorker.pipe(
        /* Effect.provideService(ModelWorkerCollector, sendsTo.pipe(modelCollectorFor,
          O.map((to) => Collector.make(to)))), */
        Effect.provideService(ModelWorkerCollector, O.none())
      )
    }
  `)
  ).toBe(false)
})
