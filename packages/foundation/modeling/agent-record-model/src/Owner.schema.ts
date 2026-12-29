/**
 * Who a thread belongs to, and the list on the machine that says so. Every thread has one owner and is kept in that
 * owner's store: the person's own, one client's, or the private one. The list names clients, so it is a file on the
 * machine and nothing in this repository names one.
 *
 * **Details**
 *
 * The one thing not to break: a folder, a remote or a server that two entries of the list claim is refused when the list
 * is read, so no thread's owner hangs on the order of the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { EnrolledRepository } from "./LocalEnrollment.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A client's short name, as its store is called
 *
 * @see {@link ClientName.Encoded} for the text it is written as
 * @category models
 */
export const ClientName = S.String.check(
  S.isPattern(/^[a-z0-9][a-z0-9-]{0,40}$/, { expected: "a short name in lower case letters, digits and hyphens" })
).pipe(
  S.brand("ClientName"),
  $I.annotate("ClientName", { description: "A client's short name, as its store is called" })
)
export type ClientName = typeof ClientName.Type
export declare namespace ClientName {
  /**
   * A client's short name as text.
   *
   * @see {@link ClientName} for the schema that checks it
   * @category models
   */
  export type Encoded = string
}

const OwnerKind = LiteralKit(["Mine", "Client", "Private"]).pipe(
  $I.annotate("OwnerKind", { description: "Which kind of owner a thread has" })
)

/**
 * The person whose machine it is
 *
 * @see {@link MineOwner.Encoded} for the `kind` field
 * @category models
 */
export class MineOwner extends S.Opaque<MineOwner, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(OwnerKind.Enum.Mine) }).pipe(
    $I.annotate("MineOwner", { description: "The person whose machine it is" })
  )
) {}

export declare namespace MineOwner {
  /**
   * `MineOwner` as the list holds it.
   *
   * @see {@link MineOwner} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Mine"
  }
}

/**
 * One client of the person
 *
 * @see {@link ClientOwner.Encoded} for the `kind` and `name` fields
 * @category models
 */
export class ClientOwner extends S.Opaque<ClientOwner, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(OwnerKind.Enum.Client),
    name: ClientName.pipe(S.annotateKey({ description: "The client" }))
  }).pipe($I.annotate("ClientOwner", { description: "One client of the person" }))
) {}

export declare namespace ClientOwner {
  /**
   * `ClientOwner` as the list holds it.
   *
   * @see {@link ClientOwner} for the schema that checks the `kind` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Client"
    readonly name: string
  }
}

/**
 * Nobody the thread may be shared with
 *
 * **Details**
 *
 * The owner of what is personal, of what has no known owner, and of what is still to sort. It is kept and never shared.
 *
 * @see {@link PrivateOwner.Encoded} for the `kind` field
 * @category models
 */
export class PrivateOwner extends S.Opaque<PrivateOwner, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(OwnerKind.Enum.Private) }).pipe(
    $I.annotate("PrivateOwner", { description: "Nobody the thread may be shared with" })
  )
) {}

