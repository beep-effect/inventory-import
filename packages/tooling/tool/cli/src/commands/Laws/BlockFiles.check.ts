/**
 * Every block of a model has the file its kind is kept in, so a reader finds a block by its file's name and Verify's
 * inputs can name each kind by its ending, as the library's own layout does (`@alchemy.run/domain`'s skill, its
 * layout reference). Every kind is held.
 *
 * **Details**
 *
 * In a workspace whose `beep.layer` is `domain`, every block under `src` sits in a file whose ending keeps its kind:
 * a `Domain.View`, `Query`, `Projection`, `Stream`, `Policy`, `Saga`, `ExternalSystem`, `Api`, `Rewrite` or
 * `Compaction`, and a class extending `RpcMiddleware.Service`, in `.view.ts`, `.query.ts`, `.projection.ts`,
 * `.stream.ts`, `.policy.ts`, `.saga.ts`, `.external.ts`, `.api.ts`, `.rewrite.ts`, `.compaction.ts` or
 * `.middleware.ts`, and a file with one of those endings holds that block alone, but for three second kinds the
 * library's own templates write beside it, each only in a file that holds its block: a `Domain.Event` beside the view
 * that emits it (`Statement.view.ts`, the example in `@alchemy.run/domain/src/View.ts`, "Emitting events") and beside
 * the stream whose entries it is (`AccountCard.stream.ts`, `references/building-blocks.md`, "Stream"), and a
 * `Domain.Rejection` beside the saga that fails with it (the example in `@alchemy.run/domain/src/Saga.ts`, "Declaring a
 * saga"). No other template does: `src/Decision.ts`'s example writes a whole model in one block of code, and
 * `building-blocks.md`, "Decision", puts the same in a file each. A `Domain.Model` sits in `.model.ts`, with the
 * `Domain.Relation`s it lists; a `Domain.Aggregate` in `.aggregate.ts`, a `Domain.Decision` in `.decision.ts`; a
 * `Domain.Command`, its `Domain.Event`s and its `Domain.Rejection`s in `.command.ts` (the layout's
 * `OpenAccount.command.ts`, "command + its events + its rejections"), and a rejection shared by several commands in
 * `.rejection.ts` or beside the aggregate or decision that returns it; a `Domain.RequestContext` in `.context.ts`,
 * with the schema it carries. A relation in a `.model.ts`, and a rejection in a `.aggregate.ts` or `.decision.ts`, is
 * kept only where the file declares its model, aggregate or decision. A command or an event is never kept in an
 * aggregate's or a decision's file: each has a file of its own. A hand-written `Context.Service` port is free in any
 * other file (`.port.ts`, a memory twin), and refused in a file with one of those endings. (`.tsx`, `.mts` or `.cts`
 * the same, and each refusal keeps the file's own.)
 *
 * In a `domain` or `contract` workspace two endings are reserved (a `Domain.Command` takes `.command.ts`; a payload
 * left in `contract` becomes `.payload.ts`): a file ending `.command.ts` declares a `Domain.Command`, and
 * one ending `.external.ts` a `Domain.ExternalSystem`. In a `contract` workspace those two endings hold their block and
 * nothing else of what this law reads, ports and `RpcMiddleware.Service`s included, but that a contract's
 * `.command.ts` holds its command's events and rejections beside it, as a model's does (a contract cannot import its
 * model, so a command left there keeps what it
 * records and refuses with). Outside those two endings a contract declares no block of the library, and any other
 * moves to the domain package beside it; its ports and `RpcMiddleware.Service`s, which are not the library's, are free
 * there, so a contract keeps its ports.
 *
 * Each refusal names the file, the block by its own name and what to write: the ending the file should have, when its
 * blocks are of one kind, none of them the kind its ending names, and it holds no other code; or else the file the
 * block moves to, beside it or in the domain package. An event or a rejection is sent to its command's file when the
 * file holds one command, a lone rejection of a model to its own `.rejection.ts`, and a relation to the package's
 * `.model.ts` when exactly one file declares a model; otherwise the refusal names the kinds of file it may go to. Only
 * the reserved and the eleven endings must hold their block: a `.model.ts`, `.aggregate.ts`, `.decision.ts`,
 * `.rejection.ts` or `.context.ts` that declares none of its own is not refused for that, and is left to review.
 *
 * Every ending and layer comes from the registry of kinds (`Kinds.schema.ts`). In a
 * workspace whose `beep.layer` is `contract`, `domain`, `host` or `web`, each file under `src` but those under
 * `internal/` has an ending that names a kind its layer holds: a file with no ending, an ending that is no kind, one
 * that says what another kind says (`.store.ts`, a port's) and a kind of another layer are each refused. A host's and
 * a web's files are asked their ending and their imports only.
 *
 * Every other package has a layer too (`layerOf`): the kernel, a driver, the
 * client, the review kit, the infrastructure, the ontology, a tool, an app, a library. Its files are asked their
 * ending alone. A library's file with no ending is named for its module and is held, and one vendored from
 * beep-effect is not asked. The registry names no file by its path, so every file outside `internal/` is asked.
 *
 * In a UI package (`internal/uiPackages.ts`: a slice's web package, the client, the review kit, the kit and the form
 * package, and an app's `src/web/` alone) `internal/` is no exemption, and `src/internal/` holds `identity.ts` and
 * nothing else: every other file under an `internal/`
 * folder there, a nested one and a nested `identity.ts` included, is refused once and told to move to its module's
 * folder with the ending of its kind. A domain, a contract, a host, the kernel, a driver, a tool, the infrastructure,
 * the ontology and a modeling library keep the exemption, and so do an app's `src/server`, `src/api` and `src/build`.
 *
 * `ledgers/block-files.json`, one part a package (`internal/ledger.ts`), names the files that break the law today,
 * each with how many of the law's lines name it; the number only falls, held against the files there are and against
 * main. Every line that names a file counts toward that file's number, whatever rule said it, so a rule added later
 * adds to the same number; a file the parser could not read is never listed, and a folder's line (`foldered`) names
 * no file the law reads, so neither is held by the ledger. The law hands the ledger its rules (`blockFilesRules`) and
 * how many lines each says of each file now (`placesIn`: rule `state`'s lines, and every other line as rule
 * `internal`'s), so while the ledger rises once for `state` it rises by that rule's places alone.
 *
 * A file whose ending is an event's or a command's is read as a namespace named for its stem (explorations/
 * module-taxonomy, decision 2), so three things hold of it: its block's tag is the file's stem, the block is exported
 * as `Event` or `Command`, and in a domain `evolve` or `decide` is exported beside it; and no file of the four layers
 * picks `Event` or `Command` by name out of such a file, a type included; a domain's tests are read for that too, and
 * for `decide` and `evolve` (decision 25f). A domain's or a contract's `.event.ts` holds
 * its event alone. A module's files of a kind that takes a folder (`commands/`, `events/`) sit in that folder whatever
 * their count (decision 25a), with the union that joins them. A domain's or a contract's `.value.ts` and `.id.ts` sit
 * in `values/` by the same rule, each exports the name its file is named for, and an id's file holds one id (decisions
 * 22 and 23c).
 *
 * The blocks are read from each file's syntax tree (`internal/blocksCode.ts`), never from its text, so a comment, a
 * string or a fixture that names one is not taken for it, and a callee is read through what only wraps it
 * (parentheses, `!`, `as`, `satisfies`, an optional chain, a sequence's last expression); a namespace bound by
 * `import Domain = require("@alchemy.run/domain")` is read like `import * as`. Its limits: a maker reached through a
 * name of the file's own (`const V = Domain.View`, `import V = Domain.View`), through a module that re-exports it, or
 * called through `.call(...)` or `.apply(...)` is not seen, and tests (files ending `.test.ts` or `.spec.ts`, `.tsx`,
 * `.mts` or `.cts` the same) and declarations (`.d.ts`, `.d.mts`, `.d.cts`) are not read; a test layer
 * (`*.test-layer.ts`) is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { encodedTestFile } from "./Encoded.check.ts"
import type { Kind } from "./Kinds.schema.ts"
import { Layer, Placement, UiHolds, endingOf, isVendored, kinds, layerOf, layerWords, place } from "./Kinds.schema.ts"
import type { BlockAt } from "./internal/blocksCode.ts"
import { BlockKind, BlocksRead, readBlocks } from "./internal/blocksCode.ts"
import { unreadSentence } from "./internal/budget.ts"
import type { Ledger } from "./internal/ledger.ts"
import { Standing, ledgerAgainst, ledgerShard, readLedger, standingOf, standingWords } from "./internal/ledger.ts"
import type { ModuleImport, NamedPackage } from "./internal/stateFilesCode.ts"
import {
  ModuleRead,
  machineNames,
  missingNames,
  readModuleImports,
  stateFileOf,
  wholeNameOf
} from "./internal/stateFilesCode.ts"
import type { UiExport } from "./internal/uiHoldsCode.ts"
import { OwnForm, isHandedOn, refusedIn, uiExportsIn } from "./internal/uiHoldsCode.ts"
import { isUiFile, uiPackages } from "./internal/uiPackages.ts"

/**
 * The ledger's file, from each package's folder (`internal/ledger.ts`).
 *
 * @category constants
 */
export const blockFilesLedger = ledgerShard("block-files")

/**
 * The rules of the law that its ledger counts, in the order they joined it, handed to the ledger so it says which it
 * was written for (`internal/ledger.ts`, `readsAgainst`): `internal`, a UI package's `internal/` (pull request 404, the
 * ledger's first rule), `state`, a web state file's machine read whole (this file's `machined` and `readWhole`), and
 * `holds`, what each UI file exports against its kind's row (`holdsIn`) and a UI library's file with no ending.
 * A rule that adds lines to the ledger is added here, so the ledger's one rise is seen in this file's diff.
 *
 * @category constants
 */
export const blockFilesRules: A.NonEmptyReadonlyArray<string> = ["internal", "state", "holds"]

