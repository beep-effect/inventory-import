/**
 * How a Better Auth plugin is declared once and composed for each store: the stores (`AuthStore`), where a plugin
 * runs (`PluginStores`), a declaration (`AuthPluginDeclaration`) and the composition both constructions read
 * (`composeAuth`). The list of declarations is AuthPlugins.config.ts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { BetterAuthPlugin } from "better-auth"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The store a construction of Better Auth runs on
 *
 * **Details**
 *
 * The site uses D1. The integration stage uses PostgreSQL.
 *
 * @category models
 */
export const AuthStore = LiteralKit(["D1", "Postgres"]).pipe(
  $I.annotate("AuthStore", { description: "The store a construction of Better Auth runs on" })
)

export type AuthStore = typeof AuthStore.Type

export declare namespace AuthStore {
  /**
   * The store name used in a plugin selection.
   *
   * @category models
   */
  export type Encoded = "D1" | "Postgres"
}

/**
 * The stores a Better Auth plugin runs on
 *
 * **Details**
 *
 * Both covers plugins whose required tables exist in both stores. Postgres covers plugins that require its tables or native transactions.
 *
 * @category models
 */
export const PluginStores = LiteralKit(["Both", "Postgres"]).pipe(
  $I.annotate("PluginStores", { description: "The stores a Better Auth plugin runs on" })
)

export type PluginStores = typeof PluginStores.Type

export declare namespace PluginStores {
  /**
   * The store selection carried by a plugin declaration.
   *
   * @category models
   */
  export type Encoded = "Both" | "Postgres"
}

/**
 * One plugin as this app declares it: the server plugin and any companion plugin it needs (a hook, an app-owned
 * table), the stores it runs on, and the routes of it this app does not serve. Made and read only in memory: the
 * plugins are code, not data.
 *
 * @category models
 */
export type AuthPluginDeclaration = {
  /** The name the declaration is known by in the list (the server plugin's id). */
  readonly id: string
  readonly stores: PluginStores
  /** The server plugin first, then its companions. */
  readonly plugins: ReadonlyArray<BetterAuthPlugin>
  /** Routes the plugin adds that this app closes, relative to `/api/auth`. */
  readonly disabledPaths: ReadonlyArray<string>
}

/**
 * Whether a construction on `store` runs a plugin declared for `stores`: PostgreSQL runs every plugin, D1 only those
 * declared for both.
 *
 * @category getters
 */
export const runsOn = ({ store, stores }: { readonly store: AuthStore; readonly stores: PluginStores }): boolean =>
  AuthStore.match(store, { D1: () => PluginStores.is.Both(stores), Postgres: () => true })

/**
 * What the declarations need beyond the base rules, for the constructions that run on `store`.
 *
 * @category getters
 */
export const declaredFor = ({
  store,
  declared
}: {
  readonly store: AuthStore
  readonly declared: ReadonlyArray<AuthPluginDeclaration>
}): ReadonlyArray<AuthPluginDeclaration> => A.filter(declared, ({ stores }) => runsOn({ store, stores }))

/** Better Auth's options, as far as the composition reads and writes them. */
type Composable = {
  readonly plugins: ReadonlyArray<BetterAuthPlugin>
  readonly disabledPaths: ReadonlyArray<string>
}

/**
 * `rules` with every declaration in `declared` added, whatever its stores: its plugins after the base ones, its
 * closed routes after the base closed routes.
 *
 * @category constructors
 */
export const withDeclared = <Rules extends Composable>({
  rules,
  declared
}: {
  readonly rules: Rules
  readonly declared: ReadonlyArray<AuthPluginDeclaration>
}) => ({
  ...rules,
  plugins: [...rules.plugins, ...A.flatMap(declared, ({ plugins }) => plugins)],
  disabledPaths: [...rules.disabledPaths, ...A.flatMap(declared, ({ disabledPaths }) => disabledPaths)]
})

/**
 * `rules` composed for a construction on `store`: the declarations that run there added, the rest left out.
 *
 * @category constructors
 */
export const composeAuth = <Rules extends Composable>({
  rules,
  store,
  declared
}: {
  readonly rules: Rules
  readonly store: AuthStore
  readonly declared: ReadonlyArray<AuthPluginDeclaration>
}) => withDeclared({ rules, declared: declaredFor({ store, declared }) })
