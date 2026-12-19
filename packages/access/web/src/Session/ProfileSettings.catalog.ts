/**
 * The wording for the inline profile settings.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const ProfileText = LiteralKit([
  "UsernameTitle",
  "UsernameDescription",
  "Username",
  "UsernameRules",
  "UsernameUnavailable",
  "UsernameSaveFailed",
  "UsernameSaved",
  "SaveUsername",
  "SavingUsername",
  "LoadingUsername",
  "UsernameReadFailed",
  "TryAgain",
  "EmailTitle",
  "NoEmail",
  "ChangeEmail",
  "ChangeDescription",
  "NewEmail",
  "StartOver",
  "ChangeAgain"
]).pipe($I.annotate("ProfileText", { description: "Labels and feedback for profile settings" }))

/**
 * The {@link Book} of labels and feedback for the username and email settings.
 *
 * @category constants
 */
export const profileSettingsBook = {
  cases: ProfileText,
  en: {
    UsernameTitle: "Sign-in username",
    UsernameDescription:
      "Use a username with your existing password. When you change it, another member can claim the old name.",
    Username: "Username",
    UsernameRules: "Use 3–30 letters, digits, periods or underscores. Uppercase and lowercase count as the same name.",
    UsernameUnavailable: "That username is unavailable. Choose another.",
    UsernameSaveFailed: "Could not save the username. Try again.",
    UsernameSaved: "Username saved.",
    SaveUsername: "Save username",
    SavingUsername: "Saving username…",
    LoadingUsername: "Loading username…",
    UsernameReadFailed: "Could not read your username.",
    TryAgain: "Try again",
    EmailTitle: "Email address",
    NoEmail: "Sign in to see your email address.",
    ChangeEmail: "Change email",
    ChangeDescription:
      "A code goes to your current address, then a code to the new one. The address changes when the second code matches.",
    NewEmail: "New email",
    StartOver: "Start over",
    ChangeAgain: "Change email again"
  },
  es: {
    UsernameTitle: modelEntry({
      text: "Nombre de usuario para iniciar sesión",
      sourceHash: "e86f000dd16479de2cf0d981d0dab1e1b799da0f9378978deb5d6dc0f905465a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsernameDescription: modelEntry({
      text: "Utilice un nombre de usuario con su contraseña actual. Al cambiarlo, otro miembro podrá reclamar el nombre anterior.",
      sourceHash: "1001c8366b1eb5c22cb0f36e957b6f42bd0e5cff5f34f63d7360cc20c444b7b6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Username: modelEntry({
      text: "Nombre de usuario",
      sourceHash: "e3b89e9d33f88e523083d8b4436adcc3726c89e97fd3179a2e102d765d1b16ed",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsernameRules: modelEntry({
      text: "Utilice de 3–30 letras, dígitos, puntos o guiones bajos. Las mayúsculas y minúsculas se consideran el mismo nombre.",
      sourceHash: "1b3efd3f3c0c7c8568e2cc92cb759abffa853ef9bf2acd55d673166855ea7f02",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsernameUnavailable: modelEntry({
      text: "Ese nombre de usuario no está disponible. Elija otro.",
      sourceHash: "3cba8e650f0664896514503c96ff17dc6130059423b779bc6bbdb9e873b0ba7c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsernameSaveFailed: modelEntry({
      text: "No se pudo guardar el nombre de usuario. Inténtelo de nuevo.",
      sourceHash: "70d862ec624c0bc42c425eed88394beeb04828472e70e911f4f25fe52b6a3311",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsernameSaved: modelEntry({
      text: "Nombre de usuario guardado.",
      sourceHash: "c3d0112b17134b89e1cd710e61c84bb39a98c6f311222784179d339c21b13cc6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SaveUsername: modelEntry({
      text: "Guardar nombre de usuario",
      sourceHash: "00cb857374a6256db1c9b11fa0b1a873dc2306fc8a5c8ec040fb089e6d07618b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SavingUsername: modelEntry({
      text: "Guardando nombre de usuario…",
      sourceHash: "923fe770e77855187b04ecfefee5dbb682dee6da9a26a436d9b9a6195c9a00f9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoadingUsername: modelEntry({
      text: "Cargando nombre de usuario…",
      sourceHash: "b247c681cb05d9766eb48b7799bb5d9c2db385fff814e9db2db9c0611c8cc5d7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    UsernameReadFailed: modelEntry({
      text: "No se pudo leer su nombre de usuario.",
      sourceHash: "dbea3918b6cfe518be17af0cda31b6a2521798e81138a3e9f9073274a8389b08",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TryAgain: modelEntry({
      text: "Intentar de nuevo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    EmailTitle: modelEntry({
      text: "Correo electrónico",
      sourceHash: "f2488fd4ef4adbc6ac61300083f2c33980e48bb4bbf3c540ad760d61fc36f420",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NoEmail: modelEntry({
      text: "Inicie sesión para ver su correo electrónico.",
      sourceHash: "f481436f0730b3fd6954eee608d9bb6acf1b2c3d28031af8b5e7e0b9da37a09b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChangeEmail: modelEntry({
      text: "Cambiar correo electrónico",
      sourceHash: "ff2ec2618b91b367db4519d7590fc78e5c5616cca00791cd9c0f1d6c349f6f0b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChangeDescription: modelEntry({
      text: "Se enviará un código a su dirección actual y, después, otro código a la nueva. La dirección cambiará cuando el segundo código coincida.",
      sourceHash: "de5eea694197e94fc23c86b438a92fa595b89a16bb8acddbe6d9eddd0092b8d6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    NewEmail: modelEntry({
      text: "Nuevo correo electrónico",
      sourceHash: "0d25c8b1db6122fe95837d2cb284634461f452b44b6ba2c290ee3072f5276c83",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    StartOver: modelEntry({
      text: "Empezar de nuevo",
      sourceHash: "5eed7e9fc8f3cd68976a11190ece0e6c4518436e90e0cd8c9a6602c09512d2e5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChangeAgain: modelEntry({
      text: "Cambiar correo electrónico otra vez",
      sourceHash: "fd5c46b29e3b3673d6a392ad465093613d7596fca9132f2c8e9ff782b96c8a08",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ProfileText>
