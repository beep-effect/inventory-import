import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  BlockFilesFinding,
  blockFiles,
  blockFilesLedger,
  blockFilesRules,
  heldToLedger,
  holdsIn,
  readWhole
} from "../src/commands/Laws/BlockFiles.check.ts"
import type { Layer as KindLayer } from "../src/commands/Laws/Kinds.schema.ts"
import { Standing, ledgerReadsFile } from "../src/commands/Laws/internal/ledger.ts"
import { readModuleImports, stateFileOf } from "../src/commands/Laws/internal/stateFilesCode.ts"
import { noticesFolder, pageHeaderSource, stateWholeReaders, viewsSource } from "./support/rootSources.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/**
 * The law's report, in a repository whose main holds the tree: its ledger is compared with main's, so the tree is a
 * git repository first.
 */
const judged = Effect.andThen(onMain(), Effect.map(blockFiles(), render(BlockFilesFinding.blockFilesSentence)))

/** The repository this test runs in, for the pilot's real files. */
const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

const domain = 'import * as Domain from "@alchemy.run/domain"\n'

const context = 'import * as Context from "effect/Context"\n'
const schema = 'import * as S from "effect/Schema"\n'

// A domain package and a contract package, every block in the file its kind is kept in.
const placed = {
  "packages/shop/domain/package.json": json({ name: "@x/shop-model", beep: { layer: "domain" } }),
  // An aggregate and a decision each hold a rejection beside them; a command and an event have files of their own.
  "packages/shop/domain/src/Basket/Basket.aggregate.ts": `${domain}export class Closed extends Domain.Rejection("Closed", {}) {}\nexport class Basket extends Domain.Aggregate("Basket", {}) {}\n`,
  "packages/shop/domain/src/Basket/commands/Open.command.ts": `${domain}export class Command extends Domain.Command("Open", {}) {}\nexport const decide = () => []\n`,
  "packages/shop/domain/src/Basket/events/Opened.event.ts": `${domain}export class Event extends Domain.Event("Opened", {}) {}\nexport const evolve = () => ({})\n`,
  "packages/shop/domain/src/Basket/Checkout.decision.ts": `${domain}import * as Pay from "./commands/Pay.command.ts"\nexport class Short extends Domain.Rejection("Short", {}) {}\nexport class Checkout extends Domain.Decision(Pay.Command, {}) {}\n`,
  "packages/shop/domain/src/Basket/commands/Pay.command.ts": `${domain}export class Command extends Domain.Command("Pay", {}) {}\nexport const decide = () => []\n`,
  "packages/shop/domain/src/Basket/events/Paid.event.ts": `${domain}export class Event extends Domain.Event("Paid", {}) {}\nexport const evolve = () => ({})\n`,
  "packages/shop/domain/src/Basket/commands/Add.command.ts": `${domain}export class Command extends Domain.Command("Add", {}) {}\nexport class Added extends Domain.Event("Added", {}) {}\nexport class Full extends Domain.Rejection("Full", {}) {}\nexport const decide = () => []\n`,
  "packages/shop/domain/src/Basket/NotOpen.rejection.ts": `${domain}export class NotOpen extends Domain.Rejection("NotOpen", {}) {}\n`,
  "packages/shop/domain/src/Basket/BasketStore.port.ts": `${context}export class BasketStore extends Context.Service<BasketStore, {}>()("BasketStore") {}\n`,
  "packages/shop/domain/src/Basket/Watch.policy.ts": `${domain}export class Watch extends Domain.Policy("Watch", {}) {}\n`,
  "packages/shop/domain/src/Basket/Totals.view.ts":
    'import * as View from "@alchemy.run/domain/View"\nexport class Totals extends View.make("Totals", {}) {}\n',
  "packages/shop/domain/src/Session.middleware.ts":
    'import * as RpcMiddleware from "effect/rpc/RpcMiddleware"\nexport class Session extends RpcMiddleware.Service<Session>()("Session", {}) {}\n',
  // A model with the relations it lists, and a request context with the schema it carries.
  "packages/shop/domain/src/Shop.model.ts": `${domain}export class Shop extends Domain.Model("Shop", { relations: { Owns: Domain.Relation({}) } }) {}\n`,
  "packages/shop/domain/src/Actor/Actor.context.ts": `${domain}${schema}export const Actor = S.Struct({})\nexport class CurrentActor extends Domain.RequestContext<CurrentActor>()("CurrentActor", Actor) {}\n`,
  // Words that name a block in a comment and a string are not a block.
  "packages/shop/domain/src/Words.rules.ts":
    '// Domain.Policy("Watch")\nexport const said = "Domain.View(\\"Totals\\")"\n',
  "packages/shop/domain/src/Shop.story.test.ts": `${domain}export class Trial extends Domain.Saga("Trial", {}) {}\n`,
  "packages/shop/contract/package.json": json({ name: "@x/shop-contract", beep: { layer: "contract" } }),
  "packages/shop/contract/src/Basket.payload.ts": `${schema}export const Add = S.Struct({})\n`,
  // A contract's command beside its payload, its external system, and a gateway it keeps.
  "packages/shop/contract/src/Basket/commands/Add.command.ts": `${domain}${schema}export const AddInput = S.Struct({})\nexport class Command extends Domain.Command("Add", { input: AddInput }) {}\n`,
  "packages/shop/contract/src/Pricing.external.ts": `${domain}export class Pricing extends Domain.ExternalSystem("Pricing", {}) {}\n`,
  "packages/shop/contract/src/Allowance.port.ts": `${context}export class Allowance extends Context.Service<Allowance, {}>()("Allowance") {}\n`
}

