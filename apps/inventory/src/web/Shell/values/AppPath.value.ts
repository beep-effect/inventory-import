/**
 * The addresses supported by the signed-in workspace.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

/**
 * The path of one of the workspace's pages
 *
 * **Details**
 *
 * The sidebar, page and loading skeleton use this path.
 *
 * @see {@link AppPath.Encoded} for the paths a browser can supply.
 * @category models
 */
// literal-case: the application URL paths.
export const AppPath = LiteralKit([
  "/",
  "/items",
  "/activity",
  "/people",
  "/organization",
  "/model-calls",
  "/qualification"
]).pipe(
  $I.annotate("AppPath", {
    description: "The path of one of the workspace's pages"
  })
)

export type AppPath = typeof AppPath.Type

export declare namespace AppPath {
  /**
   * The workspace path as written in the URL.
   *
   * @see {@link AppPath} for validation before loading a screen.
   * @category models
   */
  // literal-case: the application URL paths.
  export type Encoded = "/" | "/items" | "/activity" | "/people" | "/organization" | "/model-calls" | "/qualification"
}