/**
 * Every block of a model in the file its ending names, or each file whose ending is wrong
 *
 * **Details**
 *
 * What `laws block-files` finds: every block in the file its ending names, or a refusal and each file to change.
 *
 * @category models
 */
export const BlockFilesFinding = S.TaggedUnion({
  Held: {
    files: S.Int.pipe(S.annotateKey({ description: "How many files were read" })),
    packages: S.Int.pipe(S.annotateKey({ description: "How many packages they are in" })),
    listed: S.Int.pipe(S.annotateKey({ description: "How many of them the ledger lists, each at its number" }))
  },
  Refused: {},
  Misplaced: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line the block is declared on, from 1" })),
    name: S.String.pipe(S.annotateKey({ description: "The block's class or constant" })),
    block: S.String.pipe(S.annotateKey({ description: "What declares it, as written: Domain.Policy, ..." })),
    write: S.String.pipe(S.annotateKey({ description: "What to do: the ending to give the file, or where it moves" }))
  },
  Unfilled: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    ending: S.String.pipe(S.annotateKey({ description: "Its ending, which names a kind of block" })),
    block: S.String.pipe(S.annotateKey({ description: "The block that ending is for" })),
    write: S.String.pipe(S.annotateKey({ description: "What to do: the ending of what the file holds" }))
  },
  Unread: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    why: S.String.pipe(S.annotateKey({ description: "The parser's first complaint" }))
  },
  Unshaped: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line it is written on, from 1" })),
    says: S.String.pipe(S.annotateKey({ description: "What is not as its kind's file is written" })),
    write: S.String.pipe(S.annotateKey({ description: "What to write instead" }))
  },
  Unkind: {
    file: S.String.pipe(S.annotateKey({ description: "The file or folder, from the root" })),
    says: S.String.pipe(S.annotateKey({ description: "What is wrong with its ending" })),
    write: S.String.pipe(S.annotateKey({ description: "What to do: the name to give it, or where it moves" }))
  },
  Unexported: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    name: S.String.pipe(S.annotateKey({ description: "A name its kind's file exports, which it does not" })),
    write: S.String.pipe(S.annotateKey({ description: "What to write" }))
  },
  Unheld: {
    file: S.String.pipe(S.annotateKey({ description: "The UI file, from the root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line the export is declared or written on, from 1" })),
    name: S.String.pipe(S.annotateKey({ description: "The name it is exported under" })),
    is: S.String.pipe(
      S.annotateKey({ description: "What it is, as its syntax tells it: a function, a constant, ..." })
    ),
    holds: S.String.pipe(S.annotateKey({ description: "What a file of its kind holds, as the registry says it" })),
    write: S.String.pipe(S.annotateKey({ description: "Where it goes instead: the file of the kind that holds it" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of lines moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    words: S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
  }
}).pipe(
  $I.annotate("BlockFilesFinding", {
    description: "Every block of a model in the file its ending names, or each file whose ending is wrong"
  })
)

export type BlockFilesFinding = typeof BlockFilesFinding.Type

/** The ledger's standing, named apart from the `Standing` case inside the finding's namespace. */
type LedgerStandingEncoded = Standing.Encoded

export declare namespace BlockFilesFinding {
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<BlockFilesFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `BlockFilesFinding` in its serialized form, with `files`, `packages`, `listed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly files: number
      readonly packages: number
      readonly listed: number
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<BlockFilesFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `BlockFilesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Misplaced"`.
   *
   * @category models
   */
  export type Misplaced = Extract<BlockFilesFinding, { readonly _tag: "Misplaced" }>
  /**
   * The wire representation of the `Misplaced` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Misplaced {
    /**
     * The `Misplaced` case of `BlockFilesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Misplaced"
      readonly file: string
      readonly line: number
      readonly name: string
      readonly block: string
      readonly write: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Unfilled"`.
   *
   * @category models
   */
  export type Unfilled = Extract<BlockFilesFinding, { readonly _tag: "Unfilled" }>
  /**
   * The wire representation of the `Unfilled` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unfilled {
    /**
     * The `Unfilled` case of `BlockFilesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unfilled"
      readonly file: string
      readonly ending: string
      readonly block: string
      readonly write: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<BlockFilesFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `BlockFilesFinding` in its serialized form, with `file`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly file: string
      readonly why: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Unshaped"`.
   *
   * @category models
   */
  export type Unshaped = Extract<BlockFilesFinding, { readonly _tag: "Unshaped" }>
  /**
   * The wire representation of the `Unshaped` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unshaped {
    /**
     * The `Unshaped` case of `BlockFilesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unshaped"
      readonly file: string
      readonly line: number
      readonly says: string
      readonly write: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Unkind"`.
   *
   * @category models
   */
  export type Unkind = Extract<BlockFilesFinding, { readonly _tag: "Unkind" }>
  /**
   * The wire representation of the `Unkind` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unkind {
    /**
     * The `Unkind` case of `BlockFilesFinding` in its serialized form, with `file`, `says`, `write`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unkind"
      readonly file: string
      readonly says: string
      readonly write: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Unexported"`.
   *
   * @category models
   */
  export type Unexported = Extract<BlockFilesFinding, { readonly _tag: "Unexported" }>
  /**
   * The wire representation of the `Unexported` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unexported {
    /**
     * The `Unexported` case of `BlockFilesFinding` in its serialized form, with `file`, `name`, `write`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unexported"
      readonly file: string
      readonly name: string
      readonly write: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Unheld"`.
   *
   * @category models
   */
  export type Unheld = Extract<BlockFilesFinding, { readonly _tag: "Unheld" }>
  /**
   * The wire representation of the `Unheld` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unheld {
    /**
     * The `Unheld` case of `BlockFilesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unheld"
      readonly file: string
      readonly line: number
      readonly name: string
      readonly is: string
      readonly holds: string
      readonly write: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Standing"`.
   *
   * @category models
   */
  export type Standing = Extract<BlockFilesFinding, { readonly _tag: "Standing" }>
  /**
   * The wire representation of the `Standing` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Standing {
    /**
     * The `Standing` case of `BlockFilesFinding` in its serialized form, with `file`, `standing`, `words`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Standing"
      readonly file: string
      readonly standing: LedgerStandingEncoded
      readonly words: string
    }
  }
  /**
   * Narrows `BlockFilesFinding` to records whose `_tag` is `"Ledger"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Ledger = Extract<BlockFilesFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `BlockFilesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `BlockFilesFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
    }
  }
  /**
   * The encoded form accepted by the `BlockFilesFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | Refused.Encoded
    | Misplaced.Encoded
    | Unfilled.Encoded
    | Unread.Encoded
    | Unshaped.Encoded
    | Unkind.Encoded
    | Unexported.Encoded
    | Unheld.Encoded
    | Standing.Encoded
    | Ledger.Encoded
}

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const blockFilesSentence: (finding: BlockFilesFinding) => Line = BlockFilesFinding.match({
  Held: ({ files, packages, listed }) =>
    out(
      `block-files:check OK  ${plural(files, "file", "files")} in ${plural(packages, "package", "packages")}, each ending a kind its layer holds and each block in the file its ending names${listed === 0 ? "" : `, but the ${plural(listed, "file", "files")} ${blockFilesLedger} lists, each at its number`}`
    ),
  Refused: () =>
    err(
      "block-files:check FAIL  a file's ending is not a kind its layer holds, a file of a UI package sits in internal/, a web state file is not one machine read whole, a UI file exports what its kind does not hold, a block of a model is not in the file its ending names, an ending is taken by something else, or the ledger does not hold. Write what each line says:"
    ),
  Misplaced: ({ file, line, name, block, write }) => err(`  ${file}:${line} declares ${name} with ${block}: ${write}`),
  Unfilled: ({ file, ending, block, write }) =>
    err(`  ${file} ends ${ending}, which is kept for ${block}, and declares none: ${write}`),
  Unread: ({ file, why }) => err(`  ${file} could not be read, so its blocks were not checked: ${why}`),
  Unshaped: ({ file, line, says, write }) => err(`  ${file}:${line} ${says}: ${write}`),
  Unkind: ({ file, says, write }) => err(`  ${file} ${says}: ${write}`),
  Unexported: ({ file, name, write }) => err(`  ${file} exports no ${name}: ${write}`),
  Unheld: ({ file, line, name, is, holds, write }) =>
    err(`  ${file}:${line} exports ${name}, ${is}, which its kind's file does not hold (it holds ${holds}): ${write}`),
  Standing: ({ file, words }) => err(`  ${file}  ${words}`),
  Ledger: ({ said }) => err(`  ${said}`)
})

/** A count and its noun, one or many. */
const plural: {
  (one: string, many: string): (count: number) => string
  (count: number, one: string, many: string): string
} = dual(3, (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`)

/** The registry's kinds that name a block of a model, each with what declares it as a reader writes it. */
const blocks: Readonly<Record<string, string>> = R.filterMap(
  kinds,
  Filter.fromPredicateOption((kind) => kind.block)
)

/** The endings a file must declare the block of: a view's, a policy's, a command's. */
const alone: Readonly<Record<string, string>> = R.filter(blocks, (_declarer, ending) =>
  O.exists(R.get(kinds, ending), (kind) => kind.alone)
)

/**
 * The endings a domain or a contract keeps for one block each (decision 32): the ones a file must declare the block
 * of and a contract holds, a command's and an external system's.
 */
const reserved: Readonly<Record<string, string>> = R.filter(alone, (_declarer, ending) =>
  O.exists(R.get(kinds, ending), (kind) => A.contains(kind.heldBy, "contract"))
)

/** What declares a block that no ending names, as a reader writes it. */
const unplaced: Readonly<Record<string, string>> = {
  relation: "Domain.Relation"
}

/**
 * The two kinds whose file is read as a namespace named for its stem (decision 2), each with the name its block is
 * exported under and what a model's file of it exports beside the block.
 */
const roles: Readonly<Record<string, { readonly block: string; readonly beside: string }>> = {
  event: { block: "Event", beside: "evolve" },
  command: { block: "Command", beside: "decide" }
}

/** The kinds that take a folder, each with the folder's name. */
const folders: Readonly<Record<string, string>> = R.filterMap(
  kinds,
  Filter.fromPredicateOption((kind) => kind.folder)
)

/**
 * The endings of a model's block files, each with the kinds a file with it may hold whatever else it declares. A kind
 * that is not under an ending, nor kept beside its block (`besideItsOwn`), is refused there, and a port, which no
 * ending keeps, is refused under every one of them.
 */
const holds: Readonly<Record<string, ReadonlyArray<string>>> = R.filter(
  R.map(kinds, (kind) => kind.holds),
  A.isReadonlyArrayNonEmpty
)

/**
 * The kinds an ending keeps only in a file that declares the block the ending names: a model's relations, a
 * decider's rejections, and the second kinds the library's templates write beside a view, a
 * stream and a saga.
 */
const besideItsOwn: Readonly<Record<string, ReadonlyArray<string>>> = R.filter(
  R.map(kinds, (kind) => kind.beside),
  A.isReadonlyArrayNonEmpty
)

/** What a contract may declare outside its two endings: a port and a middleware, which the library does not make. */
const notTheLibrarys = R.keys(R.filter(blocks, (declarer) => !Str.startsWith("Domain.")(declarer)))

/** What a contract's `.command.ts` holds beside its command, as a model's does. */
const BesideItsCommand = BlockKind.pick(["event", "rejection"])
const isBesideItsCommand = S.is(BesideItsCommand)

/**
 * A file of a package's code: TypeScript under `src` (`.ts`, `.tsx`, `.mts`, `.cts`), not a test (`*.test.ts`,
 * `*.spec.ts`) and not a declaration (`*.d.ts`, `*.d.mts`, `*.d.cts`).
 */
const BlockCode = S.String.check(
  S.isPattern(/\.(m|c)?tsx?$/, { expected: "a TypeScript file" }),
  S.makeFilter((file: string) => !/\.d\.(m|c)?ts$/.test(file) && !/\.(test|spec)\.(m|c)?tsx?$/.test(file), {
    expected: "neither a declaration nor a test"
  })
).pipe($I.annotate("BlockCode", { description: "A file of a package's code, as the block-files law reads it" }))

const isCode = (file: string): boolean => S.is(BlockCode)(file)

/** A file under a domain's `test`: any TypeScript there but a declaration, its support files included. */
const BlockTest = S.String.check(
  S.isPattern(/\.(m|c)?tsx?$/, { expected: "a TypeScript file" }),
  S.makeFilter((file: string) => !/\.d\.(m|c)?ts$/.test(file), { expected: "not a declaration" })
).pipe($I.annotate("BlockTest", { description: "A file under a domain's test, as the block-files law reads it" }))

const isTest = (file: string): boolean => S.is(BlockTest)(file)

/** The file's name, its folder left out. */
const baseOf = (file: string): string => A.lastNonEmpty(Str.split("/")(file))

/** The file's name before its first dot: `Thing` of `Thing.view.ts`. */
const stemOf = (file: string): string => A.headNonEmpty(Str.split(".")(baseOf(file)))

/** The file's extension, `ts`, `tsx`, `mts` or `cts`, kept when the law names another file for it. */
const extensionOf = (file: string): string =>
  Str.match(/\.((m|c)?tsx?)$/)(file).pipe(
    O.flatMap((found) => A.get(found, 1)),
    O.match({ onNone: () => "ts", onSome: identity })
  )

const has: {
  (kind: string): (blocks: ReadonlyArray<BlockAt>) => boolean
  (blocks: ReadonlyArray<BlockAt>, kind: string): boolean
} = dual(2, (blocks: ReadonlyArray<BlockAt>, kind: string): boolean => A.some(blocks, (block) => block.kind === kind))

/** What declares a kind, as a reader writes it. */
const declarerOf = (kind: string): string =>
  R.get(blocks, kind).pipe(
    O.orElse(() => R.get(unplaced, kind)),
    O.match({ onNone: () => kind, onSome: identity })
  )

/** The ending a kind's file takes: its own, when the registry has one for it, or none (an event, a relation). */
const homeOf = (kind: string): O.Option<string> => (R.has(blocks, kind) ? O.some(kind) : O.none())

/**
 * Whether a model's block may sit in a file with this ending: under an ending that keeps it, beside the block the
 * ending names when the file declares it, or a port under none.
 */
const keptBy: {
  (ending: O.Option<string>, kind: BlockKind): (blocks: ReadonlyArray<BlockAt>) => boolean
  (blocks: ReadonlyArray<BlockAt>, ending: O.Option<string>, kind: BlockKind): boolean
} = dual(3, (blocks: ReadonlyArray<BlockAt>, ending: O.Option<string>, kind: BlockKind): boolean => {
  const kinds = O.flatMap(ending, (word) => R.get(holds, word))
  const besideOwn = O.exists(
    ending,
    (word) => has(blocks, word) && O.exists(R.get(besideItsOwn, word), (beside) => A.contains(beside, kind))
  )
  return BlockKind.is.port(kind) ? O.isNone(kinds) : besideOwn || O.exists(kinds, (held) => A.contains(held, kind))
})

/** The block's own name, or the file's when it gave none. */
const nameOf: {
  (block: BlockAt): (file: string) => string
  (file: string, block: BlockAt): string
} = dual(2, (file: string, block: BlockAt): string =>
  O.match(block.name, { onNone: () => stemOf(file), onSome: identity })
)

/**
 * The stem of the file a block moves to: its tag when its kind's file is named for one (an event's, a command's), and
 * its own name otherwise.
 */
const stemFor: {
  (block: BlockAt): (file: string) => string
  (file: string, block: BlockAt): string
} = dual(2, (file: string, block: BlockAt): string =>
  R.has(roles, block.kind) ? O.getOrElse(block.tag, () => nameOf(file, block)) : nameOf(file, block)
)

/**
 * Where a block's own file goes from the file that holds it now, as a refusal says it: beside it, or in the folder its
 * kind takes (decision 25a), reached from a file that sits in another kind's folder by `../`.
 */
const placeFor: {
  (stem: string, word: string, extension: string): (file: string) => string
  (file: string, stem: string, word: string, extension: string): string
} = dual(4, (file: string, stem: string, word: string, extension: string): string => {
  const name = `${stem}.${word}.${extension}`
  const here = pipe(
    Str.split("/")(file),
    A.dropRight(1),
    A.last,
    O.getOrElse(() => "")
  )
  const inAKindsFolder = A.contains(R.values(folders), here)
  return O.match(R.get(folders, word), {
    onNone: () => (inAKindsFolder ? `../${name}` : `${name}, beside this file`),
    onSome: (folder) =>
      here === folder ? `${name}, beside this file` : inAKindsFolder ? `../${folder}/${name}` : `${folder}/${name}`
  })
})

/** What a file whose reserved ending is taken by something else is renamed to: a port's ending, or a payload's. */
const freed: {
  (blocks: ReadonlyArray<BlockAt>): (file: string) => string
  (file: string, blocks: ReadonlyArray<BlockAt>): string
} = dual(2, (file: string, blocks: ReadonlyArray<BlockAt>): string => {
  const extension = extensionOf(file)
  return has(blocks, "port")
    ? `rename it to ${stemOf(file)}.port.${extension} (a hand-written Context.Service port)`
    : `rename it to ${stemOf(file)}.payload.${extension} (a payload schema), or ${stemOf(file)}.port.${extension} if it is a hand-written Context.Service port`
})

/**
 * The ending a file is renamed to: when every block it holds is of one kind, all of them out of place, none of them
 * the kind its own ending names, and it holds no other code. Otherwise each block moves to a file beside it.
 */
const renameTo: {
  (
    ending: O.Option<string>,
    blocks: ReadonlyArray<BlockAt>,
    alone: boolean
  ): (misplaced: ReadonlyArray<BlockAt>) => O.Option<string>
  (
    misplaced: ReadonlyArray<BlockAt>,
    ending: O.Option<string>,
    blocks: ReadonlyArray<BlockAt>,
    alone: boolean
  ): O.Option<string>
} = dual(
  4,
  (
    misplaced: ReadonlyArray<BlockAt>,
    ending: O.Option<string>,
    blocks: ReadonlyArray<BlockAt>,
    alone: boolean
  ): O.Option<string> =>
    A.head(misplaced).pipe(
      O.flatMap((block) => homeOf(block.kind)),
      O.filter(
        () =>
          alone &&
          misplaced.length === blocks.length &&
          A.dedupe(A.map(blocks, (block) => block.kind)).length === 1 &&
          !O.exists(ending, (word) => has(blocks, word))
      )
    )
)

/** The package of a context that holds a kind, as a refusal names it: "the domain", "the contract, the domain or the web". */
const holders = (heldBy: ReadonlyArray<Layer>): string =>
  A.matchRight(heldBy, {
    onEmpty: () => "",
    onNonEmpty: (init, last) =>
      A.isReadonlyArrayEmpty(init) ? `the ${last}` : `the ${A.join(init, ", the ")} or the ${last}`
  })

/** The four layers of a context, whose refusal names the package of the context a file moves to. */
const inContext: ReadonlyArray<Layer> = ["contract", "domain", "host", "web"]

/**
 * What the registry refuses of a file's ending in its layer, when it refuses anything; `ui` says the file is UI
 * (`isUiFile`), where `internal/` holds `identity.ts` and nothing else.
 */
const unkind: {
  (file: string): (at: { readonly layer: Layer; readonly ui: boolean }) => O.Option<BlockFilesFinding>
  (at: { readonly layer: Layer; readonly ui: boolean }, file: string): O.Option<BlockFilesFinding>
} = dual(
  2,
  ({ layer, ui }: { readonly layer: Layer; readonly ui: boolean }, file: string): O.Option<BlockFilesFinding> => {
    const extension = extensionOf(file)
    const refused: {
      (write: string): (says: string) => O.Option<BlockFilesFinding>
      (says: string, write: string): O.Option<BlockFilesFinding>
    } = dual(2, (says: string, write: string): O.Option<BlockFilesFinding> =>
      O.some(BlockFilesFinding.cases.Unkind.make({ file, says, write }))
    )
    return Placement.match(place({ file, layer, ui }), {
      Held: () => O.none(),
      // A file whose name already holds at the path it moves to (its internal/ folders taken out) keeps its name.
      Internal: () =>
        refused(
          "sits in an internal/ folder, and in a UI package internal/ holds identity.ts and nothing else",
          Placement.guards.Held(place({ file: Str.replaceAll("/internal/", "/")(file), layer, ui }))
            ? `move it to the folder of its module, keeping its name ${baseOf(file)}; private means left out of the package's exports`
            : `move it to the folder of its module and give it the ending of its kind, ${stemOf(file)}.<kind>.${extension} with a kind the registry holds for ${layerWords(layer)} (Kinds.schema.ts); private means left out of the package's exports`
        ),
      NoEnding: () =>
        refused(
          "has no ending, so nothing says what kind of file it is",
          `name it ${stemOf(file)}.<kind>.${extension}, with a kind the registry holds for ${layerWords(layer)} (Kinds.schema.ts)`
        ),
      Unknown: ({ ending }) =>
        refused(
          `ends .${ending}.${extension}, which is no kind in the registry`,
          `give it the ending of a kind ${layerWords(layer)} holds, or add the kind to the registry (Kinds.schema.ts)`
        ),
      Renamed: ({ ending, to }) =>
        refused(
          `ends .${ending}.${extension}, which says what .${to}.${extension} says`,
          `rename it to ${stemOf(file)}.${to}.${extension}`
        ),
      WrongLayer: ({ ending, heldBy }) => {
        if (layer === "host" && ending === "main")
          return refused("ends .main.ts outside the host's CLI entry", "keep the process entry at src/bin.main.ts")
        const ofContext = A.filter(heldBy, (holder) => A.contains(inContext, holder))
        return refused(
          `ends .${ending}.${extension}, a kind ${layerWords(layer)} does not hold`,
          A.contains(inContext, layer) && A.isArrayNonEmpty(ofContext)
            ? `move it to ${holders(ofContext)} package of its context, or give it the ending of what it is`
            : `give it the ending of what it is: the registry holds .${ending}.${extension} for ${A.join(A.map(heldBy, layerWords), ", ")} (Kinds.schema.ts)`
        )
      }
    })
  }
)

