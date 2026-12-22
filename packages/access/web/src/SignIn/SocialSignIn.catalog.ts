/**
 * {@link socialProviderBook} labels the Google, Microsoft and Discord sign-in buttons.
 * {@link socialSignInProblemBook} supplies the message when social sign-in fails.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * A provider the sign-in page can offer
 *
 * @see {@link SocialProvider.Encoded} for the provider IDs accepted by the sign-in page
 * @category models
 */
// literal-case: Better Auth's provider ids, sent to its social sign-in as written
export const SocialProvider = LiteralKit(["google", "microsoft", "discord"]).pipe(
  $I.annotate("SocialProvider", { description: "A provider the sign-in page can offer" })
)

export type SocialProvider = typeof SocialProvider.Type

export declare namespace SocialProvider {
  /**
   * The provider id on the wire.
   *
   * @see {@link SocialProvider} for the schema that recognizes Google, Microsoft and Discord provider IDs
   * @category models
   */
  export type Encoded = "google" | "microsoft" | "discord"
}

/**
 * The button label for each {@link SocialProvider}, written as a {@link Book} of English and translated words.
 *
 * @category constants
 */
export const socialProviderBook = {
  cases: SocialProvider,
  en: {
    google: "Sign in with Google",
    discord: "Sign in with Discord",
    microsoft: "Sign in with Microsoft"
  },
  es: {
    google: modelEntry({
      text: "Inicie sesión con Google",
      sourceHash: "1dbcee6824432178cc78fb788a641916632604e164350ba5df29375d365f31fa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    discord: modelEntry({
      text: "Inicie sesión con Discord",
      sourceHash: "ea1535d15d6984ba19337ef246ea1c60335e0adb09aeb4c23a186c00c99f27bc",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    microsoft: modelEntry({
      text: "Inicie sesión con Microsoft",
      sourceHash: "92fa49e9883214e51f4865dd3cabcd78793d66c73ffc604809f4c6d09d8e415a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SocialProvider>

/**
 * A social sign-in failure the card can explain
 *
 * @see {@link SocialSignInProblem.Encoded} for the failure cases as written on the wire
 * @category models
 */
export const SocialSignInProblem = LiteralKit([
  "Cancelled",
  "Expired",
  "MissingEmail",
  "DiscordUnverified",
  "LinkRequired",
  "Unverified",
  "RegistrationClosed",
  "Banned",
  "Unavailable"
]).pipe($I.annotate("SocialSignInProblem", { description: "A social sign-in failure the card can explain" }))

export type SocialSignInProblem = typeof SocialSignInProblem.Type

export declare namespace SocialSignInProblem {
  /**
   * The card's message case.
   *
   * @see {@link SocialSignInProblem} for the schema that checks the social sign-in failure cases the card can explain
   * @category models
   */
  export type Encoded =
    | "Cancelled"
    | "Expired"
    | "MissingEmail"
    | "DiscordUnverified"
    | "LinkRequired"
    | "Unverified"
    | "RegistrationClosed"
    | "Banned"
    | "Unavailable"
}

/**
 * The card's red line for each {@link SocialSignInProblem} a failed provider return can produce,
 * written as a {@link Book} of English and translated words.
 *
 * @category constants
 */
export const socialSignInProblemBook = {
  cases: SocialSignInProblem,
  en: {
    Cancelled: "Sign-in was cancelled. Try again or choose another sign-in method.",
    Expired: "This sign-in attempt has expired or is no longer valid. Start sign-in again.",
    MissingEmail: "Your provider did not share an email address. Allow email access or sign in another way.",
    DiscordUnverified: "Verify your email address in Discord, then try again.",
    LinkRequired:
      "This email already has an account. Sign in with your existing sign-in method, then connect Discord in Security.",
    Unverified:
      "This sign-in needs an email address verified by your provider and by Inventory. Verify your address or sign in with your existing sign-in method.",
    RegistrationClosed:
      "New accounts are not open here. Ask the person who runs this app to add your email, then try again.",
    Banned: "This account is banned. Contact your administrator for help.",
    Unavailable: "That provider did not sign you in. Try again or choose another sign-in method."
  },
  es: {
    Cancelled: modelEntry({
      text: "Se canceló el inicio de sesión. Vuelva a intentarlo o elija otro método de inicio de sesión.",
      sourceHash: "d79361998b8557b6fbc45f27ca61c61a7bbab47d34b4582a773244491a9693e3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Expired: modelEntry({
      text: "Este intento de inicio de sesión ha caducado o ya no es válido. Vuelva a iniciar sesión.",
      sourceHash: "df2d0541468b80334168a7d08216e885c7098c22a4fff5bdea4017218ee24d36",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    MissingEmail: modelEntry({
      text: "Su proveedor no compartió una dirección de correo. Permita el acceso al correo o inicie sesión de otra manera.",
      sourceHash: "e6d09039be7fa4fcf66caa33b431f2598174751e62bf53b6feb1dda1b512705f",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    DiscordUnverified: modelEntry({
      text: "Verifique su dirección de correo en Discord y vuelva a intentarlo.",
      sourceHash: "f0a9845106ab9778f89f337b1158d07e0aafc9c95a65e3bd95165996219450f0",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    LinkRequired: modelEntry({
      text: "Ya hay una cuenta con este correo. Inicie sesión con su método habitual y conecte Discord en Seguridad.",
      sourceHash: "1ef3c907491376d54967477c44c1409853040d1a72ff0775cbc994fa0b2b2696",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    Unverified: modelEntry({
      text: "Este inicio de sesión requiere una dirección de correo electrónico verificada por su proveedor y por Inventory. Verifique su dirección o inicie sesión con su método habitual.",
      sourceHash: "0a3ecd8f7d0760357a71e3a2c607fd96346fc78e96240eb842a6d0cf00da4701",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-21",
      reviewed: false
    }),
    Banned: modelEntry({
      text: "Esta cuenta está suspendida. Póngase en contacto con su administrador para obtener ayuda.",
      sourceHash: "5bb36ba6a1832214265dc98cc0c1fd4ed2ed3e3b9bfd8deadeda6b3b1b58a20c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unavailable: modelEntry({
      text: "Ese proveedor no le permitió iniciar sesión. Vuelva a intentarlo o elija otro método de inicio de sesión.",
      sourceHash: "7a9374785fe2247237a82525b651ac5ca8d9aba5e8f36221c4674c25140c30d7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RegistrationClosed: modelEntry({
      text: "No se permiten nuevas cuentas aquí. Pida a la persona que administra esta aplicación que añada su correo electrónico y, después, vuelva a intentarlo.",
      sourceHash: "fa4ac52eefbc9fa615279b0b2753862721a934a002025b2c506db29ba9e49df5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SocialSignInProblem>