describe("laws block-files", () => {
  it.effect(
    "passes when every block is in the file its ending names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(placed, judged)
      expect(printed(report)).toEqual([
        "out: block-files:check OK  19 files in 2 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  it.effect(
    "holds only the canonical entry as a host's .main.ts file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const host = {
        "packages/shop/host/package.json": json({ name: "@x/shop-host", beep: { layer: "host" } }),
        "packages/shop/host/src/bin.main.ts": "export {}"
      }
      const accepted = yield* inTree(host, judged)
      expect(accepted.failed).toBe(false)
      const refused = yield* inTree(
        {
          ...host,
          "packages/shop/host/src/internal/Other.main.ts": "export {}",
          "packages/shop/host/src/nested/bin.main.ts": "export {}"
        },
        judged
      )
      expect(A.drop(printed(refused), 1)).toEqual([
        "err:   packages/shop/host/src/internal/Other.main.ts ends .main.ts outside the host's CLI entry: keep the process entry at src/bin.main.ts",
        "err:   packages/shop/host/src/nested/bin.main.ts ends .main.ts outside the host's CLI entry: keep the process entry at src/bin.main.ts"
      ])
    })
  )

  // Each case below passed before the law held every kind of block to its file.
  it.effect(
    "refuses an aggregate, a decision, a model or a request context outside its own ending",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Shop.rules.ts": `${domain}export class Shop extends Domain.Aggregate("Shop", {}) {}\n`,
          "packages/shop/domain/src/Cart.rules.ts": `${domain}export class Cart extends Domain.Aggregate("Cart", {}) {}\nexport type Lines = typeof Cart.Type\nexport const empty = (n: number): boolean => n === 0\n`,
          "packages/shop/domain/src/Refund.handler.ts": `${domain}export class Refund extends Domain.Decision(Refund, {}) {}\n`,
          "packages/shop/domain/src/Store.aggregate.ts": `${domain}export class Store extends Domain.Aggregate("Store", {}) {}\nexport class Mall extends Domain.Model("Mall", {}) {}\n`,
          "packages/shop/domain/src/Who.rules.ts": `${domain}export class Who extends Domain.RequestContext<Who>()("Who", {}) {}\n`
        },
        judged
      )
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Cart.rules.ts:2 declares Cart with Domain.Aggregate: move it to Cart.aggregate.ts, beside this file",
        "err:   packages/shop/domain/src/Refund.handler.ts:2 declares Refund with Domain.Decision: rename the file to Refund.decision.ts",
        "err:   packages/shop/domain/src/Shop.rules.ts:2 declares Shop with Domain.Aggregate: rename the file to Shop.aggregate.ts",
        "err:   packages/shop/domain/src/Store.aggregate.ts:3 declares Mall with Domain.Model: move it to Mall.model.ts, beside this file",
        "err:   packages/shop/domain/src/Who.rules.ts:2 declares Who with Domain.RequestContext: rename the file to Who.context.ts"
      ])
    })
  )

  it.effect(
    "keeps a model's command file to its command, events and rejections, and refuses a port there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/commands/Add.command.ts": `${domain}${context}export class Command extends Domain.Command("Add", {}) {}\nexport const decide = () => []\nexport class Shop extends Domain.Model("Shop", {}) {}\nexport class Prices extends Context.Service<Prices, {}>()("Prices") {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Basket/commands/Add.command.ts:5 declares Shop with Domain.Model: move it to ../Shop.model.ts",
        "err:   packages/shop/domain/src/Basket/commands/Add.command.ts:6 declares Prices with Context.Service: move it to ../Prices.port.ts"
      ])
    })
  )

  it.effect(
    "sends an event to a file of its own, a rejection to its command's file, and a relation to the package's model",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/Open.rules.ts": `${domain}export class Open extends Domain.Command("Open", {}) {}\nexport class Opened extends Domain.Event("Opened", {}) {}\nexport class Shut extends Domain.Rejection("Shut", {}) {}\n`,
          "packages/shop/domain/src/Basket/Lost.rules.ts": `${domain}export class Lost extends Domain.Event("Lost", {}) {}\nexport class Gone extends Domain.Rejection("Gone", {}) {}\n`,
          "packages/shop/domain/src/Basket/Links.aggregate.ts": `${domain}export class Links extends Domain.Aggregate("Links", {}) {}\nexport const owns = Domain.Relation({})\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Basket/Links.aggregate.ts:3 declares owns with Domain.Relation: move it into the relations of the model in packages/shop/domain/src/Shop.model.ts",
        "err:   packages/shop/domain/src/Basket/Lost.rules.ts:2 declares Lost with Domain.Event: move it to events/Lost.event.ts",
        "err:   packages/shop/domain/src/Basket/Lost.rules.ts:3 declares Gone with Domain.Rejection: move it to Gone.rejection.ts, beside this file",
        "err:   packages/shop/domain/src/Basket/Open.rules.ts:2 declares Open with Domain.Command: move it to commands/Open.command.ts",
        "err:   packages/shop/domain/src/Basket/Open.rules.ts:3 declares Opened with Domain.Event: move it to events/Opened.event.ts",
        "err:   packages/shop/domain/src/Basket/Open.rules.ts:4 declares Shut with Domain.Rejection: move it to commands/Open.command.ts, with the command that records it"
      ])
    })
  )

  it.effect(
    "refuses a contract's command outside .command.ts, renaming only a file that holds nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/contract/src/Basket/Add.payload.ts": `${domain}export class Add extends Domain.Command("Add", {}) {}\n`,
          "packages/shop/contract/src/Basket/Edit.payload.ts": `${domain}${schema}export const EditInput = S.Struct({})\nexport class Edit extends Domain.Command("Edit", { input: EditInput }) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/contract/src/Basket/Add.payload.ts:2 declares Add with Domain.Command: rename the file to Add.command.ts",
        "err:   packages/shop/contract/src/Basket/Edit.payload.ts:4 declares Edit with Domain.Command: move it to commands/Edit.command.ts"
      ])
    })
  )

  it.effect(
    "refuses any other block of the library in a contract, naming its file in the domain package",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/contract/src/Watch.view.ts": `${domain}export class Watch extends Domain.Policy("Watch", {}) {}\n`,
          "packages/shop/contract/src/Basket/Basket.read.ts": `${domain}export class Basket extends Domain.Aggregate("Basket", {}) {}\nexport class Opened extends Domain.Event("Opened", {}) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/contract/src/Basket/Basket.read.ts:2 declares Basket with Domain.Aggregate: a contract declares no Domain.Aggregate: move it to packages/shop/domain/src/Basket/Basket.aggregate.ts",
        "err:   packages/shop/contract/src/Basket/Basket.read.ts:3 declares Opened with Domain.Event: a contract declares a Domain.Event only beside its command, in .command.ts: move it to the file of the command that records it",
        "err:   packages/shop/contract/src/Watch.view.ts ends .view.ts, a kind a contract does not hold: move it to the domain package of its context, or give it the ending of what it is",
        "err:   packages/shop/contract/src/Watch.view.ts:2 declares Watch with Domain.Policy: a contract declares no Domain.Policy: move it to packages/shop/domain/src/Watch.policy.ts"
      ])
    })
  )

  it.effect(
    "refuses a view file that declares a policy, and says the ending to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/Thing.view.ts": `${domain}\nexport class Thing extends Domain.Policy("Thing", {}) {}\n`
        },
        judged
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: block-files:check FAIL  a file's ending is not a kind its layer holds, a file of a UI package sits in internal/, a web state file is not one machine read whole, a UI file exports what its kind does not hold, a block of a model is not in the file its ending names, an ending is taken by something else, or the ledger does not hold. Write what each line says:",
        "err:   packages/shop/domain/src/Basket/Thing.view.ts:3 declares Thing with Domain.Policy: rename the file to Thing.policy.ts"
      ])
    })
  )

  it.effect(
    "refuses a contract's command file that holds a plain schema, naming .payload.ts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/contract/src/Basket/commands/Add.command.ts":
            'import * as S from "effect/Schema"\nexport const Add = S.Struct({})\n'
        },
        judged
      )
      expect(printed(report)).toEqual([
        "err: block-files:check FAIL  a file's ending is not a kind its layer holds, a file of a UI package sits in internal/, a web state file is not one machine read whole, a UI file exports what its kind does not hold, a block of a model is not in the file its ending names, an ending is taken by something else, or the ledger does not hold. Write what each line says:",
        "err:   packages/shop/contract/src/Basket/commands/Add.command.ts ends .command.ts, which is kept for Domain.Command, and declares none: rename it to Add.payload.ts (a payload schema), or Add.port.ts if it is a hand-written Context.Service port"
      ])
    })
  )

  it.effect(
    "moves a block out of a file of blocks of its own, and frees .external.ts from a port",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Shop.model.ts": `import { Api as MakeApi, Model } from "@alchemy.run/domain"\nexport class Shop extends Model("Shop", {}) {}\nexport class ShopApi extends MakeApi("ShopApi", {}) {}\n`,
          "packages/shop/domain/src/Pricing.external.ts":
            'import * as Context from "effect/Context"\nexport class Pricing extends Context.Service<Pricing, {}>()("Pricing") {}\n'
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Pricing.external.ts:2 declares Pricing with Context.Service: rename the file to Pricing.port.ts",
        "err:   packages/shop/domain/src/Shop.model.ts:3 declares ShopApi with Domain.Api: move it to ShopApi.api.ts, beside this file"
      ])
    })
  )

  // Each case below passed before the law read every maker of the library and held a placed ending to its one kind.
  it.effect(
    "refuses a block of any other kind in a file with a block's ending, ports and models included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const port = 'import * as Context from "effect/Context"\n'
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/D.view.ts": `${domain}export class D extends Domain.View("D", {}) {}\nexport class Shop extends Domain.Model("Shop", {}) {}\nexport class Cart extends Domain.Aggregate("Cart", {}) {}\n`,
          "packages/shop/domain/src/B.policy.ts": `${domain}${port}export class B extends Domain.Policy("B", {}) {}\nexport class Prices extends Context.Service<Prices, {}>()("Prices") {}\n`,
          "packages/shop/domain/src/Ext.external.ts": `${domain}${port}export class Ext extends Domain.ExternalSystem("Ext", {}) {}\nexport class Client extends Context.Service<Client, {}>()("Client") {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/B.policy.ts:4 declares Prices with Context.Service: move it to Prices.port.ts, beside this file",
        "err:   packages/shop/domain/src/D.view.ts:3 declares Shop with Domain.Model: move it to Shop.model.ts, beside this file",
        "err:   packages/shop/domain/src/D.view.ts:4 declares Cart with Domain.Aggregate: move it to Cart.aggregate.ts, beside this file",
        "err:   packages/shop/domain/src/Ext.external.ts:4 declares Client with Context.Service: move it to Client.port.ts, beside this file"
      ])
    })
  )

  it.effect(
    "moves a view out of a store that also holds a port, and renames no file that holds another kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Ledger.port.ts": `${domain}import * as Context from "effect/Context"\nexport class Ledger extends Context.Service<Ledger, {}>()("Ledger") {}\nexport class Lines extends Domain.View("Lines", {}) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Ledger.port.ts:4 declares Lines with Domain.View: move it to Lines.view.ts, beside this file"
      ])
    })
  )

  it.effect(
    "reads a maker named by a computed member with a string, and a test layer under src",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Computed.rules.ts": `${domain}export class V extends Domain["View"]("V", {}) {}\n`,
          "packages/shop/domain/src/Fixture.test-layer.ts": `${domain}export class F extends Domain.View("F", {}) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Computed.rules.ts:2 declares V with Domain.View: rename the file to Computed.view.ts",
        "err:   packages/shop/domain/src/Fixture.test-layer.ts ends .test-layer.ts, a kind a domain does not hold: move it to the host package of its context, or give it the ending of what it is",
        "err:   packages/shop/domain/src/Fixture.test-layer.ts:2 declares F with Domain.View: rename the file to Fixture.view.ts"
      ])
    })
  )

  it.effect(
    "names a .tsx file's ending as written, and a view written inside a model by its own name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Thing.view.tsx": `${domain}export class Thing extends Domain.Policy("Thing", {}) {}\n`,
          "packages/shop/domain/src/Empty.view.tsx": "export const nothing = 1\n",
          "packages/shop/domain/src/Shop.model.ts": `${domain}export class Shop extends Domain.Model("Shop", { views: [Domain.View("Inline", {})] }) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Empty.view.tsx ends .view.tsx, which is kept for Domain.View, and declares none: declare its Domain.View here, or give the file the ending of what it holds",
        "err:   packages/shop/domain/src/Shop.model.ts:2 declares Inline with Domain.View: move it to Inline.view.ts, beside this file",
        "err:   packages/shop/domain/src/Thing.view.tsx:2 declares Thing with Domain.Policy: rename the file to Thing.policy.tsx"
      ])
    })
  )

  // Each case below passed before the law read a callee through what wraps it, a module's `/index`, a template
  // written out as a member, and the files ending `.mts` or `.cts`.
  it.effect(
    "reads a maker through parentheses, !, as, satisfies, <T>x, x<T> and a sequence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const policy: {
        (callee: string): (stem: string) => R.ReadonlyRecord<string, string>
        (stem: string, callee: string): R.ReadonlyRecord<string, string>
      } = dual(2, (stem: string, callee: string) =>
        R.singleton(
          `packages/shop/domain/src/${stem}.rules.ts`,
          `${domain}export class ${stem} extends ${callee}("${stem}", {}) {}\n`
        )
      )
      const report = yield* inTree(
        {
          ...placed,
          ...policy("As", "(Domain.Policy as typeof Domain.Policy)"),
          ...policy("Assert", "(<typeof Domain>Domain).Policy"),
          ...policy("Inst", "(Domain.Policy<never>)"),
          ...policy("NonNull", "Domain.Policy!"),
          ...policy("Paren", "(Domain.Policy)"),
          ...policy("Satisfies", "(Domain satisfies object).Policy"),
          ...policy("Seq", "(0, Domain.Policy)")
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/As.rules.ts:2 declares As with Domain.Policy: rename the file to As.policy.ts",
        "err:   packages/shop/domain/src/Assert.rules.ts:2 declares Assert with Domain.Policy: rename the file to Assert.policy.ts",
        "err:   packages/shop/domain/src/Inst.rules.ts:2 declares Inst with Domain.Policy: rename the file to Inst.policy.ts",
        "err:   packages/shop/domain/src/NonNull.rules.ts:2 declares NonNull with Domain.Policy: rename the file to NonNull.policy.ts",
        "err:   packages/shop/domain/src/Paren.rules.ts:2 declares Paren with Domain.Policy: rename the file to Paren.policy.ts",
        "err:   packages/shop/domain/src/Satisfies.rules.ts:2 declares Satisfies with Domain.Policy: rename the file to Satisfies.policy.ts",
        "err:   packages/shop/domain/src/Seq.rules.ts:2 declares Seq with Domain.Policy: rename the file to Seq.policy.ts"
      ])
    })
  )

  it.effect(
    "reads the library imported through its /index, and a member named by a template written out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Index.rules.ts":
            'import * as Domain from "@alchemy.run/domain/index"\nexport class Index extends Domain.View("Index", {}) {}\n',
          "packages/shop/domain/src/Module.rules.ts":
            'import * as Saga from "@alchemy.run/domain/Saga/index"\nexport class Module extends Saga.make("Module", {}) {}\n',
          "packages/shop/domain/src/Template.rules.ts": `${domain}export class Template extends Domain[\`View\`]("Template", {}) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Index.rules.ts:2 declares Index with Domain.View: rename the file to Index.view.ts",
        "err:   packages/shop/domain/src/Module.rules.ts:2 declares Module with Domain.Saga: rename the file to Module.saga.ts",
        "err:   packages/shop/domain/src/Template.rules.ts:2 declares Template with Domain.View: rename the file to Template.view.ts"
      ])
    })
  )

  it.effect(
    "reads .mts and .cts files and names their own extension, and skips their tests and declarations",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Thing.view.mts": `${domain}export class Thing extends Domain.Policy("Thing", {}) {}\n`,
          "packages/shop/domain/src/Empty.policy.cts": "export const nothing = 1\n",
          "packages/shop/domain/src/Lines.port.cts": `${domain}export class Lines extends Domain.View("Lines", {}) {}\nexport class Totals extends Domain.Query("Totals", {}) {}\n`,
          "packages/shop/domain/src/Trial.test.mts": `${domain}export class Trial extends Domain.Saga("Trial", {}) {}\n`,
          "packages/shop/domain/src/Shapes.d.mts": `${domain}export class Shape extends Domain.Saga("Shape", {}) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Empty.policy.cts ends .policy.cts, which is kept for Domain.Policy, and declares none: declare its Domain.Policy here, or give the file the ending of what it holds",
        "err:   packages/shop/domain/src/Lines.port.cts:2 declares Lines with Domain.View: move it to Lines.view.cts, beside this file",
        "err:   packages/shop/domain/src/Lines.port.cts:3 declares Totals with Domain.Query: move it to Totals.query.cts, beside this file",
        "err:   packages/shop/domain/src/Thing.view.mts:2 declares Thing with Domain.Policy: rename the file to Thing.policy.mts"
      ])
    })
  )

  // Each case below passed, or was refused against the library's own layout, before the law kept a command, an event,
  // a rejection and a relation beside their own block only, and held a contract's two endings to their blocks.
  it.effect(
    "refuses a command, an event, a rejection or a relation in a decider's or a model's file without it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/Pay.aggregate.ts": `${domain}export class Pay extends Domain.Command("Pay", {}) {}\n`,
          "packages/shop/domain/src/Basket/Paid.decision.ts": `${domain}export class Paid extends Domain.Event("Paid", {}) {}\nexport class Late extends Domain.Rejection("Late", {}) {}\n`,
          "packages/shop/domain/src/Owns.model.ts": `${domain}export const owns = Domain.Relation({})\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Basket/Paid.decision.ts:2 declares Paid with Domain.Event: move it to events/Paid.event.ts",
        "err:   packages/shop/domain/src/Basket/Paid.decision.ts:3 declares Late with Domain.Rejection: move it to Late.rejection.ts, beside this file",
        "err:   packages/shop/domain/src/Basket/Pay.aggregate.ts:2 declares Pay with Domain.Command: rename the file to Pay.command.ts",
        "err:   packages/shop/domain/src/Owns.model.ts:2 declares owns with Domain.Relation: move it into the relations of the model in packages/shop/domain/src/Shop.model.ts"
      ])
    })
  )

  // Both passed until every model's events and commands had files of their own: usage's `Allowance` was the last
  // aggregate that declared its event and its command inline.
  it.effect(
    "refuses an event or a command in the file of the aggregate or decision that decides it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/Till.aggregate.ts": `${domain}export class Ring extends Domain.Command("Ring", {}) {}\nexport class Rung extends Domain.Event("Rung", {}) {}\nexport class Jammed extends Domain.Rejection("Jammed", {}) {}\nexport class Till extends Domain.Aggregate("Till", {}) {}\n`,
          "packages/shop/domain/src/Basket/Refund.decision.ts": `${domain}export class Return extends Domain.Command("Return", {}) {}\nexport class Returned extends Domain.Event("Returned", {}) {}\nexport class TooLate extends Domain.Rejection("TooLate", {}) {}\nexport class Refund extends Domain.Decision(Return, {}) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Basket/Refund.decision.ts:2 declares Return with Domain.Command: move it to commands/Return.command.ts",
        "err:   packages/shop/domain/src/Basket/Refund.decision.ts:3 declares Returned with Domain.Event: move it to events/Returned.event.ts",
        "err:   packages/shop/domain/src/Basket/Till.aggregate.ts:2 declares Ring with Domain.Command: move it to commands/Ring.command.ts",
        "err:   packages/shop/domain/src/Basket/Till.aggregate.ts:3 declares Rung with Domain.Event: move it to events/Rung.event.ts"
      ])
    })
  )

  it.effect(
    "keeps an event beside the view or stream that emits it, and a rejection beside its saga",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Account/AccountCard.stream.ts": `${domain}export class CardChanged extends Domain.Event("CardChanged", {}) {}\nexport class AccountCard extends Domain.Stream("AccountCard", { entries: [CardChanged] }) {}\n`,
          "packages/shop/domain/src/Account/Statement.view.ts": `${domain}export class StatementLine extends Domain.Event("StatementLine", {}) {}\nexport class Statement extends Domain.View("Statement", { events: [StatementLine] }) {}\n`,
          "packages/shop/domain/src/Transfer/ExecuteTransfer.saga.ts": `${domain}export class DestinationClosed extends Domain.Rejection("DestinationClosed") {}\nexport class ExecuteTransfer extends Domain.Saga("ExecuteTransfer", { rejects: [DestinationClosed] }) {}\n`
        },
        judged
      )
      expect(printed(report)).toEqual([
        "out: block-files:check OK  22 files in 2 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  it.effect(
    "refuses an event in a stream file without its stream, and a rejection beside a view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Account/Card.stream.ts": `${domain}export class CardChanged extends Domain.Event("CardChanged", {}) {}\n`,
          "packages/shop/domain/src/Account/Summary.view.ts": `${domain}export class NotOwner extends Domain.Rejection("NotOwner", {}) {}\nexport class Summary extends Domain.View("Summary", { rejects: [NotOwner] }) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Account/Card.stream.ts:2 declares CardChanged with Domain.Event: rename the file to CardChanged.event.ts",
        "err:   packages/shop/domain/src/Account/Summary.view.ts:2 declares NotOwner with Domain.Rejection: move it to NotOwner.rejection.ts, beside this file"
      ])
    })
  )

  it.effect(
    "holds a contract's .command.ts and .external.ts to their block, ports and middleware included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/contract/src/Ext.external.ts": `${domain}${context}export class Ext extends Domain.ExternalSystem("Ext", {}) {}\nexport class Client extends Context.Service<Client, {}>()("Client") {}\n`,
          "packages/shop/contract/src/Basket/commands/Remove.command.ts": `${domain}import * as RpcMiddleware from "effect/rpc/RpcMiddleware"\nexport class Command extends Domain.Command("Remove", {}) {}\nexport class Guard extends RpcMiddleware.Service<Guard>()("Guard", {}) {}\n`,
          "packages/shop/contract/src/Only.external.ts": `${context}export class Only extends Context.Service<Only, {}>()("Only") {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/contract/src/Basket/commands/Remove.command.ts:4 declares Guard with RpcMiddleware.Service: move it to ../Guard.middleware.ts",
        "err:   packages/shop/contract/src/Ext.external.ts:4 declares Client with Context.Service: move it to Client.port.ts, beside this file",
        "err:   packages/shop/contract/src/Only.external.ts:2 declares Only with Context.Service: rename the file to Only.port.ts"
      ])
    })
  )

  it.effect(
    "keeps a contract command's events and rejections beside it, and sends them there from another file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/contract/src/Basket/commands/Add.command.ts": `${domain}export class Added extends Domain.Event("Added", {}) {}\nexport class Full extends Domain.Rejection("Full", {}) {}\nexport class Command extends Domain.Command("Add", { events: [Added], rejects: [Full] }) {}\n`,
          "packages/shop/contract/src/Basket/Edit.payload.ts": `${domain}export class Edited extends Domain.Event("Edited", {}) {}\nexport class Edit extends Domain.Command("Edit", { events: [Edited] }) {}\n`
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/contract/src/Basket/Edit.payload.ts:2 declares Edited with Domain.Event: move it to commands/Edit.command.ts, with the command that records it",
        "err:   packages/shop/contract/src/Basket/Edit.payload.ts:3 declares Edit with Domain.Command: move it to commands/Edit.command.ts"
      ])
    })
  )

  it.effect(
    "reads a maker through an optional chain, and a namespace bound by import = require",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Chain.rules.ts": `${domain}export class Chain extends (Domain?.Aggregate)("Chain", {}) {}\n`,
          "packages/shop/domain/src/Required.rules.ts":
            'import Domain = require("@alchemy.run/domain")\nexport class Required extends Domain.View("Required", {}) {}\n',
          "packages/shop/domain/src/Typed.rules.ts":
            'import type Domain = require("@alchemy.run/domain")\nexport class Typed extends Domain.View("Typed", {}) {}\n'
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/domain/src/Chain.rules.ts:2 declares Chain with Domain.Aggregate: rename the file to Chain.aggregate.ts",
        "err:   packages/shop/domain/src/Required.rules.ts:2 declares Required with Domain.View: rename the file to Required.view.ts"
      ])
    })
  )

  it.effect(
    "counts one file in one package in the singular",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/shop/domain/package.json": json({ name: "@x/shop-model", beep: { layer: "domain" } }),
          "packages/shop/domain/src/Watch.policy.ts": `${domain}export class Watch extends Domain.Policy("Watch", {}) {}\n`
        },
        judged
      )
      expect(printed(report)).toEqual([
        "out: block-files:check OK  1 file in 1 package, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  // Each case below passed before the law read the registry of kinds.
  it.effect(
    "refuses an ending that is no kind, a file with none, and one that says what another kind says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/Totals.thing.ts": "export const totals = 1\n",
          "packages/shop/domain/src/Basket/Helpers.ts": "export const help = 1\n",
          "packages/shop/domain/src/Basket/Ledger.store.ts": `${context}export class Ledger extends Context.Service<Ledger, {}>()("Ledger") {}\n`,
          "packages/shop/contract/src/Rates.gateway.tsx": `${context}export class Rates extends Context.Service<Rates, {}>()("Rates") {}\n`,
          "packages/shop/domain/src/internal/anything.ts": "export const own = 1\n"
        },
        judged
      )
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/contract/src/Rates.gateway.tsx ends .gateway.tsx, which says what .port.tsx says: rename it to Rates.port.tsx",
        "err:   packages/shop/domain/src/Basket/Helpers.ts has no ending, so nothing says what kind of file it is: name it Helpers.<kind>.ts, with a kind the registry holds for a domain (Kinds.schema.ts)",
        "err:   packages/shop/domain/src/Basket/Ledger.store.ts ends .store.ts, which says what .port.ts says: rename it to Ledger.port.ts",
        "err:   packages/shop/domain/src/Basket/Totals.thing.ts ends .thing.ts, which is no kind in the registry: give it the ending of a kind a domain holds, or add the kind to the registry (Kinds.schema.ts)"
      ])
    })
  )

  it.effect(
    "holds a host's and a web's files to the kinds of their layer, and reads no block in them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = {
        ...placed,
        "packages/shop/host/package.json": json({ name: "@x/shop-host", beep: { layer: "host" } }),
        "packages/shop/host/src/BasketStore.adapter.ts": "export const live = 1\n",
        "packages/shop/host/src/Shop.http.ts": `${domain}export class Stray extends Domain.View("Stray", {}) {}\n`,
        "packages/shop/web/package.json": json({ name: "@x/shop-web", beep: { layer: "web" } }),
        "packages/shop/web/src/Basket.screen.tsx": "export const Basket = () => null\n",
        "packages/shop/web/src/Basket.atoms.ts": "export const basket = Atom.make(1)\n"
      }
      const report = yield* inTree(held, judged)
      expect(printed(report)).toEqual([
        "out: block-files:check OK  23 files in 4 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
      const refused = yield* inTree(
        {
          ...held,
          "packages/shop/web/src/BasketStore.adapter.ts": "export const live = 1\n",
          "packages/shop/host/src/Basket.screen.tsx": "export const Basket = () => null\n",
          "packages/shop/host/src/Basket.rules.ts": "export const rule = 1\n"
        },
        judged
      )
      expect(refused.failed).toBe(true)
      expect(A.drop(printed(refused), 1)).toEqual([
        "err:   packages/shop/host/src/Basket.rules.ts ends .rules.ts, a kind a host does not hold: move it to the contract, the domain or the web package of its context, or give it the ending of what it is",
        "err:   packages/shop/host/src/Basket.screen.tsx ends .screen.tsx, a kind a host does not hold: move it to the web package of its context, or give it the ending of what it is",
        "err:   packages/shop/web/src/BasketStore.adapter.ts ends .adapter.ts, a kind a web does not hold: move it to the host package of its context, or give it the ending of what it is"
      ])
    })
  )

  // Each case below passed before the law held the deciders' files and their kinds.
  const event = (tag: string): string =>
    `${domain}export class Event extends Domain.Event("${tag}", {}) {}\nexport const evolve = (state: unknown) => state\n`
  const command = (tag: string): string =>
    `${domain}export class Command extends Domain.Command("${tag}", {}) {}\nexport const decide = () => []\n`

  it.effect(
    "holds an event's and a command's file to its tag, its role names and a namespace import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const shaped = {
        ...placed,
        "packages/shop/domain/src/Basket/events/Opened.event.ts": event("Opened"),
        "packages/shop/domain/src/Basket/commands/Open.command.ts": `import * as Opened from "./events/Opened.event.ts"\n${command("Open")}export const made = Opened.Event\n`
      }
      const held = yield* inTree(shaped, judged)
      expect(printed(held)).toEqual([
        "out: block-files:check OK  19 files in 2 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
      const refused = yield* inTree(
        {
          ...shaped,
          "packages/shop/domain/src/Basket/events/Closing.event.ts": event("Closed"),
          "packages/shop/domain/src/Basket/events/Emptied.event.ts": `${domain}export class Emptied extends Domain.Event("Emptied", {}) {}\n`,
          "packages/shop/domain/src/Basket/commands/Empty.command.ts": `${domain}export class Command extends Domain.Command("Empty", {}) {}\n`,
          "packages/shop/domain/src/Basket/Close.rules.ts": `import { Event } from "./events/Opened.event.ts"\nimport type { Command as Asked } from "./commands/Open.command.ts"\nexport const seen = (asked: Asked) => [Event, asked]\n`,
          "packages/shop/web/package.json": json({ name: "@x/shop-web", beep: { layer: "web" } }),
          "packages/shop/web/src/Basket.atoms.ts": `import { Command, decide } from "@x/shop-model/Basket/commands/Open.command.ts"\nexport const open = [Command, decide]\n`
        },
        judged
      )
      expect(refused.failed).toBe(true)
      expect(A.drop(printed(refused), 1)).toEqual([
        'err:   packages/shop/domain/src/Basket/Close.rules.ts:1 imports Event by name from ./events/Opened.event.ts: import the file whole, `import * as Opened from "./events/Opened.event.ts"`, and write Opened.Event',
        'err:   packages/shop/domain/src/Basket/Close.rules.ts:2 imports Command by name from ./commands/Open.command.ts: import the file whole, `import * as Open from "./commands/Open.command.ts"`, and write Open.Command',
        "err:   packages/shop/domain/src/Basket/commands/Empty.command.ts:2 exports no decide: export `decide` beside Command, read as Empty.decide",
        "err:   packages/shop/domain/src/Basket/events/Closing.event.ts:2 declares the event \"Closed\" in a file named Closing: a file's stem is its event's tag, and it holds one: move it to Closed.event.ts",
        "err:   packages/shop/domain/src/Basket/events/Emptied.event.ts:2 names its event's class Emptied: export it as Event, read as Emptied.Event through `import * as Emptied`",
        "err:   packages/shop/domain/src/Basket/events/Emptied.event.ts:2 exports no evolve: export `evolve` beside Event, read as Emptied.evolve",
        'err:   packages/shop/web/src/Basket.atoms.ts:1 imports Command by name from @x/shop-model/Basket/commands/Open.command.ts: import the file whole, `import * as Open from "@x/shop-model/Basket/commands/Open.command.ts"`, and write Open.Command'
      ])
    })
  )

  it.effect(
    "reads a domain's tests: a block file is a namespace there too, decide and evolve included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/test/Basket.story.test.ts": `import * as Opened from "../src/Basket/events/Opened.event.ts"\nexport const seen = Opened.Event\n`,
          "packages/shop/contract/test/Basket.test.ts": `import { Command } from "../src/Basket/commands/Open.command.ts"\nexport const seen = Command\n`
        },
        judged
      )
      expect(held.failed).toBe(false)
      const refused = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/test/Basket.story.test.ts": `import { Event, evolve } from "../src/Basket/events/Opened.event.ts"\nexport const seen = [Event, evolve]\n`,
          "packages/shop/domain/test/support/world.ts": `import type { Command } from "../../src/Basket/commands/Open.command.ts"\nimport { decide } from "../../src/Basket/commands/Open.command.ts"\nexport const run = (asked: Command) => decide\n`
        },
        judged
      )
      expect(refused.failed).toBe(true)
      expect(A.drop(printed(refused), 1)).toEqual([
        'err:   packages/shop/domain/test/Basket.story.test.ts:1 imports Event by name from ../src/Basket/events/Opened.event.ts: import the file whole, `import * as Opened from "../src/Basket/events/Opened.event.ts"`, and write Opened.Event',
        'err:   packages/shop/domain/test/Basket.story.test.ts:1 imports evolve by name from ../src/Basket/events/Opened.event.ts: import the file whole, `import * as Opened from "../src/Basket/events/Opened.event.ts"`, and write Opened.evolve',
        'err:   packages/shop/domain/test/support/world.ts:1 imports Command by name from ../../src/Basket/commands/Open.command.ts: import the file whole, `import * as Open from "../../src/Basket/commands/Open.command.ts"`, and write Open.Command',
        'err:   packages/shop/domain/test/support/world.ts:2 imports decide by name from ../../src/Basket/commands/Open.command.ts: import the file whole, `import * as Open from "../../src/Basket/commands/Open.command.ts"`, and write Open.decide'
      ])
    })
  )

  it.effect(
    "holds a value's and an id's file to the name it exports and to values/, and an id's file to one id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/values/Level.value.ts": "export const Level = 1\nexport const noLevel = 0\n",
          "packages/shop/domain/src/values/BasketId.id.ts":
            "export const BasketId = 1\nexport type BasketId = number\n",
          "packages/shop/contract/src/values/Size.value.ts": "export const Size = 1\nexport const Small = 2\n"
        },
        judged
      )
      expect(held.failed).toBe(false)
      const refused = yield* inTree(
        {
          ...placed,
          "packages/shop/domain/src/Basket/Level.value.ts": "export const Level = 1\n",
          "packages/shop/domain/src/values/Shared.value.ts": "export const Size = 1\n",
          "packages/shop/contract/src/values/Ids.id.ts": "export const BasketId = 1\nexport const idPattern = /a/\n",
          "packages/shop/contract/src/values/LineId.id.ts": "export const LineId = 1\nexport const CartId = 2\n"
        },
        judged
      )
      expect(refused.failed).toBe(true)
      expect(A.drop(printed(refused), 1)).toEqual([
        "err:   packages/shop/contract/src/values/Ids.id.ts ends .id.ts and exports no Ids: name the file for the id it declares, one to a file",
        "err:   packages/shop/contract/src/values/Ids.id.ts exports BasketId beside its id: one id to a file: move it to BasketId.id.ts, beside this file",
        "err:   packages/shop/contract/src/values/LineId.id.ts exports CartId beside its id: one id to a file: move it to CartId.id.ts, beside this file",
        "err:   packages/shop/domain/src/values/Shared.value.ts ends .value.ts and exports no Shared: name the file for the value it declares, one to a file",
        "err:   packages/shop/domain/src/Basket holds 1 value file outside values/: move them into packages/shop/domain/src/Basket/values/"
      ])
    })
  )

  it.effect(
    "asks for a kind's folder whatever the count: one event file beside its module is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tags = ["Add", "Drop", "Empty", "Open", "Pay", "Ship"]
      const under = (folder: string) =>
        R.fromIterableWith(tags, (tag) => [`${folder}/${tag}.command.ts`, command(tag)] as const)
      const flat = under("packages/shop/domain/src/Cart")
      const folded = under("packages/shop/domain/src/Cart/commands")
      const held = yield* inTree(
        {
          ...placed,
          ...folded,
          "packages/shop/domain/src/Cart/commands/CartCommand.union.ts": "export const CartCommand = 1\n",
          "packages/shop/domain/src/Till/events/Opened.event.ts": event("Opened")
        },
        judged
      )
      expect(held.failed).toBe(false)
      const refused = yield* inTree(
        {
          ...placed,
          ...flat,
          "packages/shop/domain/src/Till/Opened.event.ts": event("Opened")
        },
        judged
      )
      expect(refused.failed).toBe(true)
      expect(A.drop(printed(refused), 1)).toEqual([
        "err:   packages/shop/domain/src/Cart holds 6 command files outside commands/: move them into packages/shop/domain/src/Cart/commands/, with the union that joins them",
        "err:   packages/shop/domain/src/Till holds 1 event file outside events/: move them into packages/shop/domain/src/Till/events/, with the union that joins them"
      ])
    })
  )

  it.effect(
    "holds the kinds of decisions 7 and 9 to 11 in their layers, and refuses a .live.ts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kinds = {
        ...placed,
        "packages/shop/domain/src/Basket/Basket.state.ts": "export const State = 1\n",
        "packages/shop/domain/src/Basket/Basket.transition.ts": "export const opens = 1\n",
        "packages/shop/domain/src/Basket/BasketEvent.union.ts": "export const BasketEvent = 1\n",
        "packages/shop/domain/src/Buyer/Email.sealed.ts": "export const Email = 1\n",
        "packages/shop/domain/src/Basket/LinesOf.reference.ts": "export const LinesOf = 1\n",
        "packages/shop/host/package.json": json({ name: "@x/shop-host", beep: { layer: "host" } }),
        "packages/shop/host/src/Shop.host.ts": "export const live = 1\n",
        "packages/shop/host/src/Nightly.cron.ts": "export const nightly = 1\n",
        "packages/shop/host/src/Sweep.singleton.ts": "export const sweep = 1\n",
        "packages/shop/host/src/Admin.cli.ts": "export const cli = 1\n",
        "packages/shop/host/src/Helper.toolkit.ts": "export const tools = 1\n",
        "packages/shop/host/src/Helper.mcp.ts": "export const served = 1\n",
        "packages/shop/host/src/SignIn.route.ts": "export const route = 1\n",
        "packages/shop/host/src/Auth.config.ts": "export const settings = 1\n",
        "packages/shop/web/package.json": json({ name: "@x/shop-web", beep: { layer: "web" } }),
        // A web state file is one machine (rule state): its five names.
        "packages/shop/web/src/Editor.state.ts":
          "export const State = 1\nexport const Message = 1\nexport const Intent = 1\nexport const initial = 1\nexport const update = 1\n"
      }
      const held = yield* inTree(kinds, judged)
      expect(held.failed).toBe(false)
      const refused = yield* inTree(
        {
          ...kinds,
          "packages/shop/domain/src/Basket/Watch.live.ts": "export const WatchLive = 1\n",
          "packages/shop/domain/src/Shop.host.ts": "export const live = 1\n",
          "packages/shop/web/src/Auth.config.ts": "export const settings = 1\n"
        },
        judged
      )
      expect(A.drop(printed(refused), 1)).toEqual([
        "err:   packages/shop/domain/src/Basket/Watch.live.ts ends .live.ts, which is no kind in the registry: give it the ending of a kind a domain holds, or add the kind to the registry (Kinds.schema.ts)",
        "err:   packages/shop/domain/src/Shop.host.ts ends .host.ts, a kind a domain does not hold: move it to the host package of its context, or give it the ending of what it is",
        "err:   packages/shop/web/src/Auth.config.ts ends .config.ts, a kind a web does not hold: move it to the host package of its context, or give it the ending of what it is"
      ])
    })
  )

  // Each case below passed before the registry had a layer for every package.
  const everywhere = {
    "packages/drivers/sql/package.json": json({ name: "@x/sql", beep: { family: "drivers" } }),
    "packages/drivers/sql/src/Sql.service.ts": `${context}export class Sql extends Context.Service<Sql, {}>()("Sql") {}\n`,
    "packages/drivers/sql/src/Sql.errors.ts": "export const failed = 1\n",
    "apps/shop/package.json": json({ name: "@x/shop-app" }),
    "apps/shop/src/server/Telemetry.layer.ts": "export const telemetry = 1\n",
    "apps/shop/src/server/worker.main.ts": "export default {}\n",
    "apps/shop/src/web/Shell.component.tsx": "export const Shell = () => null\n",
    "packages/foundation/modeling/text/package.json": json({ name: "@x/text", beep: { family: "foundation" } }),
    "packages/foundation/modeling/text/src/Text.ts": "export const trim = 1\n",
    "packages/foundation/modeling/text/src/Text.errors.ts": "export const failed = 1\n",
    "packages/widgets/package.json": json({ name: "@x/widgets", beep: { family: "ui-system", layer: "library" } }),
    "packages/widgets/src/Button.component.tsx": "export const Button = () => null\n",
    "packages/tooling/tool/lint/package.json": json({ name: "@x/lint", beep: { family: "tooling" } }),
    "packages/tooling/tool/lint/src/bin.main.ts": "export const run = 1\n",
    "packages/tooling/tool/lint/src/commands/Lint.command.ts": "export const lintCommand = 1\n",
    "packages/tooling/tool/lint/src/Lint.check.ts": "export const lint = 1\n",
    "packages/tooling/tool/lint/src/Fix.task.ts": "export const fix = 1\n"
  }

  it.effect(
    "holds the files of a driver, an app, a tool and a library, a library's with no ending among them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(everywhere, judged)
      expect(printed(report)).toEqual([
        "out: block-files:check OK  12 files in 5 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  it.effect(
    "refuses a file of a driver, of an app and of a library that the registry does not hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...everywhere,
          "packages/drivers/sql/src/Rows.ts": "export const rows = 1\n",
          "packages/drivers/sql/src/Sql.stack.ts": "export const stack = 1\n",
          "apps/shop/src/server/Orders.ts": "export const orders = 1\n",
          "apps/shop/src/server/Orders.aggregate.ts": "export const orders = 1\n",
          "packages/foundation/modeling/text/src/Text.codec.ts": "export const codec = 1\n",
          "packages/widgets/src/Clipboard.service.ts": "export const copy = 1\n",
          "packages/tooling/tool/lint/src/Lint.rules.thing.ts": "export const thing = 1\n"
        },
        judged
      )
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   apps/shop/src/server/Orders.aggregate.ts ends .aggregate.ts, a kind an app does not hold: give it the ending of what it is: the registry holds .aggregate.ts for a domain (Kinds.schema.ts)",
        "err:   apps/shop/src/server/Orders.ts has no ending, so nothing says what kind of file it is: name it Orders.<kind>.ts, with a kind the registry holds for an app (Kinds.schema.ts)",
        "err:   packages/drivers/sql/src/Rows.ts has no ending, so nothing says what kind of file it is: name it Rows.<kind>.ts, with a kind the registry holds for a driver (Kinds.schema.ts)",
        "err:   packages/drivers/sql/src/Sql.stack.ts ends .stack.ts, a kind a driver does not hold: give it the ending of what it is: the registry holds .stack.ts for the infrastructure (Kinds.schema.ts)",
        "err:   packages/foundation/modeling/text/src/Text.codec.ts ends .codec.ts, which is no kind in the registry: give it the ending of a kind a library holds, or add the kind to the registry (Kinds.schema.ts)",
        "err:   packages/tooling/tool/lint/src/Lint.rules.thing.ts ends .thing.ts, which is no kind in the registry: give it the ending of a kind a tool holds, or add the kind to the registry (Kinds.schema.ts)",
        "err:   packages/widgets/src/Clipboard.service.ts ends .service.ts, a kind a library does not hold: give it the ending of what it is: the registry holds .service.ts for the kernel, a driver, the infrastructure, the ontology, a tool, an app (Kinds.schema.ts)"
      ])
    })
  )

  // The UI layers' batch of kinds, and the app's value and hook after it.
  // decision: 2026-11-29-the-ui-layers-batch-of-kinds
  // Each case below was refused before the registry learned it. No file was renamed with it.
  const batch = {
    "packages/shop/web/package.json": json({ name: "@x/shop-web", beep: { layer: "web" } }),
    "packages/shop/web/src/Items/ItemsTable.component.tsx": "export const ItemsTable = () => null\n",
    "packages/shop/web/src/Items/values/Filter.value.ts": "export const Filter = 1\n",
    "packages/shop/web/src/Items/Clipboard.browser.ts": "export const copy = () => 1\n",
    "packages/shop/web/src/Items/Items.hook.ts": "export const useItems = () => 1\n",
    "packages/shop/web/src/Reader.main.ts": "void 0\n",
    "packages/review/package.json": json({ name: "@x/review", beep: { family: "ui-system", layer: "review" } }),
    "packages/review/src/Grid/values/Column.value.ts": "export const Column = 1\n",
    "packages/review/src/Grid/Focus.browser.ts": "export const focus = () => 1\n",
    "packages/review/src/Review.runtime.ts": "export const runtime = () => 1\n",
    "apps/shop/package.json": json({ name: "@x/shop-app" }),
    "apps/shop/src/web/Jobs/values/JobFilter.value.ts": "export const JobFilter = 1\n",
    "apps/shop/src/web/Jobs/Jobs.hook.ts": "export const useJobs = () => 1\n",
    "packages/widgets/package.json": json({ name: "@x/widgets", beep: { family: "ui-system", layer: "library" } }),
    "packages/widgets/src/values/Theme.value.ts": "export const Theme = 1\n",
    "packages/widgets/src/SaveFile.browser.ts": "export const save = () => 1\n",
    "packages/widgets/src/Media.hook.ts": "export const useMedia = () => 1\n",
    "packages/widgets/src/Page.runtime.ts": "export const runtime = () => 1\n",
    "packages/widgets/src/Fonts.data.ts": "export const fonts = 1\n"
  }

  it.effect(
    "holds each kind of the UI layers' batch in the web, the review kit, an app and a library",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(batch, judged)
      expect(printed(report)).toEqual([
        "out: block-files:check OK  15 files in 4 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  // A UI layer's `.value.ts` is asked the name it exports (rule holds), not yet `values/`, which a domain's and a
  // contract's are asked.
  it.effect(
    "asks a UI layer's value file its name, not yet its folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...batch,
          "packages/shop/web/src/Items/Level.value.ts": "export const Size = 1\n",
          "packages/widgets/src/Loose.value.ts": "export const Other = 1\n",
          "packages/widgets/src/Spacing.value.ts": "export const Spacing = 1\n"
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/shop/web/src/Items/Level.value.ts exports no Level: a UI value file is named for the one shape it exports: export Level here, or name the file for the shape it holds",
        "err:   packages/widgets/src/Loose.value.ts exports no Loose: a UI value file is named for the one shape it exports: export Loose here, or name the file for the shape it holds"
      ])
    })
  )

  it.effect(
    "still refuses a kind of the batch in a layer it does not join",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...placed,
          ...batch,
          "packages/client/package.json": json({ name: "@x/client", beep: { family: "web-kit" } }),
          "packages/client/src/Filter.value.ts": "export const Filter = 1\n",
          "packages/client/src/Items.hook.ts": "export const useItems = () => 1\n",
          "packages/shop/domain/src/Basket/BasketTable.component.tsx": "export const BasketTable = () => null\n",
          "packages/review/src/Review.main.ts": "export const run = 1\n"
        },
        judged
      )
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/client/src/Filter.value.ts ends .value.ts, a kind the client does not hold: give it the ending of what it is: the registry holds .value.ts for a contract, a domain, a web, the review kit, an app, a library (Kinds.schema.ts)",
        "err:   packages/client/src/Items.hook.ts ends .hook.ts, a kind the client does not hold: give it the ending of what it is: the registry holds .hook.ts for a web, a driver, the review kit, an app, a library (Kinds.schema.ts)",
        "err:   packages/review/src/Review.main.ts ends .main.ts, a kind the review kit does not hold: give it the ending of what it is: the registry holds .main.ts for a local package, a web, the ontology, a tool, an app, a host, a driver (Kinds.schema.ts)",
        "err:   packages/shop/domain/src/Basket/BasketTable.component.tsx ends .component.tsx, a kind a domain does not hold: move it to the web package of its context, or give it the ending of what it is"
      ])
    })
  )

  it.effect(
    "asks nothing of a library's file vendored from beep-effect, of a file under internal/ or of a test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...everywhere,
          "packages/foundation/modeling/text/src/TString.types.ts":
            "// Vendored from beep-effect abc:packages/x/src/TString.types.ts (MIT, see LICENSE). Do not edit.\nexport type T = string\n",
          "packages/drivers/sql/src/internal/rows.ts": "export const rows = 1\n",
          "apps/shop/src/server/Orders.test.ts": "export const orders = 1\n",
          // The same first line outside a library is no reason to skip a file.
          "packages/drivers/sql/src/Copied.types.ts": "// Vendored from beep-effect abc:x.ts\nexport type T = string\n"
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/drivers/sql/src/Copied.types.ts ends .types.ts, which is no kind in the registry: give it the ending of a kind a driver holds, or add the kind to the registry (Kinds.schema.ts)"
      ])
    })
  )
})

