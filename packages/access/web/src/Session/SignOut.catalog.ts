/**
 * What the browser says when signing out would discard unsaved work.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"

import { $I } from "../internal/identity.ts"

/**
 * What the sign-out confirmation says
 *
 * @category models
 */
export const SignOutCopy = S.TaggedUnion({
  Title: {},
  Files: { count: S.Natural },
  Decisions: { count: S.Natural },
  Stay: {},
  Leave: {}
}).pipe($I.annotate("SignOutCopy", { description: "What the sign-out confirmation says" }))

export type SignOutCopy = typeof SignOutCopy.Type

export declare namespace SignOutCopy {
  /**
   * The confirmation messages and their count parameters on the wire.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Title" }
    | { readonly _tag: "Files"; readonly count: number }
    | { readonly _tag: "Decisions"; readonly count: number }
    | { readonly _tag: "Stay" }
    | { readonly _tag: "Leave" }
}

/**
 * The sign-out confirmation messages.
 * @category constants
 */
export const signOutBook = {
  cases: SignOutCopy,
  en: {
    Title: "Sign out and discard unsaved work?",
    Files:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} file not uploaded}}\n* {{{$count} files not uploaded}}",
    Decisions:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$count} decision not saved}}\n* {{{$count} decisions not saved}}",
    Stay: "Stay signed in",
    Leave: "Sign out of all accounts on this browser"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof SignOutCopy>
