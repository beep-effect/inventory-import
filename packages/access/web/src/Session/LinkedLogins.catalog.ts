/**
 * Words for the linked social sign-ins an account can use.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * What the read-only linked sign-ins list says
 *
 * **Details**
 *
 * {@link linkedLoginsBook} supplies the words for each message.
 *
 * @see {@link LinkedLoginsCopy.Encoded} for the stored names of the list's messages
 * @category models
 */
export const LinkedLoginsCopy = LiteralKit([
  "Title",
  "Loading",
  "Empty",
  "Unavailable",
  "Retry",
  "Google",
  "Microsoft"
]).pipe($I.annotate("LinkedLoginsCopy", { description: "What the read-only linked sign-ins list says" }))
export type LinkedLoginsCopy = typeof LinkedLoginsCopy.Type
export declare namespace LinkedLoginsCopy {
  /**
   * The stored name of one message in the linked sign-ins list.
   *
   * @see {@link LinkedLoginsCopy} for the schema that checks these message names
   * @category models
   */
  export type Encoded = "Title" | "Loading" | "Empty" | "Unavailable" | "Retry" | "Google" | "Microsoft"
}

/** Labels for {@link LinkedLoginsCopy} in the reader's language.
 * @category constants
 */
export const linkedLoginsBook = {
  cases: LinkedLoginsCopy,
  en: {
    Title: "Linked sign-ins",
    Loading: "Loading linked sign-ins…",
    Empty: "This account has no linked Google or Microsoft sign-ins.",
    Unavailable: "Linked sign-ins could not be loaded.",
    Retry: "Try again",
    Google: "Google",
    Microsoft: "Microsoft"
  },
  es: {
    Title: modelEntry({
      text: "Inicios de sesión vinculados",
      sourceHash: "385089a40af9c369b1e4a3b264ef14c15cef8b24ad4e813ec0486a44323d8475",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando inicios de sesión vinculados…",
      sourceHash: "a45cfe1720723aef9a464f4e012e12233b855e0f628ccbc8feea3b896e5ba86d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "Esta cuenta no tiene inicios de sesión vinculados de Google o Microsoft.",
      sourceHash: "1d06f7062c1c1c9f992937d26d14b456ec3e40b993524dcf8b1276470a7375a0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unavailable: modelEntry({
      text: "No se pudieron cargar los inicios de sesión vinculados.",
      sourceHash: "01cbdd0b2da22ae117948b7f7d6fc3a12553093c61cc01843a1c67c356a082b4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Vuelva a intentarlo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Google: modelEntry({
      text: "Google",
      sourceHash: "ce770667e5f9b0d8f55367bb79419689d90c48451bb33f079f3a9a72ae132de8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Microsoft: modelEntry({
      text: "Microsoft",
      sourceHash: "c7bac46904be785cd0c965bf5659610044f0cdb4cbb02d2ec398dc56648988fd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof LinkedLoginsCopy>