// In a UI package internal/ is no exemption, and the source's internal folder holds identity.ts and nothing else.
// Each refusal below passed before the law read it.
// decision: 2026-11-29-internal-is-no-exemption-in-a-ui-package
// decision: 2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package
describe("laws block-files: internal/ in a UI package", () => {
  /** The law's report once main holds the tree and the branch has run each of `commands` and written `after`. */
  const onBranch = Effect.fn("onBranch")(function* ({
    after = {},
    commands = []
  }: {
    readonly after?: Tree
    readonly commands?: ReadonlyArray<readonly [string, ...ReadonlyArray<string>]>
  }): Effect.fn.Return<ReturnType<ReturnType<typeof render>>, RepoError, Repo> {
    const repo = yield* Repo
    yield* onMain()
    yield* Effect.forEach(commands, ([command, ...args]) => repo.run(command, args), { concurrency: 1, discard: true })
    yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
      concurrency: 1,
      discard: true
    })
    const found = yield* blockFiles()
    return render(BlockFilesFinding.blockFilesSentence)(found)
  })

  const identity = 'export const $I = "identity"\n'

  // A slice's web package, the review kit, the client, the form package, the kit and an app, each with its identity,
  // and the packages that keep the exemption, each with a file under internal/.
  const ui = {
    // The ledger says it was written for every rule the law reads, as main's does.
    [ledgerReadsFile(blockFilesLedger)]: json({ reads: blockFilesRules }),
    "packages/shop/web/package.json": json({ name: "@x/shop-web", beep: { family: "context", layer: "web" } }),
    "packages/shop/web/src/internal/identity.ts": identity,
    "packages/shop/web/src/Items/Items.rules.ts": "export const rule = () => 1\n",
    // Tests and declarations are not asked their place, under internal/ or anywhere: a web's test is read only for the
    // state files it imports (rule state), so it counts among the files read.
    "packages/shop/web/src/internal/Items.test.ts": "export const tested = 1\n",
    "packages/shop/web/src/internal/env.d.ts": "export type Env = string\n",
    "packages/review/package.json": json({ name: "@x/review", beep: { family: "ui-system", layer: "review" } }),
    "packages/review/src/internal/identity.ts": identity,
    "packages/client/package.json": json({ name: "@x/client", beep: { family: "web-kit" } }),
    "packages/client/src/internal/identity.ts": identity,
    "packages/foundation/ui-system/form/package.json": json({
      name: "@x/form",
      beep: { family: "ui-system", layer: "library" }
    }),
    "packages/foundation/ui-system/form/src/internal/identity.ts": identity,
    "packages/foundation/ui-system/ui/package.json": json({
      name: "@x/ui",
      beep: { family: "ui-system", layer: "library" }
    }),
    // The kit's vendored folders are not UI files (uiPackages.ts): what the registry put there stays.
    "packages/foundation/ui-system/ui/src/components/internal/slot.tsx": "export const Slot = () => null\n",
    "apps/shop/package.json": json({ name: "@x/shop-app" }),
    "apps/shop/src/web/Shell.component.tsx": "export const Shell = () => null\n",
    // An app's UI is its web source folder alone: its server and its own identity keep the exemption.
    "apps/shop/src/server/internal/rows.ts": "export const rows = 1\n",
    "apps/shop/src/internal/identity.ts": identity,
    "packages/shop/domain/package.json": json({ name: "@x/shop-model", beep: { layer: "domain" } }),
    "packages/shop/domain/src/internal/rows.ts": "export const rows = 1\n",
    "packages/shop/contract/package.json": json({ name: "@x/shop-contract", beep: { layer: "contract" } }),
    "packages/shop/contract/src/internal/rows.ts": "export const rows = 1\n",
    "packages/shop/host/package.json": json({ name: "@x/shop-host", beep: { layer: "host" } }),
    "packages/shop/host/src/internal/rows.ts": "export const rows = 1\n",
    "packages/foundation/modeling/text/package.json": json({ name: "@x/text", beep: { family: "foundation" } }),
    "packages/foundation/modeling/text/src/internal/trim.ts": "export const trim = 1\n"
  }

  /** The refusal of a file under internal/ in a UI package, for a layer as the law names it. */
  const refusal: {
    (stem: string, extension: string, layer: string): (file: string) => string
    (file: string, stem: string, extension: string, layer: string): string
  } = dual(
    4,
    (file: string, stem: string, extension: string, layer: string) =>
      `err:   ${file} sits in an internal/ folder, and in a UI package internal/ holds identity.ts and nothing else: move it to the folder of its module and give it the ending of its kind, ${stem}.<kind>.${extension} with a kind the registry holds for ${layer} (Kinds.schema.ts); private means left out of the package's exports`
  )

  /** The refusal of a file under internal/ whose name already holds at the path it moves to: it moves, keeping its name. */
  const kept = (file: string) =>
    `err:   ${file} sits in an internal/ folder, and in a UI package internal/ holds identity.ts and nothing else: move it to the folder of its module, keeping its name ${A.lastNonEmpty(Str.split("/")(file))}; private means left out of the package's exports`

  it.effect(
    "holds src/internal/identity.ts in every UI package, and keeps internal/ unasked outside UI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(ui, judged)
      expect(printed(report)).toEqual([
        "out: block-files:check OK  14 files in 10 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  it.effect(
    "refuses any other file under internal/ in a web, the review kit, the client, the form package, the kit and an app's src/web",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...ui,
          "packages/shop/web/src/internal/Items.rules.ts": "export const rule = 1\n",
          "packages/review/src/internal/draft/words.ts": "export const words = 1\n",
          "packages/client/src/internal/receipt.schema.ts": "export const receipt = 1\n",
          "packages/foundation/ui-system/form/src/internal/errorMessage.ts": "export const message = 1\n",
          "packages/foundation/ui-system/ui/src/internal/browser.ts": "export const browser = 1\n",
          "apps/shop/src/web/internal/Shell.rules.ts": "export const rule = 1\n",
          // Only the source's own identity.ts is held: a module's own internal/ holds nothing, its identity.ts included.
          "packages/shop/web/src/Items/internal/identity.ts": identity
        },
        judged
      )
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        kept("apps/shop/src/web/internal/Shell.rules.ts"),
        kept("packages/client/src/internal/receipt.schema.ts"),
        // A ui-system library's file holds a kind's ending, as every UI layer's does (rule holds lifts the library's
        // file with no ending), so the move names one.
        refusal("packages/foundation/ui-system/form/src/internal/errorMessage.ts", "errorMessage", "ts", "a library"),
        refusal("packages/foundation/ui-system/ui/src/internal/browser.ts", "browser", "ts", "a library"),
        refusal("packages/review/src/internal/draft/words.ts", "words", "ts", "the review kit"),
        refusal("packages/shop/web/src/Items/internal/identity.ts", "identity", "ts", "a web"),
        kept("packages/shop/web/src/internal/Items.rules.ts")
      ])
    })
  )

  const listed = "packages/review/src/internal/parts.tsx"
  const reviewLedger = `packages/review/${blockFilesLedger}`
  const held = { ...ui, [listed]: "export const Part = () => null\n", [reviewLedger]: json(R.singleton(listed, 1)) }

  it.effect(
    "holds a listed file at its number and refuses an unlisted one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kept = yield* inTree(held, onBranch({}))
      expect(printed(kept)).toEqual([
        `out: block-files:check OK  15 files in 10 packages, each ending a kind its layer holds and each block in the file its ending names, but the 1 file ${blockFilesLedger} lists, each at its number`
      ])
      const added = yield* inTree(
        held,
        onBranch({ after: { "packages/review/src/internal/sizing.ts": "export const size = 1\n" } })
      )
      expect(A.drop(printed(added), 1)).toEqual([
        refusal("packages/review/src/internal/sizing.ts", "sizing", "ts", "the review kit")
      ])
    })
  )

  it.effect(
    "takes a file's line off once it leaves internal/, and moves it with a rename git sees",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const gone = yield* inTree(held, onBranch({ commands: [["git", "rm", "-q", listed]] }))
      expect(A.drop(printed(gone), 1)).toEqual([
        `err:   ${listed}  is in ${reviewLedger} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off, so a new file at its path inherits nothing`
      ])
      const to = "packages/review/src/Grid/Parts.component.tsx"
      const moved = yield* inTree(
        held,
        onBranch({
          commands: [
            ["mkdir", "-p", "packages/review/src/Grid"],
            ["git", "mv", listed, to]
          ]
        })
      )
      expect(A.drop(printed(moved), 1)).toEqual([
        `err:   ${listed}  is in ${reviewLedger} but was moved to ${to}: move its line to ${to}, or take it off if ${to} breaks the rule no more`
      ])
    })
  )

  // A rule added later counts in the same number: here a web file under internal/ that also picks an event's class by
  // name, which `pickedByName` refuses in every package of a context.
  it.effect(
    "adds every line that names a file to its number, whatever rule said it, and names the new ones when it grew",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/shop/web/src/internal/draft.ts"
      const webLedger = `packages/shop/web/${blockFilesLedger}`
      const one = { ...ui, [file]: "export const draft = 1\n", [webLedger]: json(R.singleton(file, 1)) }
      const grew = yield* inTree(
        one,
        onBranch({
          after: R.singleton(file, 'import { Event } from "./Opened.event.ts"\nexport const draft = Event\n')
        })
      )
      expect(A.drop(printed(grew), 1)).toEqual([
        refusal(file, "draft", "ts", "a web"),
        `err:   ${file}:1 imports Event by name from ./Opened.event.ts: import the file whole, \`import * as Opened from "./Opened.event.ts"\`, and write Opened.Event`,
        `err:   ${file}  breaks the rule in 2 places, more than the 1 ${blockFilesLedger} holds it to: a listed file may only lose places. Fix the new ones`
      ])
    })
  )

  it("says a listed file that breaks the law no more is to come off, and one that lost a line is to be lowered", () => {
    const file = "packages/review/src/internal/parts.tsx"
    const line = BlockFilesFinding.cases.Unkind.make({ file, says: "sits in an internal/ folder", write: "move it" })
    expect(heldToLedger([], { ledger: R.singleton(file, 1), read: [file] })).toEqual([
      BlockFilesFinding.cases.Standing.make({
        file,
        standing: Standing.cases.Clean.make({}),
        words: `is listed in ${blockFilesLedger} but breaks the rule no more: take its line off`
      })
    ])
    expect(heldToLedger([line], { ledger: R.singleton(file, 2), read: [file] })).toEqual([
      BlockFilesFinding.cases.Standing.make({
        file,
        standing: Standing.cases.Fell.make({ now: 1, held: 2 }),
        words: `breaks the rule in 1 places, fewer than the 2 ${blockFilesLedger} holds it to: lower its number to 1`
      })
    ])
    // A file the law did not read is left to ledgerAgainst, which says so once.
    expect(heldToLedger([line], { ledger: { [file]: 1, "gone.ts": 1 }, read: [file] })).toEqual([])
  })

  it.effect(
    "refuses a ledger that rose above main's, or lists a file main does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const raised = yield* inTree(held, onBranch({ after: R.singleton(reviewLedger, json(R.singleton(listed, 2))) }))
      expect(A.drop(printed(raised), 1)).toEqual([
        `err:   ${listed}  breaks the rule in 1 places, fewer than the 2 ${blockFilesLedger} holds it to: lower its number to 1`,
        `err:   ${listed}  is held at 2 in ${reviewLedger}, above the 1 main holds it to: a number only falls`
      ])
      const sizing = "packages/review/src/internal/sizing.ts"
      const added = yield* inTree(
        held,
        onBranch({ after: { [sizing]: "export const size = 1\n", [reviewLedger]: json({ [listed]: 1, [sizing]: 1 }) } })
      )
      expect(A.drop(printed(added), 1)).toEqual([
        `err:   ${sizing}  is in ${reviewLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      ])
    })
  )
})

describe("laws block-files: a web state file is one machine, read whole", () => {
  /** The law's report once main holds the tree and the branch has written `after`. */
  const onBranch = Effect.fn("onBranch")(function* (
    after: Tree
  ): Effect.fn.Return<ReturnType<ReturnType<typeof render>>, RepoError, Repo> {
    const repo = yield* Repo
    yield* onMain()
    yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
      concurrency: 1,
      discard: true
    })
    const found = yield* blockFiles()
    return render(BlockFilesFinding.blockFilesSentence)(found)
  })

  const machine =
    'export type State = { readonly n: number }\nexport type Message = { readonly _tag: "Add" }\nexport type Intent = never\nexport const initial: State = { n: 0 }\nexport const update = (state: State): State => state\n'
  const marker = ledgerReadsFile(blockFilesLedger)
  const webLedger = `packages/shop/web/${blockFilesLedger}`

  // A web package whose state file is one machine and whose every reader, a test through the package's name included,
  // reads it whole; and what the rule does not read: a domain's state file and its picks, the review region's machine,
  // the app, a dynamic import and the generated Encoded types' test.
  const whole = {
    [marker]: json({ reads: blockFilesRules }),
    "packages/shop/web/package.json": json({
      name: "@x/shop-web",
      beep: { family: "context", layer: "web" },
      exports: { "./CartMachine": "./src/Cart.state.ts", "./*.state": "./src/*.state.ts" }
    }),
    // Its own cases and guards beside the five names pass.
    "packages/shop/web/src/Cart.state.ts": `${machine}export const isEmpty = (state: State): boolean => state.n === 0\n`,
    "packages/shop/web/src/Cart.atoms.ts":
      'import * as CartState from "./Cart.state.ts"\nexport const cart = CartState.update(CartState.initial)\n',
    "packages/shop/web/src/Cart.screen.tsx":
      'import type * as CartState from "./Cart.state.ts"\nexport const Cart = (_: { readonly state: CartState.State }) => null\n',
    "packages/shop/web/src/Cart.rules.ts":
      'export * as CartState from "./Cart.state.ts"\nexport * from "./Tax.rules.ts"\n',
    "packages/shop/web/test/Cart.test.ts":
      'import * as CartState from "@x/shop-web/CartMachine"\nexport const t = CartState.initial\nexport const later = () => import("../src/Cart.state.ts")\n',
    "packages/shop/web/test/Encoded.types.test.ts":
      'import type * as M1 from "../src/Cart.state.ts"\nexport type T = M1.State\n',
    "packages/shop/domain/package.json": json({ name: "@x/shop-model", beep: { layer: "domain" } }),
    "packages/shop/domain/src/Basket/Basket.state.ts": "export const State = 1\n",
    "packages/shop/domain/src/Basket/Basket.rules.ts":
      'import { State } from "./Basket.state.ts"\nexport const opened = State\n',
    "packages/shop/domain/test/Basket.test.ts":
      'import { State } from "../src/Basket/Basket.state.ts"\nexport const t = State\n',
    "packages/review/package.json": json({ name: "@x/review", beep: { family: "ui-system", layer: "review" } }),
    "packages/review/src/ReviewDraft.rules.ts": "export type ReviewState = number\nexport const act = () => 1\n",
    "packages/review/src/Review.atoms.ts": 'import { act } from "./ReviewDraft.rules.ts"\nexport const acted = act\n',
    "apps/shop/package.json": json({ name: "@x/shop-app" }),
    "apps/shop/src/web/Shell.component.tsx":
      'import { initial } from "@x/shop-web/CartMachine"\nexport const Shell = () => initial\n'
  }

  it.effect(
    "passes a machine read whole, and reads no domain, review region, app, dynamic import or generated test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(whole, judged)
      expect(printed(report)).toEqual([
        "out: block-files:check OK  11 files in 4 packages, each ending a kind its layer holds and each block in the file its ending names"
      ])
    })
  )

  const bag = "packages/shop/web/src/Bag.state.ts"
  const bagAtoms = "packages/shop/web/src/Bag.atoms.ts"
  const shapeless = {
    ...whole,
    [bag]: "export type BagState = number\nexport type Message = never\nexport const initial = 0\n",
    [bagAtoms]:
      'import { initial } from "./Bag.state.ts"\nimport type { BagState } from "./Bag.state.ts"\nimport * as Bag from "./Bag.state.ts"\nexport type { Message } from "./Bag.state.ts"\nexport * from "./Bag.state.ts"\nexport const bag = [initial, Bag]\n',
    "packages/shop/web/src/Bag.test.ts": 'import { initial } from "./Bag.state.ts"\nexport const t = initial\n',
    "packages/shop/web/test/Bag.test.ts": 'import { initial } from "@x/shop-web/Bag.state"\nexport const t = initial\n',
    "packages/shop/web/test/Broken.test.ts": "import {\n"
  }

  it.effect(
    "refuses each missing name, and a pick, a type's pick, a namespace of another name, a name handed on and every name handed on flat, in source and tests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(shapeless, judged)
      expect(report.failed).toBe(true)
      const missing = (name: string) =>
        `err:   ${bag} exports no ${name}: a web state file is one machine, read whole as BagState: export State, Message, Intent, initial and update, so its readers write BagState.${name}, with the state's own cases beside them`
      expect(A.drop(printed(report), 1)).toEqual([
        `err:   ${bagAtoms}:1 imports initial by name from ./Bag.state.ts: a web state file is read whole: \`import * as BagState from "./Bag.state.ts"\`, and write BagState.initial`,
        `err:   ${bagAtoms}:2 imports BagState by name from ./Bag.state.ts: a web state file is read whole: \`import type * as BagState from "./Bag.state.ts"\`, and write BagState.BagState`,
        `err:   ${bagAtoms}:3 reads ./Bag.state.ts whole as Bag: a web state file is read under its stem and State: \`import * as BagState from "./Bag.state.ts"\`, and write BagState.State`,
        `err:   ${bagAtoms}:4 hands Message on by name from ./Bag.state.ts: a web state file is read whole: hand it on whole, \`export type * as BagState from "./Bag.state.ts"\`, or let its readers import it whole`,
        `err:   ${bagAtoms}:5 hands every name of ./Bag.state.ts on flat: a web state file is read whole: hand it on whole, \`export * as BagState from "./Bag.state.ts"\`, or let its readers import it whole`,
        missing("State"),
        missing("Intent"),
        missing("update"),
        'err:   packages/shop/web/test/Bag.test.ts:1 imports initial by name from @x/shop-web/Bag.state: a web state file is read whole: `import * as BagState from "@x/shop-web/Bag.state"`, and write BagState.initial',
        "err:   packages/shop/web/test/Broken.test.ts could not be read, so its blocks were not checked: the parser could not read its imports",
        'err:   packages/shop/web/src/Bag.test.ts:1 imports initial by name from ./Bag.state.ts: a web state file is read whole: `import * as BagState from "./Bag.state.ts"`, and write BagState.initial'
      ])
    })
  )

  // The ledger, as main holds it with the marker: the bag's five picks and its three names, and its test's pick.
  const lines = {
    [bag]: 3,
    [bagAtoms]: 5,
    "packages/shop/web/src/Bag.test.ts": 1,
    "packages/shop/web/test/Bag.test.ts": 1
  }
  const listed = {
    ...shapeless,
    "packages/shop/web/test/Broken.test.ts": "export const fixed = 1\n",
    [webLedger]: json(lines)
  }

  it.effect(
    "holds a listed file at its number, refuses a new one, and counts a file's internal/ line and its picks together",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kept = yield* inTree(listed, onBranch({}))
      expect(printed(kept)).toEqual([
        `out: block-files:check OK  16 files in 4 packages, each ending a kind its layer holds and each block in the file its ending names, but the 4 files ${blockFilesLedger} lists, each at its number`
      ])
      const added = yield* inTree(
        listed,
        onBranch({
          "packages/shop/web/src/Till.atoms.ts":
            'import { update } from "./Cart.state.ts"\nexport const till = update\n'
        })
      )
      expect(A.drop(printed(added), 1)).toEqual([
        'err:   packages/shop/web/src/Till.atoms.ts:1 imports update by name from ./Cart.state.ts: a web state file is read whole: `import * as CartState from "./Cart.state.ts"`, and write CartState.update'
      ])
      const grew = yield* inTree(
        listed,
        onBranch(R.singleton(bagAtoms, `${'import { initial as again } from "./Bag.state.ts"\n'}${listed[bagAtoms]}`))
      )
      expect(A.drop(printed(grew), 1)).toContainEqual(
        `err:   ${bagAtoms}  breaks the rule in 6 places, more than the 5 ${blockFilesLedger} holds it to: a listed file may only lose places. Fix the new ones`
      )
      // A web file under internal/ that picks from a state file: its internal/ line and its pick are one number.
      const draft = "packages/shop/web/src/internal/draft.ts"
      const both = yield* inTree(
        {
          ...listed,
          [draft]: 'import { initial } from "../Cart.state.ts"\nexport const draft = initial\n',
          [webLedger]: json(R.set(lines, draft, 2))
        },
        onBranch({})
      )
      expect(printed(both)).toEqual([expect.stringContaining("block-files:check OK")])
    })
  )

  it.effect(
    "rises once, for the rule state, against a main whose ledger was written for internal alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // Main lists the file under internal/ at 1 and has no marker; the branch adds the rule's lines and the marker.
      const draft = "packages/shop/web/src/internal/draft.ts"
      const before = {
        ...whole,
        [marker]: "",
        [draft]: 'import { initial } from "../Cart.state.ts"\nexport const draft = initial\n',
        [webLedger]: json(R.singleton(draft, 1))
      }
      const onMainOnly = R.filter(before, Str.isNonEmpty)
      const risen = { [marker]: json({ reads: blockFilesRules }), [webLedger]: json(R.singleton(draft, 2)) }
      const rose = yield* inTree(onMainOnly, onBranch(risen))
      expect(printed(rose)).toEqual([expect.stringContaining("block-files:check OK")])
      // While it rises, only rule state's places join: a new internal/ file, rule internal's alone, is refused.
      const other = "packages/shop/web/src/internal/other.ts"
      const widened = yield* inTree(
        onMainOnly,
        onBranch({
          ...risen,
          [other]: "export const other = 1\n",
          [webLedger]: json({ [draft]: 2, [other]: 1 })
        })
      )
      expect(A.drop(printed(widened), 1)).toEqual([
        `err:   ${other}  is in ${webLedger} but not on main, at 1, and the rule state and holds of block-files, which its ledger rises once for, finds 0 of those places: only that rule's places join the ledger. Fix the file's other places instead, or, if they came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      ])
      // The same ledger against a main that has the marker already: the rise is refused.
      const again = yield* inTree(R.set(onMainOnly, marker, json({ reads: blockFilesRules })), onBranch(risen))
      expect(A.drop(printed(again), 1)).toEqual([
        `err:   ${draft}  is held at 2 in ${webLedger}, above the 1 main holds it to: a number only falls`
      ])
    })
  )

  it.effect(
    "while it rises, counts a web test's and a test beside its source's state picks as rule state's, and a model test's picks as internal's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const draft = "packages/shop/web/src/internal/draft.ts"
      const onMainOnly = {
        ...R.remove(whole, marker),
        [draft]: 'import { initial } from "../Cart.state.ts"\nexport const draft = initial\n',
        [webLedger]: json(R.singleton(draft, 1))
      }
      const webTest = "packages/shop/web/test/Till.test.ts"
      const besideTest = "packages/shop/web/src/Till.test.ts"
      const modelTest = "packages/shop/domain/test/Opened.test.ts"
      const modelLedger = `packages/shop/domain/${blockFilesLedger}`
      const rose = yield* inTree(
        onMainOnly,
        onBranch({
          [marker]: json({ reads: blockFilesRules }),
          [webTest]: 'import { initial } from "../src/Cart.state.ts"\nexport const t = initial\n',
          [besideTest]: 'import { update } from "./Cart.state.ts"\nexport const t = update\n',
          [modelTest]: 'import { evolve } from "../src/Basket/events/Opened.event.ts"\nexport const t = evolve\n',
          [webLedger]: json({ [draft]: 2, [webTest]: 1, [besideTest]: 1 }),
          [modelLedger]: json(R.singleton(modelTest, 1))
        })
      )
      // The two web tests' picks are rule state's and come in; the model test's pick is rule internal's and may not.
      expect(A.drop(printed(rose), 1)).toEqual([
        `err:   ${modelTest}  is in ${modelLedger} but not on main, at 1, and the rule state and holds of block-files, which its ledger rises once for, finds 0 of those places: only that rule's places join the ledger. Fix the file's other places instead, or, if they came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      ])
    })
  )
})