/**
 * What decision 2 asks of a file whose ending is an event's or a command's and which declares one: the block's tag is
 * the file's stem, the block is exported as `Event` or `Command`, and a model's file exports `evolve` or `decide`
 * beside it. A contract's command has no `decide`: what decides it is in the model.
 */
const shaped: {
  (read: BlocksRead.Read, inModel: boolean): (file: string) => ReadonlyArray<BlockFilesFinding>
  (file: string, read: BlocksRead.Read, inModel: boolean): ReadonlyArray<BlockFilesFinding>
} = dual(3, (file: string, read: BlocksRead.Read, inModel: boolean): ReadonlyArray<BlockFilesFinding> => {
  const stem = stemOf(file)
  const extension = extensionOf(file)
  return endingOf(file).pipe(
    O.flatMap((ending) => O.map(R.get(roles, ending), (role) => ({ ending, role }))),
    O.match({
      onNone: () => A.empty<BlockFilesFinding>(),
      onSome: ({ ending, role }) => {
        const own = A.filter(read.found, (block) => block.kind === ending)
        const refused: {
          (says: string, write: string): (line: number) => BlockFilesFinding
          (line: number, says: string, write: string): BlockFilesFinding
        } = dual(3, (line: number, says: string, write: string): BlockFilesFinding =>
          BlockFilesFinding.cases.Unshaped.make({ file, line, says, write })
        )
        const perBlock = A.flatMap(own, (block) => {
          const tag = O.getOrElse(block.tag, () => "")
          const name = O.getOrElse(block.name, () => "")
          const stemmed =
            O.isSome(block.tag) && tag !== stem
              ? [
                  refused(
                    block.line,
                    `declares the ${ending} "${tag}" in a file named ${stem}`,
                    `a file's stem is its ${ending}'s tag, and it holds one: move it to ${tag}.${ending}.${extension}`
                  )
                ]
              : []
          const called =
            name === role.block
              ? []
              : [
                  refused(
                    block.line,
                    `names its ${ending}'s class ${name}`,
                    `export it as ${role.block}, read as ${stem}.${role.block} through \`import * as ${stem}\``
                  )
                ]
          return A.appendAll(stemmed, called)
        })
        const beside =
          inModel && A.isReadonlyArrayNonEmpty(own) && !A.contains(read.exported, role.beside)
            ? [
                refused(
                  A.headNonEmpty(own).line,
                  `exports no ${role.beside}`,
                  `export \`${role.beside}\` beside ${role.block}, read as ${stem}.${role.beside}`
                )
              ]
            : []
        return A.appendAll(perBlock, beside)
      }
    })
  )
})

