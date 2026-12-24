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
 * What the linked sign-ins list says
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
  "Discord",
  "ConnectDiscord",
  "ConnectFailed",
  "Microsoft"
]).pipe($I.annotate("LinkedLoginsCopy", { description: "What the linked sign-ins list says" }))
export type LinkedLoginsCopy = typeof LinkedLoginsCopy.Type
export declare namespace LinkedLoginsCopy {
  /**
   * The stored name of one message in the linked sign-ins list.
   *
   * @see {@link LinkedLoginsCopy} for the schema that checks these message names
   * @category models
   */
  export type Encoded =
    | "Title"
    | "Loading"
    | "Empty"
    | "Unavailable"
    | "Retry"
    | "Google"
    | "Microsoft"
    | "Discord"
    | "ConnectDiscord"
    | "ConnectFailed"
}

/** Labels for {@link LinkedLoginsCopy} in the reader's language.
 * @category constants
 */
export const linkedLoginsBook = {
  cases: LinkedLoginsCopy,
  en: {
    Title: "Linked sign-ins",
    Loading: "Loading linked sign-ins…",
    Empty: "This account has no linked sign-ins.",
    Unavailable: "Linked sign-ins could not be loaded.",
    Retry: "Try again",
    Google: "Google",
    Discord: "Discord",
    ConnectDiscord: "Connect Discord",
    ConnectFailed: "Discord could not be connected. Check your Discord email and try again.",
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
      text: "Esta cuenta no tiene inicios de sesión vinculados.",
      sourceHash: "71553f4e7b68c1fddf2262bc050107159d665bd00f1c649df35d16e5b01a22e6",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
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
    Discord: modelEntry({
      text: "Discord",
      sourceHash: "053bc65874ad6098e58c41c57b378a2f36b0220e5e0b46722245e6c2f796818c",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    ConnectDiscord: modelEntry({
      text: "Conectar Discord",
      sourceHash: "7ac848215daae2e51b782d007e12587303c76727262dd6ec23ca0afdff73f296",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    ConnectFailed: modelEntry({
      text: "No se pudo conectar Discord. Compruebe su correo de Discord y vuelva a intentarlo.",
      sourceHash: "fcd873f37e1fc6077923cacd789f52c2108a1bc0311530f31001d05f3f5ea8bb",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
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