layer(here)("the pilot's real files against rule state", (it) => {
  it.effect(
    "the upload's and the item editor's files read their state file whole and nothing by name; Notices, the kit's PageHeader and Views read no state file by name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const inWeb = yield* repo.files(repo.join(repo.root, "packages/catalog/web/src"))
      const states = A.filter(
        A.map(inWeb, (path) => repo.relative(path, repo.root)),
        (file) => Str.endsWith(".state.ts")(file)
      )
      const inNotices = yield* repo.files(repo.join(repo.root, noticesFolder))
      const files = A.appendAll(
        A.filter(
          A.map(inNotices, (path) => repo.relative(path, repo.root)),
          (file) => /\.tsx?$/.test(file)
        ),
        [pageHeaderSource, viewsSource, ...stateWholeReaders]
      )
      const read = yield* Effect.forEach(
        files,
        Effect.fnUntraced(function* (
          file: string
        ): Effect.fn.Return<{ readonly states: number; readonly said: ReadonlyArray<string> }, RepoError> {
          const source = yield* repo.text(repo.join(repo.root, file))
          const found = O.getOrElse(readModuleImports({ file, source }), A.empty)
          const stateOf = (specifier: string) => stateFileOf({ importer: file, specifier, packages: [], states })
          return {
            states: A.filter(found, (one) => O.isSome(stateOf(one.from))).length,
            said: A.map(
              readWhole(file, found, stateOf),
              (finding) => BlockFilesFinding.blockFilesSentence(finding).text
            )
          }
        }),
        { concurrency: 1 }
      )
      // Not empty: those files read a state file, whole.
      expect(A.reduce(read, 0, (sum, one) => sum + one.states)).toBeGreaterThan(0)
      expect(A.flatMap(read, (one) => one.said)).toEqual([])
    })
  )
})