/**
 * An import that picks `Event` or `Command` out of an event's or a command's file, which nine files answer to. In a
 * model's test `evolve` and `decide` are refused the same way (decision 25f): `tests` says the file is one.
 */
const pickedByName: {
  (read: BlocksRead.Read, options: { readonly tests?: boolean }): (file: string) => ReadonlyArray<BlockFilesFinding>
  (file: string, read: BlocksRead.Read, options: { readonly tests?: boolean }): ReadonlyArray<BlockFilesFinding>
} = dual(
  3,
  (
    file: string,
    read: BlocksRead.Read,
    { tests = false }: { readonly tests?: boolean }
  ): ReadonlyArray<BlockFilesFinding> =>
    A.flatMap(read.picked, (pick) =>
      endingOf(pick.from).pipe(
        O.filter((ending) =>
          O.exists(
            R.get(roles, ending),
            (role) => role.block === pick.imported || (tests && role.beside === pick.imported)
          )
        ),
        O.match({
          onNone: () => A.empty<BlockFilesFinding>(),
          onSome: () =>
            A.of<BlockFilesFinding>(
              BlockFilesFinding.cases.Unshaped.make({
                file,
                line: pick.line,
                says: `imports ${pick.imported} by name from ${pick.from}`,
                write: `import the file whole, \`import * as ${stemOf(pick.from)} from "${pick.from}"\`, and write ${stemOf(pick.from)}.${pick.imported}`
              })
            )
        })
      )
    )
)

/**
 * What the decision of 2026-11-29 asks of a web `.state.ts` (explorations/module-taxonomy, "a web state file has one
 * shape"): it is one machine, exporting `State`, `Message`, `Intent`, `initial` and `update`, and its own cases and
 * guards beside them, so only a missing name is refused, one line each.
 */
const machined: {
  (exported: ReadonlyArray<string>): (file: string) => ReadonlyArray<BlockFilesFinding>
  (file: string, exported: ReadonlyArray<string>): ReadonlyArray<BlockFilesFinding>
} = dual(2, (file: string, exported: ReadonlyArray<string>): ReadonlyArray<BlockFilesFinding> => {
  if (!O.contains(endingOf(file), "state")) return []
  const whole = wholeNameOf(file)
  return A.map(missingNames(exported), (name) =>
    BlockFilesFinding.cases.Unexported.make({
      file,
      name,
      write: `a web state file is one machine, read whole as ${whole}: export ${A.join(A.initNonEmpty(machineNames), ", ")} and ${A.lastNonEmpty(machineNames)}, so its readers write ${whole}.${name}, with the state's own cases beside them`
    })
  )
})

/**
 * What the same decision asks of every file of a web package, its tests included, that reads a web state file
 * (`stateOf` says which one a specifier opens): it is read whole, under `<Stem>State`, never by its names, nor handed
 * on by them or flat (`export * from`), each hand-on counting as a named pick (Benjamin, 2026-11-30:
 * explorations/module-taxonomy, "a hand-on of a web state file counts as a named pick"). One line a statement.
 *
 * @category getters
 */
export const readWhole: {
  /**
   * Data-last. Accepting the state namespace under its module name.
   *
   * **Example** (Accepting the state namespace under its module name)
   *
   * ```ts
   * import { readWhole } from "./BlockFiles.check.ts"
   * import * as O from "effect/Option"
   * import { readModuleImports } from "./internal/stateFilesCode.ts"
   *
   * const file = "View.ts"
   * const stateOf = (specifier: string) => specifier === "./Draft.state.ts" ? O.some("Draft.state.ts") : O.none()
   *
   * const source = "import * as DraftState from \"./Draft.state.ts\""
   * const imports = O.getOrThrow(readModuleImports({ file, source }))
   * readWhole(imports, stateOf)(file).length // => 0
   * ```
   */
  (
    imports: ReadonlyArray<ModuleImport>,
    stateOf: (specifier: string) => O.Option<string>
  ): (file: string) => ReadonlyArray<BlockFilesFinding>
  /**
   * Data-first. Reporting a named pick from a state module.
   *
   * **Example** (Reporting a named pick from a state module)
   *
   * ```ts
   * import { readWhole } from "./BlockFiles.check.ts"
   * import * as O from "effect/Option"
   * import { readModuleImports } from "./internal/stateFilesCode.ts"
   *
   * const file = "View.ts"
   * const stateOf = (specifier: string) => specifier === "./Draft.state.ts" ? O.some("Draft.state.ts") : O.none()
   *
   * const source = "import { initial } from \"./Draft.state.ts\""
   * const imports = O.getOrThrow(readModuleImports({ file, source }))
   * readWhole(file, imports, stateOf)[0]?._tag // => "Unshaped"
   * ```
   */
  (
    file: string,
    imports: ReadonlyArray<ModuleImport>,
    stateOf: (specifier: string) => O.Option<string>
  ): ReadonlyArray<BlockFilesFinding>
} = dual(
  3,
  (
    file: string,
    imports: ReadonlyArray<ModuleImport>,
    stateOf: (specifier: string) => O.Option<string>
  ): ReadonlyArray<BlockFilesFinding> =>
    A.flatMap(imports, (one) =>
      O.match(stateOf(one.from), {
        onNone: () => A.empty<BlockFilesFinding>(),
        onSome: (state) => {
          const whole = wholeNameOf(state)
          const importing = one.typeOnly ? "import type" : "import"
          const refused: {
            (write: string): (says: string) => ReadonlyArray<BlockFilesFinding>
            (says: string, write: string): ReadonlyArray<BlockFilesFinding>
          } = dual(2, (says: string, write: string): ReadonlyArray<BlockFilesFinding> => [
            BlockFilesFinding.cases.Unshaped.make({ file, line: one.line, says, write })
          ])
          return ModuleRead.match(one.read, {
            Whole: ({ name }) =>
              name === whole
                ? []
                : refused(
                    `reads ${one.from} whole as ${name}`,
                    `a web state file is read under its stem and State: \`${importing} * as ${whole} from "${one.from}"\`, and write ${whole}.State`
                  ),
            Picked: ({ names }) =>
              refused(
                `imports ${A.join(names, ", ")} by name from ${one.from}`,
                `a web state file is read whole: \`${importing} * as ${whole} from "${one.from}"\`, and write ${whole}.${A.headNonEmpty(names)}`
              ),
            HandedOn: ({ names }) =>
              refused(
                `hands ${A.join(names, ", ")} on by name from ${one.from}`,
                `a web state file is read whole: hand it on whole, \`${one.typeOnly ? "export type" : "export"} * as ${whole} from "${one.from}"\`, or let its readers import it whole`
              ),
            Spread: () =>
              refused(
                `hands every name of ${one.from} on flat`,
                `a web state file is read whole: hand it on whole, \`${one.typeOnly ? "export type" : "export"} * as ${whole} from "${one.from}"\`, or let its readers import it whole`
              )
          })
        }
      })
    )
)

