/**
 * Labels and feedback for managing passkeys.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const PasskeyText = LiteralKit([
  "Title",
  "Description",
  "Loading",
  "ReadFailed",
  "TryAgain",
  "Empty",
  "Unnamed",
  "Remove",
  "RemoveFailed",
  "Name",
  "Add",
  "Adding",
  "AddFailed"
]).pipe($I.annotate("PasskeyText", { description: "Static wording for passkey settings" }))

/**
 * The {@link Book} of static wording for passkey settings.
 *
 * @category constants
 */
export const passkeyBook = {
  cases: PasskeyText,
  en: {
    Title: "Passkeys",
    Description: "Use your device or security key to sign in to this Inventory site.",
    Loading: "Loading passkeys…",
    ReadFailed: "Could not load your passkeys.",
    TryAgain: "Try again",
    Empty: "No passkeys registered.",
    Unnamed: "Passkey",
    Remove: "Remove",
    RemoveFailed: "Could not remove that passkey. Try again.",
    Name: "Passkey name",
    Add: "Add passkey",
    Adding: "Adding passkey…",
    AddFailed: "Could not add the passkey. Try again."
  },
  es: {
    Title: modelEntry({
      text: "Llaves de acceso",
      sourceHash: "c87ccdb428e6e24ce0e3d6d2ef05532a59cc5761c33851fbad100a9de71fc523",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Description: modelEntry({
      text: "Use su dispositivo o llave de seguridad para iniciar sesión en este sitio de Inventory.",
      sourceHash: "324ac2b452657bdc8c2b8b4456dbebc9b188cefe35f8afe8de6ff5e870ef1149",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando llaves de acceso…",
      sourceHash: "ec937e7481f4fa55a03d232db3ae819eba54f1b02d7b5a81c730bbf859c9655a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ReadFailed: modelEntry({
      text: "No se pudieron cargar sus claves de acceso.",
      sourceHash: "c68a7148ef1ed319cf3d5eb2b6297d1a944ffeb71d511f4c5adfae5dd852156a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TryAgain: modelEntry({
      text: "Vuelva a intentarlo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "No hay claves de acceso registradas.",
      sourceHash: "8a79186c0e00399a492d899de37b3db77b19c38790e8582f59cba170455bb5d7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unnamed: modelEntry({
      text: "Clave de acceso",
      sourceHash: "904c9aa9baaef704c95f5153f30483149053b5a63b01317bef437b30a9618e70",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Remove: modelEntry({
      text: "Eliminar",
      sourceHash: "c3812fc4acb861d5182fc2b8155f327f736fbe5e5eb86a7bd7afcb6dc5497282",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RemoveFailed: modelEntry({
      text: "No se pudo eliminar esa clave de acceso. Vuelva a intentarlo.",
      sourceHash: "99ef19b7166377f08ae79009b5f1f566bee210716bd0dd1c0d8d52ba732fa8f5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Name: modelEntry({
      text: "Nombre de la clave de acceso",
      sourceHash: "30a3a952bf7cd3a04a5f316277c4ea6adff1696375b1827979573ac5ccb01383",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Add: modelEntry({
      text: "Añadir clave de acceso",
      sourceHash: "ffc92f64f0e41371a0e634a3c229611f0d31909ffa48e62501a78ed703dd524e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Adding: modelEntry({
      text: "Añadiendo clave de acceso…",
      sourceHash: "cfa6520c985a11ed4f5dfb79da56d1e4cb12e8939328298d8714c2e7523ec1d0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    AddFailed: modelEntry({
      text: "No se pudo añadir la clave de acceso. Vuelva a intentarlo.",
      sourceHash: "9f7c488f1cd456f2552b8e3f1b5d7ba0903177033ddd3dc5782f3c7e75438a35",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof PasskeyText>

/**
 * An action naming the registered passkey
 *
 * **Details**
 *
 * The Remove case carries the passkey's display name in {@link PasskeyAction.Encoded} so
 * {@link passkeyActionBook} can name it in the action label.
 *
 * @see {@link PasskeyAction.Encoded} for the passkey operation names
 * @category models
 */
export const PasskeyAction = S.TaggedUnion({
  Remove: { name: S.String.annotateKey({ description: "The registered passkey's display name" }) }
}).pipe($I.annotate("PasskeyAction", { description: "An action naming the registered passkey" }))
export type PasskeyAction = typeof PasskeyAction.Type
export declare namespace PasskeyAction {
  /**
   * The encoded Remove action carries the passkey name checked by {@link PasskeyAction}.
   *
   * @see {@link PasskeyAction} for the schema that checks the passkey operation names
   * @category models
   */
  export type Encoded = PasskeyAction
}

/**
 * Accessible wording for the row action using the passkey name carried by {@link PasskeyAction}.
 *
 * @category constants
 */
export const passkeyActionBook = {
  cases: PasskeyAction,
  en: { Remove: "Remove {$name}" },
  es: {
    Remove: modelEntry({
      text: "Eliminar {$name}",
      sourceHash: "775a58a0ff70bbc404d9eb56c18d26adaa2e97f002393da7f3ff6a57b8c29eca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof PasskeyAction>