// Rule holds: each UI file exports what its kind's row says it holds (`Kind.uiHolds`).
describe("laws block-files: a UI file exports what its kind holds", () => {
  const errorClass = `${schema}export class Failed extends S.TaggedError<Failed, { readonly brand: unique symbol }>()("Failed", {}) {}\n`
  const atom = 'import * as Atom from "effect/reactivity/Atom"\n'

  /** Each line rule holds says of one file of a web package, as the law writes it. */
  const said: {
    (source: string, options: { readonly layer?: KindLayer }): (file: string) => ReadonlyArray<string>
    (file: string, source: string, options: { readonly layer?: KindLayer }): ReadonlyArray<string>
  } = dual(
    3,
    (file: string, source: string, { layer = "web" }: { readonly layer?: KindLayer }): ReadonlyArray<string> =>
      A.map(
        holdsIn({ file, source, layer, root: O.none() }),
        (finding) => BlockFilesFinding.blockFilesSentence(finding).text
      )
  )

  /** The names rule holds refuses in one file. */
  const refused: {
    (source: string, options: { readonly layer?: KindLayer }): (file: string) => ReadonlyArray<string>
    (file: string, source: string, options: { readonly layer?: KindLayer }): ReadonlyArray<string>
  } = dual(
    3,
    (file: string, source: string, { layer = "web" }: { readonly layer?: KindLayer }): ReadonlyArray<string> =>
      A.filterMap(holdsIn({ file, source, layer, root: O.none() }), (finding) =>
        BlockFilesFinding.guards.Unheld(finding) ? Result.succeed(finding.name) : Result.failVoid
      )
  )

  // Each kind's row, one export it holds and one it does not: the file, its layer, what passes and what is refused.
  const rows: ReadonlyArray<readonly [file: string, layer: KindLayer, passes: string, refuses: string, name: string]> =
    [
      [
        "src/Items.screen.tsx",
        "web",
        "export const ItemsPage = () => <main />\n",
        "export const pageSize = 50\n",
        "pageSize"
      ],
      [
        "src/Row.component.tsx",
        "web",
        "export const Row = () => <tr />\n",
        "export const useRow = () => 1\n",
        "useRow"
      ],
      ["src/Items.atoms.ts", "web", `${atom}export const count = Atom.make(0)\n`, "export const limit = 3\n", "limit"],
      [
        "src/Review.runtime.ts",
        "review",
        `${atom}export const runtime = Atom.runtime(layer)\n`,
        "export const useRuntime = () => 1\n",
        "useRuntime"
      ],
      [
        "src/values/Filter.value.ts",
        "web",
        `${schema}export const Filter = S.Struct({})\n`,
        "export const useFilter = () => 1\n",
        "useFilter"
      ],
      [
        "src/Items.rules.ts",
        "web",
        "export const total = (n: number): number => n\n",
        "export const limit = 3\n",
        "limit"
      ],
      [
        "src/Items.data.ts",
        "web",
        "export const limit = 3\n",
        "export const total = (n: number): number => n\n",
        "total"
      ],
      ["src/Clipboard.browser.ts", "web", "export const copy = () => 1\n", "export const limit = 3\n", "limit"],
      ["src/Items.hook.ts", "web", "export const useItems = () => 1\n", "export const items = () => 1\n", "items"],
      [
        "src/ItemEdit.form.ts",
        "web",
        "export const itemEdit = makeForm()\n",
        "export const useItemEdit = () => 1\n",
        "useItemEdit"
      ],
      ["src/Reader.main.ts", "web", "self.onmessage = () => undefined\n", "export const read = () => 1\n", "read"]
    ]

  it("passes an export each kind holds and refuses one it does not, on every UI row but state's", () => {
    for (const [file, layer, passes, refuses, name] of rows) {
      const path = `packages/shop/${layer}/${file}`
      expect([file, said(path, passes, { layer })]).toEqual([file, []])
      expect([file, refused(path, `${passes}${refuses}`, { layer })]).toEqual([file, [name]])
    }
  })

  it("says what the export is, what the file holds and where it goes", () => {
    expect(
      said(
        "packages/shop/web/src/Items.atoms.ts",
        `${atom}export const count = Atom.make(0)\nexport const limit = 3\n`,
        {}
      )
    ).toEqual([
      "  packages/shop/web/src/Items.atoms.ts:3 exports limit, a literal constant, which its kind's file does not hold (it holds atoms, write atoms and functions that answer an atom): move it to Items.data.ts, beside this file, which holds a table of constants"
    ])
  })

  // decision: 2026-11-30-a-runtime-file-refuses-a-literal-constant-and-a-schema
  it("refuses a literal constant and a schema in a runtime file, each sent to its own kind's file", () => {
    expect(
      said(
        "packages/shop/web/src/Items.runtime.ts",
        `${schema}export const open = () => 1\nexport const limit = 3\nexport const Kept = S.Struct({})\n`,
        {}
      )
    ).toEqual([
      "  packages/shop/web/src/Items.runtime.ts:3 exports limit, a literal constant, which its kind's file does not hold (it holds the context's atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry): move it to Items.data.ts, beside this file, which holds a table of constants",
      "  packages/shop/web/src/Items.runtime.ts:4 exports Kept, a schema, which its kind's file does not hold (it holds the context's atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry): move it to values/Kept.value.ts, a file of its own in the same module, which holds one exported UI shape, the file named for it, with its helpers and the lists only it uses"
    ])
  })

  // decision: 2026-11-30-an-export-its-layer-holds-no-kind-for-is-refused
  // The client holds no data and no hook
  // kind, so neither has a file beside the atoms file to move to.
  it("refuses an export its layer holds no kind for, and sends it to the package that uses it", () => {
    expect(
      said(
        "packages/client/src/Items.atoms.ts",
        `${atom}export const count = Atom.make(0)\nexport const limit = 3\nexport const useItems = () => 1\n`,
        { layer: "client" }
      )
    ).toEqual([
      "  packages/client/src/Items.atoms.ts:3 exports limit, a literal constant, which its kind's file does not hold (it holds atoms, write atoms and functions that answer an atom): the client holds no kind for it: move it to the package that uses it",
      "  packages/client/src/Items.atoms.ts:4 exports useItems, a hook, which its kind's file does not hold (it holds atoms, write atoms and functions that answer an atom): the client holds no kind for it: move it to the package that uses it"
    ])
  })

  it("passes a tagged error in every kind's file, and a type anywhere", () => {
    for (const [file, layer] of rows) {
      const path = `packages/shop/${layer}/${file}`
      expect([
        file,
        refused(path, `${errorClass}export type Shown = string\nexport interface Kept { readonly n: number }\n`, {
          layer
        })
      ]).toEqual([file, []])
    }
  })

  // `.data.tsx` is not an ending the repository writes (the cells decision keeps one extension a kind); it is used here
  // so the parser reads the JSX. A real `.data.ts` holding JSX gives an Unread line: see the case below.
  it("passes a data file that names a component, and refuses one that draws JSX", () => {
    expect(
      said(
        "packages/shop/web/src/Items.data.tsx",
        'import { PriceCell } from "./PriceCell.component.tsx"\nexport const columns = [{ id: "price", cell: PriceCell }]\n',
        {}
      )
    ).toEqual([])
    expect(
      refused(
        "packages/shop/web/src/Items.data.tsx",
        'export const columns = [{ id: "price", cell: () => <b /> }]\n',
        {}
      )
    ).toEqual(["columns"])
  })

  it("names a UI value file for the shape it exports, and a slice's root runtime for its client and its Api", () => {
    expect(
      said("packages/shop/web/src/values/Filter.value.ts", `${schema}export const Level = S.String\n`, {})
    ).toEqual([
      "  packages/shop/web/src/values/Filter.value.ts exports no Filter: a UI value file is named for the one shape it exports: export Filter here, or name the file for the shape it holds"
    ])
    const root = "packages/shop/web/src/Shop.runtime.ts"
    expect(
      A.map(
        holdsIn({
          file: root,
          source: "export const ShopClient = make()\n",
          layer: "web",
          root: O.some({ file: root, context: "shop" })
        }),
        (finding) => BlockFilesFinding.blockFilesSentence(finding).text
      )
    ).toEqual([
      "  packages/shop/web/src/Shop.runtime.ts exports no shopApi: a slice's root runtime file exports ShopClient, the service its Api is called through, and shopApi, its atoms of the Api: export shopApi here"
    ])
  })

  it("reads no state file, and no file whose layer does not hold its kind", () => {
    expect(said("packages/shop/web/src/Cart.state.ts", "export const limit = 3\n", {})).toEqual([])
    expect(said("packages/shop/host/src/Items.atoms.ts", "export const limit = 3\n", { layer: "host" })).toEqual([])
  })

  it("refuses a value handed on from a file of another kind, and passes one of the same kind, a state file or a key", () => {
    const rules = "packages/shop/web/src/Items.rules.ts"
    expect(
      refused(
        rules,
        'export * from "./Items.atoms.ts"\nexport { limit } from "./Items.data"\nexport * from "./Basket.atoms.js"\n',
        {}
      )
    ).toEqual(["*", "limit", "*"])
    expect(
      said(
        rules,
        'export * from "./Totals.rules.ts"\nexport { picked } from "./Cart.state.ts"\nexport { importView } from "@inventory/catalog-web/Imports"\n',
        {}
      )
    ).toEqual([])
  })

  it("leaves a name ending Words or Sentence to the words law, whatever it is", () => {
    expect(said("packages/shop/web/src/Items.rules.ts", 'export const itemsWords = { title: "Items" }\n', {})).toEqual(
      []
    )
    expect(
      said(
        "packages/shop/web/src/Review.data.ts",
        "export const reviewWords = (n: number) => n\nexport const countSentence = () => 1\n",
        {}
      )
    ).toEqual([])
  })

  it("passes a capitalised value a component file exports, which may be a component, and refuses a lowercase one", () => {
    const row = "packages/shop/web/src/Row.component.tsx"
    expect(said(row, "export const RowContext = createContext(null)\n", {})).toEqual([])
    expect(said(row, "export const Row = Object.assign(() => <tr />, { Cell: () => <td /> })\n", {})).toEqual([])
    expect(
      refused(row, "export const rowContext = createContext(null)\nexport const row = () => <tr />\n", {})
    ).toEqual(["rowContext", "row"])
  })

  it("knows a component or a hook by its own name, whatever name it is exported under", () => {
    expect(
      said("packages/shop/web/src/Row.component.tsx", "const Row = () => <tr />\nexport { Row as RowLine }\n", {})
    ).toEqual([])
    expect(
      said(
        "packages/shop/web/src/Items.screen.tsx",
        "const ItemsPage = () => <main />\nexport { ItemsPage as default }\n",
        {}
      )
    ).toEqual([])
    expect(
      said("packages/shop/web/src/Items.hook.ts", "export default function useItems() { return 1 }\n", {})
    ).toEqual([])
    expect(
      said("packages/shop/web/src/Items.hook.ts", "const useItems = () => 1\nexport { useItems as default }\n", {})
    ).toEqual([])
  })

  // decision: 2026-11-30-a-hook-file-also-holds-the-react-contexts-its-hooks-read
  // The syntax tells a context by a
  // call of createContext, or by a name destructured from a call beside a use<X> name; beside no hook it is a value.
  it("passes the React contexts a hook file's hooks read, and refuses them in a hook file with no hook", () => {
    const hook = "packages/shop/web/src/Form.hook.ts"
    expect(
      said(
        hook,
        "export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()\n",
        {}
      )
    ).toEqual([])
    expect(
      said(
        hook,
        'import { createContext } from "react"\nexport const FormContext = createContext(null)\nexport const useForm = () => 1\n',
        {}
      )
    ).toEqual([])
    expect(refused(hook, "export const { fieldContext, formContext } = createFormHookContexts()\n", {})).toEqual([
      "fieldContext",
      "formContext"
    ])
    expect(
      refused(hook, 'import { createContext } from "react"\nexport const FormContext = createContext(null)\n', {})
    ).toEqual(["FormContext"])
    expect(refused(hook, "export const useForm = () => 1\nexport const limit = 3\n", {})).toEqual(["limit"])
    // A name taken apart from a call passes only beside a use<X> name of the same destructuring, not beside any hook.
    expect(refused(hook, "export const { aThing } = makeX()\nexport const useB = () => 1\n", {})).toEqual(["aThing"])
    // Names taken apart from an object written out are no context, whatever stands beside them.
    expect(refused(hook, "export const { limit, useX } = { limit: 3, useX: () => 1 }\n", {})).toEqual(["limit"])
  })

  it("sends a lowercase context a component file exports beside a hook to the hook file", () => {
    expect(
      said("packages/shop/web/src/Row.component.tsx", "export const { rowContext, useRow } = createRowContexts()\n", {})
    ).toEqual([
      "  packages/shop/web/src/Row.component.tsx:1 exports rowContext, a React context, which its kind's file does not hold (it holds React components that are no screen, a flat compound: each named <Stem> or starting with it, its props <Component>Props): move it to Row.hook.ts, beside this file, which holds use<X> functions, each a React hook, and the React contexts they read",
      "  packages/shop/web/src/Row.component.tsx:1 exports useRow, a hook, which its kind's file does not hold (it holds React components that are no screen, a flat compound: each named <Stem> or starting with it, its props <Component>Props): move it to Row.hook.ts, beside this file, which holds use<X> functions, each a React hook, and the React contexts they read"
    ])
  })

  it("says a .data.ts that holds JSX could not be read, since a .ts is parsed without JSX", () => {
    expect(
      A.map(
        holdsIn({
          file: "packages/shop/web/src/Items.data.ts",
          source: 'export const columns = [{ id: "price", cell: () => <b /> }]\n',
          layer: "web",
          root: O.none()
        }),
        BlockFilesFinding.guards.Unread
      )
    ).toEqual([true])
  })

  /** The law's report once main holds the tree and the branch has written `after`. */
  const onBranch = Effect.fn("onBranch")(function* (
    after: Tree
  ): Effect.fn.Return<ReturnType<ReturnType<typeof render>>, RepoError, Repo> {
    const repo = yield* Repo
    yield* onMain()
    yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
      concurrency: 1,
      discard: true
    })
    const found = yield* blockFiles()
    return render(BlockFilesFinding.blockFilesSentence)(found)
  })

  const marker = ledgerReadsFile(blockFilesLedger)
  const webLedger = `packages/shop/web/${blockFilesLedger}`
  const atoms = "packages/shop/web/src/Items.atoms.ts"
  const web = {
    "packages/shop/web/package.json": json({ name: "@x/shop-web", beep: { family: "context", layer: "web" } }),
    [atoms]: `${atom}export const count = Atom.make(0)\nexport const limit = 3\nexport const size = 4\n`,
    "packages/shop/web/src/Items.screen.tsx": "export const ItemsPage = () => <main />\n"
  }

  it.effect(
    "reads no file under internal/ and no test, and refuses a ui-system library's file with no ending",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...web,
          [atoms]: `${atom}export const count = Atom.make(0)\n`,
          // Refused by rule internal alone: rule holds does not read it.
          "packages/shop/web/src/internal/Items.atoms.ts": "export const limit = 3\n",
          "packages/shop/web/test/Items.atoms.ts": "export const limit = 3\n",
          "packages/shop/web/src/Items.atoms.test.ts": "export const limit = 3\n",
          "packages/foundation/ui-system/ui/package.json": json({
            name: "@x/ui",
            beep: { family: "ui-system", layer: "library" }
          }),
          "packages/foundation/ui-system/ui/src/Theme.tsx": "export const Theme = () => null\n",
          "packages/foundation/modeling/text/package.json": json({ name: "@x/text", beep: { family: "foundation" } }),
          "packages/foundation/modeling/text/src/Text.ts": "export const trim = 1\n"
        },
        judged
      )
      expect(A.drop(printed(report), 1)).toEqual([
        "err:   packages/foundation/ui-system/ui/src/Theme.tsx has no ending, so nothing says what kind of file it is: name it Theme.<kind>.tsx, with a kind the registry holds for a library (Kinds.schema.ts)",
        "err:   packages/shop/web/src/internal/Items.atoms.ts sits in an internal/ folder, and in a UI package internal/ holds identity.ts and nothing else: move it to the folder of its module, keeping its name Items.atoms.ts; private means left out of the package's exports"
      ])
    })
  )

  // decision: 2026-11-30-rule-holds-reads-the-browser-packages-browser-and-runtime-files
  it.effect(
    "reads the .browser.ts and .runtime.ts files of a foundation package of the kind browser, and no other library's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/foundation/browser/browser/package.json": json({
            name: "@x/browser",
            beep: { family: "foundation" }
          }),
          "packages/foundation/browser/browser/src/Storage.browser.ts":
            "export const read = () => 1\nexport const limit = 3\n",
          "packages/foundation/browser/browser/src/Page.runtime.ts":
            "export const open = () => 1\nexport const size = 4\n",
          // Not read: another kind of the same package, and the same kinds in another library.
          "packages/foundation/browser/browser/src/Keys.rules.ts": "export const limit = 3\n",
          "packages/foundation/modeling/text/package.json": json({ name: "@x/text", beep: { family: "foundation" } }),
          "packages/foundation/modeling/text/src/Text.browser.ts": "export const limit = 3\n"
        },
        judged
      )
      expect(A.map(A.drop(printed(report), 1), (line) => Str.takeLeft(line, 96))).toEqual([
        "err:   packages/foundation/browser/browser/src/Page.runtime.ts:2 exports size, a literal constan",
        "err:   packages/foundation/browser/browser/src/Storage.browser.ts:2 exports limit, a literal con"
      ])
    })
  )

  it.effect(
    "rises once by rule holds' places alone, and refuses a new place of rule internal or state in the same change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // Main's ledger was written for rules internal and state: it lists a file under internal/ at 1.
      const draft = "packages/shop/web/src/internal/draft.ts"
      const before = {
        ...web,
        [draft]: "export const draft = 1\n",
        [marker]: json({ reads: ["internal", "state"] }),
        [webLedger]: json(R.singleton(draft, 1))
      }
      const risen = { [marker]: json({ reads: blockFilesRules }), [webLedger]: json({ [draft]: 1, [atoms]: 2 }) }
      const rose = yield* inTree(before, onBranch(risen))
      expect(printed(rose)).toEqual([expect.stringContaining("block-files:check OK")])
      // Without the rise, the two places are refused.
      const unlisted = yield* inTree(before, onBranch(R.singleton(marker, json({ reads: blockFilesRules }))))
      expect(unlisted.failed).toBe(true)
      // A new place of rule internal in the same change: refused.
      const other = "packages/shop/web/src/internal/other.ts"
      const widened = yield* inTree(
        before,
        onBranch({
          ...risen,
          [other]: "export const other = 1\n",
          [webLedger]: json({ [draft]: 1, [atoms]: 2, [other]: 1 })
        })
      )
      expect(A.drop(printed(widened), 1)).toEqual([
        `err:   ${other}  is in ${webLedger} but not on main, at 1, and the rule holds of block-files, which its ledger rises once for, finds 0 of those places: only that rule's places join the ledger. Fix the file's other places instead, or, if they came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      ])
      // And a new place of rule state: a pick by name from a web state file.
      const machine =
        'export type State = { readonly n: number }\nexport type Message = { readonly _tag: "Add" }\nexport type Intent = never\nexport const initial: State = { n: 0 }\nexport const update = (state: State): State => state\n'
      const till = "packages/shop/web/src/Till.atoms.ts"
      const picked = yield* inTree(
        { ...before, "packages/shop/web/src/Cart.state.ts": machine },
        onBranch({
          ...risen,
          [till]: 'import { update } from "./Cart.state.ts"\nexport const till = update\n',
          [webLedger]: json({ [draft]: 1, [atoms]: 2, [till]: 1 })
        })
      )
      expect(A.drop(printed(picked), 1)).toEqual([
        `err:   ${till}  is in ${webLedger} but not on main, at 1, and the rule holds of block-files, which its ledger rises once for, finds 0 of those places: only that rule's places join the ledger. Fix the file's other places instead, or, if they came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      ])
    })
  )
})

layer(here)("the pilot's real files against rule holds", (it) => {
  it.effect(
    "the Notices module and the kit's PageHeader and Views export only what their kinds hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const inNotices = yield* repo.files(repo.join(repo.root, noticesFolder))
      const notices = A.filter(
        A.map(inNotices, (path) => repo.relative(path, repo.root)),
        (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)
      )
      const files: ReadonlyArray<readonly [string, KindLayer]> = A.appendAll(
        A.map(notices, (file) => [file, "web"] as const),
        [
          [pageHeaderSource, "library"],
          [viewsSource, "library"]
        ] as const
      )
      const lines = yield* Effect.forEach(
        files,
        Effect.fnUntraced(function* ([file, layer]): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
          const source = yield* repo.text(repo.join(repo.root, file))
          return A.map(
            holdsIn({ file, source, layer, root: O.none() }),
            (finding) => BlockFilesFinding.blockFilesSentence(finding).text
          )
        }),
        { concurrency: 1 }
      )
      // Not empty: the module has files of kinds rule holds reads.
      expect(notices.length).toBeGreaterThan(0)
      expect(A.flatten(lines)).toEqual([])
    })
  )
})