/** What a kind's file holds in a layer, as the registry says it: its sentence for that layer, or its own. */
const declaresIn: {
  (layer: Layer): (kind: Kind) => string
  (kind: Kind, layer: Layer): string
} = dual(2, (kind: Kind, layer: Layer): string => O.getOrElse(R.get(kind.elsewhere, layer), () => kind.declares))

/** What an export is, as a refusal names it, in a file whose row says `holds`. */
const isWords: {
  (holds: UiHolds): (exported: UiExport) => string
  (exported: UiExport, holds: UiHolds): string
} = dual(2, (exported: UiExport, holds: UiHolds): string =>
  isHandedOn(exported)
    ? `handed on from ${exported.from}`
    : OwnForm.match(exported.form, {
        Function: () => "a function",
        Constant: () => "a literal constant",
        Schema: () => "a schema",
        Hook: () => "a hook",
        Context: () => "a React context",
        Jsx: () => "a value that draws JSX",
        Component: () => "a component",
        Error: () => "a tagged error",
        Value: () =>
          UiHolds.matchOrElse(
            holds,
            { Hooks: () => "no use<X> function", Components: () => "no component" },
            () => "a value"
          )
      })
)

/**
 * The kinds an export of each form goes to, the first one the file's layer holds: a function to a rules file, a
 * constant to a data file, a schema to its own value file (or, in a layer that holds no value, a schema file), a hook and
 * a React context beside one to a hook file, JSX and a component to a component file.
 */
const homesOf: (form: OwnForm) => ReadonlyArray<string> = OwnForm.match({
  Function: () => ["rules"],
  Constant: () => ["data"],
  Schema: () => ["value", "schema"],
  Hook: () => ["hook"],
  Context: () => ["hook"],
  Jsx: () => ["component"],
  Component: () => ["component"],
  Error: () => [],
  Value: () => []
})

/** Whether a layer holds a kind, by the registry. */
const isHeldBy: {
  (layer: Layer): (kind: string) => boolean
  (kind: string, layer: Layer): boolean
} = dual(2, (kind: string, layer: Layer): boolean =>
  O.exists(R.get(kinds, kind), (known) => A.contains(known.heldBy, layer))
)

/** The kinds a value the syntax cannot tell may be, each as a refusal names what goes there. */
const maybes: ReadonlyArray<readonly [kind: string, what: string]> = [
  ["atoms", "an atom"],
  ["rules", "a function"],
  ["data", "a constant"]
]

/**
 * Where a refused export goes, as its refusal says it: the file of the first kind its layer holds that holds it, beside
 * this one (a shape in its own `values/<Name>.value.ts` of the same module); a hand-on is read where it is declared. None
 * when no kind the layer holds takes it: the refusal then says the layer holds no kind for it, and that it moves to
 * the package that uses it (Benjamin, 2026-11-30, "an export its layer holds no kind for is refused").
 */
const goesTo: {
  (at: {
    readonly file: string
    readonly layer: Layer
    readonly ending: string
  }): (exported: UiExport) => O.Option<string>
  (exported: UiExport, at: { readonly file: string; readonly layer: Layer; readonly ending: string }): O.Option<string>
} = dual(
  2,
  (
    exported: UiExport,
    { file, layer, ending }: { readonly file: string; readonly layer: Layer; readonly ending: string }
  ): O.Option<string> => {
    const stem = stemOf(file)
    const named = exported.name === "default" || exported.name === "*" ? stem : exported.name
    const fileOf = (kind: string): string =>
      kind === "value"
        ? `values/${named}.value.ts, a file of its own in the same module`
        : `${stem}.${kind}.${O.match(R.get(kinds, kind), { onNone: () => "ts", onSome: (known) => known.extension })}, beside this file`
    const to = (kind: string): string =>
      `move it to ${fileOf(kind)}, which holds ${O.match(R.get(kinds, kind), { onNone: () => kind, onSome: declaresIn(layer) })}`
    if (isHandedOn(exported))
      return O.some(
        `a .${ending} file hands on only what its own kind holds: let its readers import it from ${exported.from}`
      )
    if (OwnForm.is.Value(exported.form)) {
      const held = A.filter(maybes, ([kind]) => isHeldBy(kind, layer))
      return O.some(
        `move it to the file of the kind it is, beside this file: ${A.join(
          A.map(held, ([kind, what]) => `${what} to ${stem}.${kind}.ts`),
          ", "
        )}`
      )
    }
    const form = exported.form
    const home = A.findFirst(homesOf(form), isHeldBy(layer))
    return O.map(home, (kind) =>
      OwnForm.is.Function(form) && isHeldBy("browser", layer) && isHeldBy("runtime", layer)
        ? `${to(kind)}, or to the .browser.ts or .runtime.ts beside it when it reaches the browser or works through the registry`
        : OwnForm.is.Jsx(form) && isHeldBy("data", layer)
          ? `draw its JSX in named components of ${fileOf(kind)}, and let ${stem}.data.ts name them (a table's cells are named components a data file names)`
          : to(kind)
    )
  }
)

/** A slice's root runtime file: `src/<Context>.runtime.ts` of a web package, with its context's name. */
interface RootRuntime {
  readonly file: string
  readonly context: string
}

/**
 * What rule `holds` says of one UI file (`uiHoldsCode.ts`): each export its kind's row (`Kind.uiHolds`) does not hold,
 * one line each, also where no kind its layer holds would take it; a UI value file that exports no value named for its
 * stem; and a slice's root runtime file that exports no `<Context>Client` or no `<context>Api`. A file whose kind
 * has no row, or whose layer does not hold its kind (refused for its ending already), is not read; one the parser
 * could not read is said so.
 *
 * **Example** (Finding a constant held in a rules file)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { holdsIn } from "./BlockFiles.check.ts"
 *
 * const file = "packages/x/web/src/Items.rules.ts"
 * const hits = holdsIn({ file, source: "export const limit = 3", layer: "web", root: O.none() })
 * A.map(hits, (hit) => hit._tag === "Unheld" ? hit.name : "") // => ["limit"]
 * ```
 *
 * @category getters
 */
export const holdsIn = ({
  file,
  source,
  layer,
  root
}: {
  readonly file: string
  readonly source: string
  readonly layer: Layer
  readonly root: O.Option<RootRuntime>
}): ReadonlyArray<BlockFilesFinding> =>
  endingOf(file).pipe(
    O.filter(isHeldBy(layer)),
    O.flatMap((ending) =>
      O.flatMap(R.get(kinds, ending), (kind) =>
        kind.uiHolds.pipe(
          O.filter((holds) => !UiHolds.is.Machine(holds)),
          O.map((holds) => ({ ending, kind, holds }))
        )
      )
    ),
    O.match({
      onNone: () => [],
      onSome: ({ ending, kind, holds }) =>
        Result.match(uiExportsIn({ file, source }), {
          onFailure: (stopped) => [BlockFilesFinding.cases.Unread.make({ file, why: unreadSentence(stopped.unread) })],
          onSuccess: (exported) => {
            const unheld = A.map(A.filter(exported, refusedIn({ holds, ending })), (one) =>
              BlockFilesFinding.cases.Unheld.make({
                file,
                line: one.line,
                name: one.name,
                is: isWords(one, holds),
                holds: declaresIn(kind, layer),
                write: O.getOrElse(
                  goesTo(one, { file, layer, ending }),
                  () => `${layerWords(layer)} holds no kind for it: move it to the package that uses it`
                )
              })
            )
            const names = A.map(exported, (one) => one.name)
            const stem = stemOf(file)
            const shape =
              UiHolds.is.Shape(holds) && !A.contains(names, stem)
                ? [
                    BlockFilesFinding.cases.Unexported.make({
                      file,
                      name: stem,
                      write: `a UI value file is named for the one shape it exports: export ${stem} here, or name the file for the shape it holds`
                    })
                  ]
                : []
            const rooted = root.pipe(
              O.filter((one) => one.file === file),
              O.match({
                onNone: () => [],
                onSome: ({ context }) => {
                  const named = `${Str.capitalize(context)}Client`
                  const api = `${Str.uncapitalize(context)}Api`
                  return A.map(
                    A.filter([named, api], (name) => !A.contains(names, name)),
                    (name) =>
                      BlockFilesFinding.cases.Unexported.make({
                        file,
                        name,
                        write: `a slice's root runtime file exports ${named}, the service its Api is called through, and ${api}, its atoms of the Api: export ${name} here`
                      })
                  )
                }
              })
            )
            return A.flatten([unheld, shape, rooted])
          }
        })
    })
  )