export declare namespace PrivateOwner {
  /**
   * `PrivateOwner` as the list holds it.
   *
   * @see {@link PrivateOwner} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Private"
  }
}

/**
 * The one owner of a thread
 *
 * @see {@link Owner.Encoded} for the input alternatives including `MineOwner.Encoded` and `ClientOwner.Encoded`
 * @category models
 */
export const Owner = OwnerKind.mapMembers(() => Tuple.make(MineOwner, ClientOwner, PrivateOwner)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Owner", { description: "The one owner of a thread" }),
  withStatics((schema) => ({
    /** The name of an owner's store. */
    storeName: schema.match({
      Mine: () => "mine",
      Client: ({ name }) => `client-${name}`,
      Private: () => "private"
    })
  }))
)
export type Owner = typeof Owner.Type
export declare namespace Owner {
  /**
   * The encoded form accepted by the `Owner` schema.
   *
   * @see {@link Owner} for the schema that distinguishes the cases including `MineOwner.Encoded` and `ClientOwner.Encoded`
   * @category models
   */
  export type Encoded = MineOwner.Encoded | ClientOwner.Encoded | PrivateOwner.Encoded
}

const ListedFolder = S.String.check(
  S.isPattern(/^\/[^*]*[^/*]\*?$/, {
    expected: "an absolute folder with no slash at its end; a star at its end stands for any name that begins so"
  })
).pipe($I.annotate("ListedFolder", { description: "A folder of an owner's, or the beginning of its name and a star" }))

const ProjectsFolder = S.String.check(
  S.isPattern(/^\/[^*]*[^/*]$/, { expected: "an absolute folder with no slash or star at its end" })
).pipe($I.annotate("ProjectsFolder", { description: "A folder that holds a folder of transcripts for each project" }))

const ListedRemote = S.String.check(
  S.isPattern(/^[a-z0-9.-]+(?:\/[a-z0-9._-]+)+(?:\/\*)?$/, {
    expected: "a remote as host/owner/name in lower case, or host/owner/* for all of an owner's"
  })
).pipe($I.annotate("ListedRemote", { description: "A repository's remote, or all of one account's" }))

/**
 * One owner and the signs that show a thread is theirs
 *
 * @see {@link ListedOwner.Encoded} for fields such as `owner` and `folders`
 * @category models
 */
export class ListedOwner extends S.Opaque<ListedOwner, { readonly brand: unique symbol }>()(
  S.Struct({
    owner: Owner.pipe(S.annotateKey({ description: "Whose signs these are" })),
    folders: S.Array(ListedFolder).pipe(
      S.annotateKey({
        description: "Their folders, those of deleted worktrees and of repositories with no remote too"
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    remotes: S.Array(ListedRemote).pipe(
      S.annotateKey({ description: "The remotes of their repositories" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    servers: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The MCP servers that answer from their files alone" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    names: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({
        description:
          "What a person calls them, in any case and with any mark between its words; one typed in a thread makes its owner uncertain"
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("ListedOwner", { description: "One owner and the signs that show a thread is theirs" }))
) {}

export declare namespace ListedOwner {
  /**
   * One owner's entry as the list on the machine holds it.
   *
   * @see {@link ListedOwner} for the schema that checks fields such as `owner` and `folders`
   * @category models
   */
  export interface Encoded {
    readonly owner: Owner.Encoded
    readonly folders?: ReadonlyArray<string>
    readonly remotes?: ReadonlyArray<string>
    readonly servers?: ReadonlyArray<string>
    readonly names?: ReadonlyArray<string>
  }
}

/** Whether a listed folder holds a path: the folder itself, one under it, or a name that begins as its star says. */
const holds =
  (path: string) =>
  (listed: string): boolean =>
    Str.endsWith("*")(listed)
      ? Str.startsWith(Str.slice(0, -1)(listed))(path)
      : path === listed || Str.startsWith(`${listed}/`)(path)

/** Whether a listed remote names a repository: the repository itself, or the account it is in. */
const names =
  (remote: string) =>
  (listed: string): boolean =>
    Str.endsWith("/*")(listed) ? Str.startsWith(Str.slice(0, -1)(listed))(remote) : remote === listed

/**
 * One folder, remote or server as the list writes it, and whose it is
 *
 * @see {@link OwnerList.foldersOf} for the lines that hold a path
 * @category models
 */
export interface OwnerLine {
  readonly sign: string
  readonly owner: Owner
}
/** By what a sign spells out. Its star spells out nothing, so a folder itself comes before a star at its end. */
const longestFirst = Order.flip(
  Order.combine(
    Order.mapInput(Num.Order, ({ sign }: OwnerLine) => Str.length(Str.replace(/\*$/, "")(sign))),
    Order.mapInput(Order.Boolean, ({ sign }: OwnerLine) => !Str.endsWith("*")(sign))
  )
)
const signsBy = (of: (entry: ListedOwner) => ReadonlyArray<string>) => (listed: ReadonlyArray<ListedOwner>) =>
  A.sort(
    A.flatMap(listed, (entry) => A.map(of(entry), (sign): OwnerLine => ({ sign, owner: entry.owner }))),
    longestFirst
  )
/** A server's name as its tools hold it, whichever way it is written: `claude.ai Mail` is `claude_ai_Mail` there. */
const asInTools = Str.replace(/[^\w-]/g, "_")
const eachOnce = (signs: ReadonlyArray<string>): boolean => A.dedupe(signs).length === signs.length

/**
 * The list on the machine that says whose a folder, a remote or a server is
 *
 * **Details**
 *
 * The longest folder that holds a path decides, so a folder inside a client's can be listed for another owner. A shared
 * tool that happens to sit in an owner's folder shows nothing about who a thread belongs to.
 *
 * @see {@link OwnerList.Encoded} for fields such as `listed` and `sharedTools`
 * @category models
 */
export class OwnerList extends S.Opaque<OwnerList, { readonly brand: unique symbol }>()(
  S.Struct({
    listed: S.NonEmptyArray(ListedOwner).pipe(S.annotateKey({ description: "The owners and their signs" })),
    sharedTools: S.Array(ListedFolder).pipe(
      S.annotateKey({ description: "Folders of tools any thread may run, wherever they sit" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    sharedServers: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The MCP servers that read mail or files of any owner" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    otherProjects: S.Array(ProjectsFolder).pipe(
      S.annotateKey({
        description: "Folders of Claude Code projects outside a configuration folder, as an older copy of one is"
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    repositories: S.Array(EnrolledRepository).pipe(
      S.annotateKey({ description: "The names of repositories here whose remotes do not say them" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  })
    .check(
      S.makeFilter(
        (list: {
          readonly listed: ReadonlyArray<ListedOwner>
          readonly sharedServers: ReadonlyArray<string>
          readonly repositories: ReadonlyArray<EnrolledRepository>
        }) =>
          eachOnce(A.flatMap(list.repositories, ({ clones }) => clones)) &&
          eachOnce(A.flatMap(list.listed, (entry) => entry.folders)) &&
          eachOnce(A.flatMap(list.listed, (entry) => entry.remotes)) &&
          eachOnce(A.map(A.appendAll(list.sharedServers)(A.flatMap(list.listed, (entry) => entry.servers)), asInTools)),
        { expected: "each folder, remote, server and clone listed once" }
      )
    )
    .pipe(
      $I.annotate("OwnerList", {
        description: "The list on the machine that says whose a folder, a remote or a server is"
      })
    )
) {
  /** The list file's text. */
  static readonly FromJson = S.fromJsonString(OwnerList).pipe(
    $I.annotate("OwnerListFromJson", { description: "The list file's text" }),
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )

  /** Whether a path is in a tool that any thread may run. */
  static readonly isSharedTool =
    (self: OwnerList) =>
    (path: string): boolean =>
      A.some(self.sharedTools, holds(path))

  /** Every listed folder that holds a path, as the list writes it, and whose it is, the longest first. */
  static readonly foldersOf = (self: OwnerList): ((path: string) => ReadonlyArray<OwnerLine>) => {
    const signs = signsBy((entry) => entry.folders)(self.listed)
    const isShared = OwnerList.isSharedTool(self)
    return (path) => (isShared(path) ? [] : A.filter(signs, ({ sign }) => holds(path)(sign)))
  }

  /** The longest listed folder that holds a path, as the list writes it, and whose it is. */
  static readonly folderOf = (self: OwnerList): ((path: string) => O.Option<OwnerLine>) => {
    const foldersOf = OwnerList.foldersOf(self)
    return (path) => A.head(foldersOf(path))
  }

  /** Whose a folder or a file is, by the longest listed folder that holds it. */
  static readonly ofPath = (self: OwnerList): ((path: string) => O.Option<Owner>) => {
    const folderOf = OwnerList.folderOf(self)
    return (path) => O.map(folderOf(path), ({ owner }) => owner)
  }

  /** Every listed remote that names a repository or its account, as the list writes it, and whose it is, the longest first. */
  static readonly remotesOf = (self: OwnerList): ((remote: string) => ReadonlyArray<OwnerLine>) => {
    const signs = signsBy((entry) => entry.remotes)(self.listed)
    return (remote) => A.filter(signs, ({ sign }) => names(remote)(sign))
  }

  /** Whose a repository is, by the longest listed remote that names it. */
  static readonly ofRemote = (self: OwnerList): ((remote: string) => O.Option<Owner>) => {
    const remotesOf = OwnerList.remotesOf(self)
    return (remote) => O.map(A.head(remotesOf(remote)), ({ owner }) => owner)
  }

  /** Whether a remote has the account and name of a client's at any host, as one written with an SSH alias has. */
  static readonly isNamesake = (self: OwnerList): ((remote: string) => boolean) => {
    const clients = A.flatMap(self.listed, ({ owner, remotes }) => (Owner.guards.Client(owner) ? remotes : []))
    const withoutHost = Str.replace(/^[^/]*\//, "")
    return (remote) => A.some(clients, (listed) => names(withoutHost(remote))(withoutHost(listed)))
  }

  /** Whose files alone an MCP server answers from. */
  static readonly ofServer = (self: OwnerList): ((server: string) => O.Option<Owner>) => {
    const signs = signsBy((entry) => entry.servers)(self.listed)
    return (server) =>
      pipe(
        A.findFirst(signs, ({ sign }) => asInTools(sign) === asInTools(server)),
        O.map(({ owner }) => owner)
      )
  }

  /** Whether an MCP server reads mail or files of any owner. */
  static readonly isSharedServer = (self: OwnerList): ((server: string) => boolean) => {
    const shared = A.map(self.sharedServers, asInTools)
    return (server) => A.contains(shared, asInTools(server))
  }
}

export declare namespace OwnerList {
  /**
   * The list on the machine as its file holds it.
   *
   * @see {@link OwnerList} for the schema that checks fields such as `listed` and `sharedTools`
   * @category models
   */
  export interface Encoded {
    readonly listed: A.NonEmptyReadonlyArray<ListedOwner.Encoded>
    readonly sharedTools?: ReadonlyArray<string>
    readonly sharedServers?: ReadonlyArray<string>
    readonly otherProjects?: ReadonlyArray<string>
    readonly repositories?: ReadonlyArray<EnrolledRepository.Encoded>
  }
}
