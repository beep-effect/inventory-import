/**
 * Each {@link AuthPluginDeclaration} specifies where a plugin runs with {@link PluginStores}. Both Better Auth
 * constructions use {@link composeAuth} to select plugins for their {@link AuthStore}. AuthPlugins.config.ts
 * lists the declarations.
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
 * @see {@link AuthStore.Encoded} for the store name used in a plugin selection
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
   * @see {@link AuthStore} for the schema that decodes this store name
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
 * @see {@link PluginStores.Encoded} for the store selection carried by a plugin declaration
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
   * @see {@link PluginStores} for the schema that decodes this selection
   * @category models
   */
  export type Encoded = "Both" | "Postgres"
}

/**
 * An in-memory declaration of a server plugin, its companion plugins (such as a hook or an app-owned table),
 * the stores it runs on ({@link PluginStores}) and the routes this app closes. The plugins are executable code.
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
 * Checks whether the selected {@link AuthStore} supports a plugin's {@link PluginStores} selection. PostgreSQL
 * runs every plugin. D1 runs only those declared for both.
 *
 * @category getters
 */
export const runsOn = ({ store, stores }: { readonly store: AuthStore; readonly stores: PluginStores }): boolean =>
  AuthStore.match(store, { D1: () => PluginStores.is.Both(stores), Postgres: () => true })

/**
 * Selects the declarations that {@link runsOn} admits for `store` in addition to the base rules.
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
 * Appends every plugin and closed route in `declared` to the base rules regardless of store. Use
 * {@link composeAuth} to filter by store first.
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
 * Selects plugins for `store` with {@link declaredFor} and adds them and their closed routes to `rules` with
 * {@link withDeclared}.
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