/** The endings whose file is named for the one thing it declares: a value and an id (decisions 22 and 23c). */
const namedForIt: ReadonlyArray<string> = ["value", "id"]

/**
 * What decision 25a asks of a package's folders: a module's files of a kind that takes a folder sit in a folder named
 * for the kind, whatever their count, with the union that joins them.
 */
const foldered: {
  (folderOf: (file: string) => string): (files: ReadonlyArray<string>) => ReadonlyArray<BlockFilesFinding>
  (files: ReadonlyArray<string>, folderOf: (file: string) => string): ReadonlyArray<BlockFilesFinding>
} = dual(2, (files: ReadonlyArray<string>, folderOf: (file: string) => string): ReadonlyArray<BlockFilesFinding> =>
  A.flatMap(R.toEntries(folders), ([ending, folder]) => {
    const ofKind = A.filter(files, (file) => O.contains(endingOf(file), ending))
    const dirs = A.sort(A.dedupe(A.map(ofKind, folderOf)), Order.String)
    return A.flatMap(dirs, (dir) => {
      const count = A.filter(ofKind, (file) => folderOf(file) === dir).length
      return baseOf(dir) === folder
        ? []
        : [
            BlockFilesFinding.cases.Unkind.make({
              file: dir,
              says: `holds ${plural(count, `${ending} file`, `${ending} files`)} outside ${folder}/`,
              write: `move them into ${dir}/${folder}/${A.contains(namedForIt, ending) ? "" : ", with the union that joins them"}`
            })
          ]
    })
  })
)

/**
 * What decisions 22 and 23c ask of a domain's or a contract's `.value.ts` and `.id.ts`: the file exports the name it
 * is named for, and an id's file exports no second name written as a schema's is, with a capital.
 */
const named: {
  (exported: ReadonlyArray<string>): (file: string) => ReadonlyArray<BlockFilesFinding>
  (file: string, exported: ReadonlyArray<string>): ReadonlyArray<BlockFilesFinding>
} = dual(2, (file: string, exported: ReadonlyArray<string>): ReadonlyArray<BlockFilesFinding> =>
  endingOf(file).pipe(
    O.filter((ending) => A.contains(namedForIt, ending)),
    O.match({
      onNone: () => [],
      onSome: (ending) => {
        const stem = stemOf(file)
        const extension = extensionOf(file)
        const others = A.filter(exported, (name) => name !== stem && /^[A-Z]/.test(name))
        return A.appendAll(
          A.contains(exported, stem)
            ? []
            : [
                BlockFilesFinding.cases.Unkind.make({
                  file,
                  says: `ends .${ending}.${extension} and exports no ${stem}`,
                  write: `name the file for the ${ending} it declares, one to a file`
                })
              ],
          ending === "id"
            ? A.map(others, (name) =>
                BlockFilesFinding.cases.Unkind.make({
                  file,
                  says: `exports ${name} beside its id`,
                  write: `one id to a file: move it to ${name}.id.${extension}, beside this file`
                })
              )
            : []
        )
      }
    })
  )
)

/** What one package's files show the law, read once: the package's one file that declares a model, when it has one. */
interface Package {
  readonly model: O.Option<string>
}

/** Where a block with no file of its own (an event, a relation) or one of its kind (a rejection) goes in a model. */
const besideInModel: {
  (block: BlockAt, blocks: ReadonlyArray<BlockAt>, pkg: Package): (file: string) => O.Option<string>
  (file: string, block: BlockAt, blocks: ReadonlyArray<BlockAt>, pkg: Package): O.Option<string>
} = dual(4, (file: string, block: BlockAt, blocks: ReadonlyArray<BlockAt>, pkg: Package): O.Option<string> => {
  const extension = extensionOf(file)
  const commands = A.filter(blocks, (other) => BlockKind.is.command(other.kind))
  const withItsCommand = O.map(
    commands.length === 1 ? A.head(commands) : O.none(),
    (command) =>
      `move it to ${placeFor(file, stemFor(file, command), "command", extension)}, with the command that records it`
  )
  return BlockKind.matchOrElse(
    block.kind,
    {
      event: () => O.none<string>(),
      rejection: () => withItsCommand,
      relation: () =>
        pkg.model.pipe(
          O.match({
            onNone: () => "move it into the relations of the package's .model.ts",
            onSome: (model) => `move it into the relations of the model in ${model}`
          }),
          O.some
        )
    },
    () => O.none<string>()
  )
})

/** The findings of one model file. */
const inModel: {
  (
    read: { readonly found: ReadonlyArray<BlockAt>; readonly alone: boolean },
    pkg: Package
  ): (file: string) => ReadonlyArray<BlockFilesFinding>
  (
    file: string,
    read: { readonly found: ReadonlyArray<BlockAt>; readonly alone: boolean },
    pkg: Package
  ): ReadonlyArray<BlockFilesFinding>
} = dual(
  3,
  (
    file: string,
    read: { readonly found: ReadonlyArray<BlockAt>; readonly alone: boolean },
    pkg: Package
  ): ReadonlyArray<BlockFilesFinding> => {
    const blocks = read.found
    const ending = endingOf(file)
    const extension = extensionOf(file)
    const named = O.filter(ending, (word) => R.has(alone, word))
    const own = O.exists(named, (word) => has(blocks, word))
    const misplaced = A.filter(blocks, (block) => !keptBy(blocks, ending, block.kind))
    const renamedTo = renameTo(misplaced, ending, blocks, read.alone)
    const moved = A.map(misplaced, (block) => {
      const name = nameOf(file, block)
      return BlockFilesFinding.cases.Misplaced.make({
        file,
        line: block.line,
        name,
        block: declarerOf(block.kind),
        write: O.match(renamedTo, {
          onSome: (word) =>
            `rename the file to ${R.has(roles, word) ? stemFor(file, block) : stemOf(file)}.${word}.${extension}`,
          onNone: () =>
            O.match(besideInModel(file, block, blocks, pkg), {
              onSome: identity,
              onNone: () =>
                O.match(homeOf(block.kind), {
                  onSome: (word) => `move it to ${placeFor(file, stemFor(file, block), word, extension)}`,
                  onNone: () => "move it out"
                })
            })
        })
      })
    })
    const unfilled = O.match(named, {
      onNone: () => A.empty<BlockFilesFinding>(),
      onSome: (word) =>
        own || O.isSome(renamedTo)
          ? A.empty<BlockFilesFinding>()
          : A.of<BlockFilesFinding>(
              BlockFilesFinding.cases.Unfilled.make({
                file,
                ending: `.${word}.${extension}`,
                block: declarerOf(word),
                write: R.has(reserved, word)
                  ? freed(file, blocks)
                  : `declare its ${declarerOf(word)} here, or give the file the ending of what it holds`
              })
            )
    })
    return A.appendAll(moved, unfilled)
  }
)

/** The kinds a contract keeps in a file of their own ending: its two reserved blocks, its ports and middleware. */
const ofTheContract = A.appendAll(R.keys(reserved), notTheLibrarys)

/**
 * Whether a contract's block may sit in a file with this ending: in `.command.ts` a command with its events and
 * rejections, in `.external.ts` an external system, each alone; under any other ending a port or a middleware.
 */
const keptByContract: {
  (kind: BlockKind): (ending: O.Option<string>) => boolean
  (ending: O.Option<string>, kind: BlockKind): boolean
} = dual(2, (ending: O.Option<string>, kind: BlockKind): boolean =>
  ending.pipe(
    O.filter((word) => R.has(reserved, word)),
    O.match({
      onNone: () => A.contains(notTheLibrarys, kind),
      onSome: (word) => kind === word || (word === "command" && isBesideItsCommand(kind))
    })
  )
)

/**
 * The findings of one contract file. `model` is the folder of the domain package beside the contract that the file's
 * own folder matches (`packages/shop/model/src/Basket` for `packages/shop/contract/src/Basket/Watch.view.ts`), when
 * the context has one.
 */
const inContract: {
  (
    read: { readonly found: ReadonlyArray<BlockAt>; readonly alone: boolean },
    model: O.Option<string>
  ): (file: string) => ReadonlyArray<BlockFilesFinding>
  (
    file: string,
    read: { readonly found: ReadonlyArray<BlockAt>; readonly alone: boolean },
    model: O.Option<string>
  ): ReadonlyArray<BlockFilesFinding>
} = dual(
  3,
  (
    file: string,
    read: { readonly found: ReadonlyArray<BlockAt>; readonly alone: boolean },
    model: O.Option<string>
  ): ReadonlyArray<BlockFilesFinding> => {
    const blocks = read.found
    const ending = endingOf(file)
    const extension = extensionOf(file)
    const misplaced = A.filter(blocks, (block) => !keptByContract(ending, block.kind))
    const renamedTo = O.filter(renameTo(misplaced, ending, blocks, read.alone), (word) =>
      A.contains(ofTheContract, word)
    )
    const commands = A.filter(blocks, (other) => BlockKind.is.command(other.kind))
    const command = commands.length === 1 ? A.head(commands) : O.none()
    const moved = A.map(misplaced, (block) => {
      const name = nameOf(file, block)
      const declarer = declarerOf(block.kind)
      const inTheModel = (place: string): string =>
        O.match(model, {
          onNone: () => `a contract declares no ${declarer}: move it to ${place} in the context's domain package`,
          onSome: (folder) => `a contract declares no ${declarer}: move it to ${folder}/${place}`
        })
      return BlockFilesFinding.cases.Misplaced.make({
        file,
        line: block.line,
        name,
        block: declarer,
        write: A.contains(ofTheContract, block.kind)
          ? O.match(renamedTo, {
              onSome: (word) => `rename the file to ${stemOf(file)}.${word}.${extension}`,
              onNone: () => `move it to ${placeFor(file, stemFor(file, block), block.kind, extension)}`
            })
          : isBesideItsCommand(block.kind)
            ? O.match(command, {
                onSome: (one) =>
                  `move it to ${placeFor(file, stemFor(file, one), "command", extension)}, with the command that records it`,
                onNone: () =>
                  `a contract declares a ${declarer} only beside its command, in .command.${extension}: move it to the file of the command that ${BlockKind.is.event(block.kind) ? "records" : "refuses with"} it`
              })
            : O.match(homeOf(block.kind), {
                onSome: (word) => inTheModel(`${stemFor(file, block)}.${word}.${extension}`),
                onNone: () =>
                  `a contract declares no ${declarer}: move it into the relations of the model's .model.${extension}`
              })
      })
    })
    const unfilled = ending.pipe(
      O.filter((word) => R.has(reserved, word) && !has(blocks, word) && O.isNone(renamedTo)),
      O.match({
        onNone: () => A.empty<BlockFilesFinding>(),
        onSome: (word) =>
          A.of<BlockFilesFinding>(
            BlockFilesFinding.cases.Unfilled.make({
              file,
              ending: `.${word}.${extension}`,
              block: declarerOf(word),
              write: freed(file, blocks)
            })
          )
      })
    )
    return A.appendAll(moved, unfilled)
  }
)

/**
 * The file a finding names, which the ledger holds it under: every line that names a file the law reads, whatever
 * rule said it, so a rule added later adds to the same number. None for a file that could not be read (it is never
 * listed) and for the lines that are no file's.
 */
const counted: (finding: BlockFilesFinding) => O.Option<string> = BlockFilesFinding.match({
  Held: () => O.none(),
  Refused: () => O.none(),
  Misplaced: ({ file }) => O.some(file),
  Unfilled: ({ file }) => O.some(file),
  Unread: () => O.none(),
  Unshaped: ({ file }) => O.some(file),
  Unkind: ({ file }) => O.some(file),
  Unexported: ({ file }) => O.some(file),
  Unheld: ({ file }) => O.some(file),
  Standing: () => O.none(),
  Ledger: () => O.none()
})

/**
 * How many of `findings` name each file, as the ledger counts them (`counted`): the places a rule finds in a file,
 * handed to the ledger so it may rise by a new rule's places alone.
 *
 * **Example** (Counting two findings for one source file)
 *
 * ```ts
 * import { BlockFilesFinding, placesIn } from "./BlockFiles.check.ts"
 *
 * const file = "a.ts"
 * const findings = [
 *   BlockFilesFinding.cases.Unkind.make({ file, says: "unknown ending", write: "pick a kind" }),
 *   BlockFilesFinding.cases.Unshaped.make({ file, line: 1, says: "wrong shape", write: "use the declared form" }),
 *   BlockFilesFinding.cases.Held.make({ files: 1, packages: 1, listed: 0 })
 * ]
 * placesIn(findings) // => { "a.ts": 2 }
 * ```
 *
 * @category getters
 */
export const placesIn = (findings: ReadonlyArray<BlockFilesFinding>): Readonly<Record<string, number>> =>
  A.reduce(findings, R.empty<string, number>(), (places, finding) =>
    O.match(counted(finding), {
      onNone: () => places,
      onSome: (file) => ({ ...places, [file]: O.getOrElse(R.get(places, file), () => 0) + 1 })
    })
  )

/**
 * The findings held to the ledger: a listed file's lines go when its number holds, and a line of its standing takes
 * their place when it moved, beside them when it grew, so the new ones are named. A file the ledger does not list
 * keeps its lines. `read` is the files the law read, so a line for a file it did not read is left to `ledgerAgainst`.
 *
 * @category combinators
 */
export const heldToLedger: {
  /**
   * Data-last. Leaving unread files to the ledger comparison.
   *
   * **Example** (Leaving unread files to the ledger comparison)
   *
   * ```ts
   * import { heldToLedger } from "./BlockFiles.check.ts"
   *
   * heldToLedger({ ledger: { "other.ts": 1 }, read: ["parts.ts"] })([]).length // => 0
   * ```
   */
  (at: {
    readonly ledger: Ledger
    readonly read: ReadonlyArray<string>
  }): (findings: ReadonlyArray<BlockFilesFinding>) => ReadonlyArray<BlockFilesFinding>
  /**
   * Data-first. Identifying an allowance that can be removed.
   *
   * **Example** (Identifying an allowance that can be removed)
   *
   * ```ts
   * import { heldToLedger } from "./BlockFiles.check.ts"
   *
   * const file = "parts.ts"
   * const findings = heldToLedger([], { ledger: { [file]: 1 }, read: [file] })
   * findings[0]?._tag // => "Standing"
   * ```
   */
  (
    findings: ReadonlyArray<BlockFilesFinding>,
    at: { readonly ledger: Ledger; readonly read: ReadonlyArray<string> }
  ): ReadonlyArray<BlockFilesFinding>
} = dual(
  2,
  (
    findings: ReadonlyArray<BlockFilesFinding>,
    { ledger, read }: { readonly ledger: Ledger; readonly read: ReadonlyArray<string> }
  ): ReadonlyArray<BlockFilesFinding> => {
    const linesOf = (file: string) => A.filter(findings, (finding) => O.contains(counted(finding), file))
    const listed = A.sort(
      A.filter(R.keys(ledger), (file) => A.contains(read, file)),
      Order.String
    )
    const standings = A.flatMap(listed, (file) =>
      standingOf(ledger, { file, now: linesOf(file).length }).pipe(
        O.flatMap((standing) => O.map(standingWords(standing, blockFilesLedger), (words) => ({ standing, words }))),
        O.match({
          onNone: () => A.empty<BlockFilesFinding>(),
          onSome: ({ standing, words }) =>
            A.of<BlockFilesFinding>(BlockFilesFinding.cases.Standing.make({ file, words, standing }))
        })
      )
    )
    const grown = A.filterMap(standings, (finding) =>
      BlockFilesFinding.guards.Standing(finding) && Standing.guards.Grew(finding.standing)
        ? Result.succeed(finding.file)
        : Result.failVoid
    )
    const kept = A.filter(findings, (finding) =>
      O.match(counted(finding), {
        onNone: () => true,
        onSome: (file) => !A.contains(listed, file) || A.contains(grown, file)
      })
    )
    return A.appendAll(kept, standings)
  }
)

/**
 * Reads every file of the domain and contract packages and holds each block to its file's ending.
 *
 * @category programs
 */
export const blockFiles = Effect.fn("BlockFiles.blockFiles")(function* (): Effect.fn.Return<
  ReadonlyArray<BlockFilesFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const all = yield* repo.workspaces
  const ui = yield* uiPackages()
  const isUi = isUiFile(ui)
  const layered = A.filterMap(all, (workspace) =>
    O.match(
      layerOf({
        dir: repo.relative(workspace.dir, repo.root),
        family: O.flatMap(workspace.manifest.beep, (block) => block.family),
        layer: O.flatMap(workspace.manifest.beep, (block) => block.layer)
      }),
      {
        onNone: () => Result.failVoid,
        onSome: (layer) =>
          Result.succeed({ dir: workspace.dir, layer, model: Layer.is.domain(layer), manifest: workspace.manifest })
      }
    )
  )
  // The web packages (a slice's), each with its state files and what a specifier may name of it: rule `state`.
  const webs = yield* Effect.forEach(
    A.filter(layered, (workspace) => Layer.is.web(workspace.layer)),
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<
      { readonly named: O.Option<NamedPackage>; readonly states: ReadonlyArray<string> },
      RepoError
    > {
      const dir = repo.relative(workspace.dir, repo.root)
      const files = yield* repo.files(repo.join(workspace.dir, "src"))
      return {
        named: O.map(workspace.manifest.name, (name) => ({ name, dir, exports: { ...workspace.manifest.exports } })),
        states: A.filter(
          A.map(files, (path) => repo.relative(path, repo.root)),
          (file) => isCode(file) && O.contains(endingOf(file), "state")
        )
      }
    }),
    { concurrency: 1 }
  )
  const states = A.flatMap(webs, (one) => one.states)
  const webPackages = A.filterMap(
    webs,
    Filter.fromPredicateOption((one) => one.named)
  )
  const stateOf =
    (importer: string) =>
    (specifier: string): O.Option<string> =>
      stateFileOf({ importer, specifier, packages: webPackages, states })
  // What one file of a web package says of the state files it reads; one the parser could not read is said so.
  const statesRead: {
    (imports: O.Option<ReadonlyArray<ModuleImport>>): (file: string) => ReadonlyArray<BlockFilesFinding>
    (file: string, imports: O.Option<ReadonlyArray<ModuleImport>>): ReadonlyArray<BlockFilesFinding>
  } = dual(2, (file: string, imports: O.Option<ReadonlyArray<ModuleImport>>): ReadonlyArray<BlockFilesFinding> =>
    O.match(imports, {
      onNone: () => [BlockFilesFinding.cases.Unread.make({ file, why: "the parser could not read its imports" })],
      onSome: (found) => readWhole(file, found, stateOf(file))
    })
  )
  const perPackage = yield* Effect.forEach(
    layered,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<
      {
        readonly read: ReadonlyArray<string>
        readonly findings: ReadonlyArray<BlockFilesFinding>
        readonly state: ReadonlyArray<BlockFilesFinding>
        readonly holds: ReadonlyArray<BlockFilesFinding>
      },
      RepoError
    > {
      const src = repo.join(workspace.dir, "src")
      // A slice's root runtime file, `src/<Context>.runtime.ts` of a web package, for rule `holds`.
      const root = workspace.manifest.beep.pipe(
        O.flatMap((block) => block.context),
        O.filter(() => Layer.is.web(workspace.layer)),
        O.map((context): RootRuntime => ({
          file: repo.relative(repo.join(src, `${Str.capitalize(context)}.runtime.ts`), repo.root),
          context
        }))
      )
      // A foundation package of the kind browser (`@beep/browser`): every UI package imports its `.browser.ts` and
      // `.runtime.ts` files, so rule `holds` reads those two kinds of it, though it is a library and no UI package
      // (Benjamin, 2026-11-30, "rule holds reads the browser package's browser and runtime files").
      // Known by its folder, `packages/foundation/browser/<name>/`, as create-package places the kind.
      const isBrowserKindFile = (file: string): boolean =>
        /^packages\/foundation\/browser\/[^/]+\/src\/.*\.(browser|runtime)\.ts$/.test(file)
      // Rule `holds`' lines of one file: what a UI file outside internal/ exports against its kind's row.
      const heldIn: {
        (source: string): (file: string) => ReadonlyArray<BlockFilesFinding>
        (file: string, source: string): ReadonlyArray<BlockFilesFinding>
      } = dual(2, (file: string, source: string): ReadonlyArray<BlockFilesFinding> =>
        (isUi(file) || isBrowserKindFile(file)) && !Str.includes("/internal/")(file) && !isVendored(source)
          ? holdsIn({ file, source, layer: workspace.layer, root })
          : []
      )
      const everything = yield* repo.files(src)
      // In the order of their paths, so the refusals come out the same on every machine.
      const files = A.sort(A.filter(everything, isCode), Order.String)
      // A package outside a context declares no block of a model and reads none by a role's name: its files are
      // asked their endings alone. A library's are read for their first line, since a vendored file is not asked.
      if (!A.contains(inContext, workspace.layer)) {
        const asked = yield* Effect.forEach(
          files,
          Effect.fnUntraced(function* (path): Effect.fn.Return<
            {
              readonly file: string
              readonly findings: ReadonlyArray<BlockFilesFinding>
              readonly holds: ReadonlyArray<BlockFilesFinding>
            },
            RepoError
          > {
            const file = repo.relative(path, repo.root)
            const ui = isUi(file)
            const source = Layer.is.library(workspace.layer) || ui ? yield* repo.text(path) : ""
            if (isVendored(source)) return { file, findings: [], holds: [] }
            const ending = O.toArray(unkind({ layer: workspace.layer, ui }, file))
            // A UI library's file with no ending was held before rule `holds` (decision 29's second half, which the
            // UI layers' batch of kinds changed): its line is that rule's.
            const lifted =
              Layer.is.library(workspace.layer) &&
              ui &&
              Placement.guards.NoEnding(place({ file, layer: workspace.layer, ui }))
            const held = heldIn(file, source)
            return { file, findings: A.appendAll(ending, held), holds: A.appendAll(lifted ? ending : [], held) }
          }),
          { concurrency: 1 }
        )
        return {
          read: A.map(asked, (one) => one.file),
          findings: A.flatMap(asked, (one) => one.findings),
          state: A.empty<BlockFilesFinding>(),
          holds: A.flatMap(asked, (one) => one.holds)
        }
      }
      // A host's and a web's files declare no block of a model: their endings and their imports are asked.
      const declares = Layer.is.domain(workspace.layer) || Layer.is.contract(workspace.layer)
      // A web package's state files are one machine, and every file of it reads one whole, its tests too.
      const web = Layer.is.web(workspace.layer)
      const read = yield* Effect.forEach(
        files,
        Effect.fnUntraced(function* (path): Effect.fn.Return<
          {
            readonly path: string
            readonly file: string
            readonly blocks: BlocksRead
            readonly imports: O.Option<ReadonlyArray<ModuleImport>>
            readonly holds: ReadonlyArray<BlockFilesFinding>
          },
          RepoError
        > {
          const file = repo.relative(path, repo.root)
          const source = yield* repo.text(path)
          return {
            path,
            file,
            blocks: readBlocks({ file, source }),
            imports: web ? readModuleImports({ file, source }) : O.some([]),
            holds: heldIn(file, source)
          }
        }),
        { concurrency: 1 }
      )
      // The package's model, for a relation that moves: the one `.model.ts` that declares a model.
      const models = A.filter(
        read,
        (one) =>
          O.contains(endingOf(one.file), "model") &&
          BlocksRead.guards.Read(one.blocks) &&
          has(one.blocks.found, "model")
      )
      const pkg: Package = {
        model: A.head(models).pipe(
          O.filter(() => models.length === 1),
          O.map((one) => one.file)
        )
      }
      // The domain package of the same context, for a block a contract moves out: the domain folder beside it.
      const twin = A.findFirst(
        layered,
        (other) => other.model && repo.dirname(other.dir) === repo.dirname(workspace.dir)
      )
      const findings = A.map(read, ({ path, file, blocks, imports, holds }) => {
        const kind = O.toArray(unkind({ layer: workspace.layer, ui: isUi(file) }, file))
        const states = web ? statesRead(file, imports) : []
        return BlocksRead.match(blocks, {
          // A file the parser cannot read is said once, and nothing it might export is asked of it.
          Unread: ({ complaint }) => ({
            others: A.appendAll(kind, declares ? [BlockFilesFinding.cases.Unread.make({ file, why: complaint })] : []),
            state: states,
            holds
          }),
          Read: (read) => ({
            others: A.flatten([
              kind,
              declares
                ? workspace.model
                  ? inModel(file, read, pkg)
                  : inContract(
                      file,
                      read,
                      O.map(twin, (other) =>
                        repo.relative(repo.join(other.dir, "src", repo.relative(repo.dirname(path), src)), repo.root)
                      )
                    )
                : [],
              declares ? shaped(file, read, workspace.model) : [],
              declares ? named(file, read.exported) : [],
              pickedByName(file, read, {})
            ]),
            // Rule `state`'s lines, kept apart so the ledger knows how many places that rule finds in each file.
            state: web ? A.appendAll(machined(file, read.exported), states) : [],
            // Rule `holds`' lines, kept apart the same way.
            holds
          })
        })
      })
      // A model's tests read a block file as a namespace too (decision 25f): each is asked what it picks by name, and
      // nothing else, so a test's own name and what it declares stay free.
      const underTest = workspace.model || web ? yield* repo.files(repo.join(workspace.dir, "test")) : []
      // The written-out Encoded types' test is made by `encoded:write`, git ignores it, and it reads every module of
      // the package whole under a name of its own: a web package's is not asked.
      const tests = A.sort(
        A.filter(underTest, (path) => isTest(path) && !(web && Str.endsWith(`/${encodedTestFile}`)(path))),
        Order.String
      )
      const testFiles = A.map(tests, (path) => repo.relative(path, repo.root))
      const inTests = yield* Effect.forEach(
        tests,
        Effect.fnUntraced(function* (path): Effect.fn.Return<ReadonlyArray<BlockFilesFinding>, RepoError> {
          const file = repo.relative(path, repo.root)
          const source = yield* repo.text(path)
          return web
            ? statesRead(file, readModuleImports({ file, source }))
            : BlocksRead.match(readBlocks({ file, source }), {
                Read: (read) => pickedByName(file, read, { tests: true }),
                // A test the parser cannot read picks nothing the law can see.
                Unread: () => A.empty<BlockFilesFinding>()
              })
        }),
        { concurrency: 1 }
      )
      // A web package's tests beside its source are read for the state files they import, and nothing else.
      const besideSource = web
        ? A.sort(
            A.filter(everything, (path) => isTest(path) && !isCode(path)),
            Order.String
          )
        : []
      const sourceTests = yield* Effect.forEach(
        besideSource,
        Effect.fnUntraced(function* (path): Effect.fn.Return<ReadonlyArray<BlockFilesFinding>, RepoError> {
          const file = repo.relative(path, repo.root)
          return statesRead(file, readModuleImports({ file, source: yield* repo.text(path) }))
        }),
        { concurrency: 1 }
      )
      const folds = declares
        ? foldered(
            A.map(read, (one) => one.file),
            (file) => repo.dirname(file)
          )
        : []
      return {
        read: A.flatten([
          A.map(read, (one) => one.file),
          testFiles,
          A.map(besideSource, (path) => repo.relative(path, repo.root))
        ]),
        findings: A.flatten([
          A.flatMap(findings, (one) => one.others),
          A.flatMap(findings, (one) => one.state),
          A.flatMap(findings, (one) => one.holds),
          folds,
          A.flatten(inTests),
          A.flatten(sourceTests)
        ]),
        state: A.flatten([
          A.flatMap(findings, (one) => one.state),
          web ? A.flatten(inTests) : [],
          A.flatten(sourceTests)
        ]),
        holds: A.flatMap(findings, (one) => one.holds)
      }
    }),
    { concurrency: 1 }
  )
  const read = A.flatMap(perPackage, (one) => one.read)
  const refused = (problems: A.NonEmptyReadonlyArray<BlockFilesFinding>) =>
    A.prepend<BlockFilesFinding, BlockFilesFinding>(problems, BlockFilesFinding.cases.Refused.make({}))
  const ledger = yield* readLedger(blockFilesLedger)
  if (Result.isFailure(ledger)) return refused([BlockFilesFinding.cases.Ledger.make({ said: ledger.failure })])
  const findings = A.flatMap(perPackage, (one) => one.findings)
  const everyRule = placesIn(findings)
  const state = placesIn(A.flatMap(perPackage, (one) => one.state))
  const holds = placesIn(A.flatMap(perPackage, (one) => one.holds))
  const against = yield* ledgerAgainst({
    path: blockFilesLedger,
    now: ledger.success,
    files: read,
    rules: {
      names: blockFilesRules,
      // Every line not rule `state`'s or rule `holds`' is rule `internal`'s, the ledger's first.
      places: {
        internal: R.map(
          everyRule,
          (places, file) => places - O.getOrElse(R.get(state, file), () => 0) - O.getOrElse(R.get(holds, file), () => 0)
        ),
        state,
        holds
      }
    }
  })
  const problems = A.appendAll(
    heldToLedger(findings, { ledger: ledger.success, read }),
    A.map(against, (said) => BlockFilesFinding.cases.Ledger.make({ said }))
  )
  return A.isReadonlyArrayNonEmpty(problems)
    ? refused(problems)
    : A.of<BlockFilesFinding>(
        BlockFilesFinding.cases.Held.make({
          files: read.length,
          packages: layered.length,
          listed: A.filter(R.keys(ledger.success), (file) => A.contains(read, file)).length
        })
      )
})
