/**
 * Navigation and browser actions in account settings.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const SettingsLabel = LiteralKit([
  "People",
  "Organization",
  "Organizations",
  "ChooseOrganization",
  "CurrentOrganization",
  "Viewer",
  "Editor",
  "Admin",
  "Settings",
  "Profile",
  "Security",
  "Sessions",
  "Apps",
  "Back",
  "Theme",
  "Language",
  "Light",
  "Dark",
  "System",
  "SignOut",
  "Menu",
  "Accounts",
  "Current",
  "Select",
  "Remove",
  "Loading",
  "ReadFailed",
  "Retry",
  "Failed",
  "Add",
  "Cancel",
  "Handoff",
  "HandoffHelp",
  "Issue",
  "Token",
  "Once",
  "Copy",
  "Copied",
  "CopyFailed",
  "IssueFailed",
  "Unavailable",
  "TestAccounts"
]).pipe($I.annotate("SettingsLabel", { description: "Labels for account navigation and browser actions" }))

/**
 * A {@link Book} of Settings labels in the reader's language.
 *
 * @category constants
 */
export const settingsBook = {
  cases: SettingsLabel,
  en: {
    People: "People",
    Organization: "Organization",
    Organizations: "Organizations",
    ChooseOrganization: "Choose an organization",
    CurrentOrganization: "Current organization",
    Viewer: "Viewer",
    Editor: "Editor",
    Admin: "Admin",
    Settings: "Settings",
    Profile: "Profile",
    Security: "Security",
    Sessions: "Sessions",
    Apps: "Apps",
    Back: "Back to Inventory",
    Theme: "Theme",
    Language: "Language",
    Light: "Light",
    Dark: "Dark",
    System: "System",
    SignOut: "Sign out of all accounts on this browser",
    Menu: "Settings, theme and sign out",
    Accounts: "Accounts on this browser",
    Current: "Current account",
    Select: "Switch to",
    Remove: "Sign out",
    Loading: "Loading accounts…",
    ReadFailed: "Could not read these accounts.",
    Retry: "Try again",
    Failed: "Could not change these accounts. Try again.",
    Add: "Sign in to another account",
    Cancel: "Cancel",
    Handoff: "Sign in on another browser",
    HandoffHelp:
      "Open this Inventory site in your other browser and choose “Use a handoff code”. Anyone with this code can sign in as you until it expires. Signing out here leaves the other browser signed in.",
    Issue: "Create handoff code",
    Token: "Your handoff code",
    Once: "Use it once within three minutes.",
    Copy: "Copy code",
    Copied: "Copied",
    CopyFailed: "Select the code and copy it manually.",
    IssueFailed: "Could not create a handoff code. Try again.",
    Unavailable: "This site does not offer connected apps.",
    TestAccounts: "Sign in as a test account"
  },
  es: {
    Settings: modelEntry({
      text: "Configuración",
      sourceHash: "74a883a037bc227f91891ab654a753d3a99f31ab06ae5b5d2b6e594a692b41f8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Profile: modelEntry({
      text: "Perfil",
      sourceHash: "d696a35bdd1883da07a8d6c41bb7a3153381b23aa197629ee273479a6eaa5a9c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Security: modelEntry({
      text: "Seguridad",
      sourceHash: "8f6fb4eb7f42c0e245e29e63f5b82cc3ba19852681d1ed9aed291f59cf75ec0e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Sessions: modelEntry({
      text: "Sesiones",
      sourceHash: "6fa3cbf451b2a1d54159d42c3ea5ab8725b0c8620d831f8c1602676b38ab00e6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Apps: modelEntry({
      text: "Aplicaciones",
      sourceHash: "89dd748442c194857825848e1500abbbc5f52fb067ad27fb05dc9fb23eebba3b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Back: modelEntry({
      text: "Volver al inventario",
      sourceHash: "f7b3082b0303ed36ec8ef9206e92926b85b99b81d64a1dd08f124f82245a82d3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Theme: modelEntry({
      text: "Tema",
      sourceHash: "efb52e7172b77731d996ff4f51cd7b3dcfd55fc6f07392994619418d58d170dd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Language: modelEntry({
      text: "Idioma",
      sourceHash: "a4fe65264ef7dbb38d104b1e81eb3350f3142f3d16f32bdec39b1d9b42c1b8d1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Light: modelEntry({
      text: "Claro",
      sourceHash: "dbcd5e7bb7a0f538810de44c3efbd813037ee3fa358747bb71fa58e157af45f7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Dark: modelEntry({
      text: "Oscuro",
      sourceHash: "60acc53f13a5d1bf115878c4a785e9a43e8286c4139a8402a6ac7d23966f9153",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    System: modelEntry({
      text: "Sistema",
      sourceHash: "6725e7bbcd28f3a8a586fa34bf191fd72dde8b61756932cd3237c17a6f196f1a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    SignOut: modelEntry({
      text: "Cerrar sesión en todas las cuentas de este navegador",
      sourceHash: "e0d3e23cfa4ad3f2412aeeda356171bc5826eb19818f169d86552848329fd5cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Menu: modelEntry({
      text: "Ajustes, tema y cerrar sesión",
      sourceHash: "38bedbf75bfacf53d02523e9b889a015c6d4df208231cce31bdf34ed4cf27be2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Accounts: modelEntry({
      text: "Cuentas en este navegador",
      sourceHash: "54f5f3a927c07e40898073c8cfc06a971587e98d5d6390bc4a08d08567f993cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Current: modelEntry({
      text: "Cuenta actual",
      sourceHash: "a3ea8381e5f71202189dbf8675fd82af0b60cd8189d1d341a772c89aa1eac230",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Select: modelEntry({
      text: "Cambiar a",
      sourceHash: "71b71bcf2818c86943fe49acb2040ca96edd7357b336c12a16cbdb8508558318",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Remove: modelEntry({
      text: "Cerrar sesión",
      sourceHash: "48f0d3d397d49f135f116d947a805b49f084f637154a8e9913e7233a11dc16a0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando cuentas…",
      sourceHash: "2494bdb5bc4682969afd9049a82d9824e167ff4818b9830079b3291156651c3a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ReadFailed: modelEntry({
      text: "No se pudieron leer estas cuentas.",
      sourceHash: "8046de10627f17fe7cc7c8693e6ef36f25a0d163b0eeb532b163130912647084",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Intentar de nuevo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Failed: modelEntry({
      text: "No se pudieron cambiar estas cuentas. Inténtelo de nuevo.",
      sourceHash: "74156dd9f07dd33cb4668923bead4054c949d138442ce52eecb6ecd5574e9b06",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Add: modelEntry({
      text: "Iniciar sesión en otra cuenta",
      sourceHash: "49077ef2d8425d182ca10190df4d6883e1f6628f3e2f212de0cc276e17f0660c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Cancel: modelEntry({
      text: "Cancelar",
      sourceHash: "19766ed6ccb2f4a32778eed80d1928d2c87a18d7c275ccb163ec6709d3eb2e27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Handoff: modelEntry({
      text: "Iniciar sesión en otro navegador",
      sourceHash: "495b2986db187232932e5f1787a34a5898284420248b91fd39ca30dfae39f0e5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    HandoffHelp: modelEntry({
      text: "Abra este sitio de Inventario en su otro navegador y elija «Usar un código de transferencia». Cualquier persona con este código puede iniciar sesión como usted hasta que venza. Al cerrar sesión aquí, el otro navegador permanece con la sesión iniciada.",
      sourceHash: "60ca5945d27ca02a4ec9cd72d86830b25a33118e4ea1feb76af4cc22422d0330",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Issue: modelEntry({
      text: "Crear código de transferencia",
      sourceHash: "8314cd8cb996507f9094f6af3bd5fdeb96a396071ee480b0e332048ad240f17e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Token: modelEntry({
      text: "Su código de transferencia",
      sourceHash: "b59d711ef03ce691571422b53973587d9d52b1879a8b2d4ef3e9a7ba42c08082",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Once: modelEntry({
      text: "Utilícelo una vez en un plazo de tres minutos.",
      sourceHash: "cab508cba14af1ebd88b8076e62bd9a2925849740040e8d1590f8ff251f9545f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Copy: modelEntry({
      text: "Copiar código",
      sourceHash: "49a0053f3b0d5045a4ef3edfe5c39be60a7ea272cc22b7c33d646624346ccd4d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Copied: modelEntry({
      text: "Copiado",
      sourceHash: "8d525e5f158b9afe05f3122af363ac67763bdc4e1395b46597b320c289766ce3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CopyFailed: modelEntry({
      text: "Seleccione el código y cópielo manualmente.",
      sourceHash: "e926fc2ead3f8d434eac87ed53cf1ab690c98c5aa64ec8dd5ce70e8c10ddebcd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    IssueFailed: modelEntry({
      text: "No se pudo crear un código de transferencia. Inténtelo de nuevo.",
      sourceHash: "9ecfb37f47227d25c568ba3f30ff812d782ea9b95a958ee4161602c329ebe680",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Unavailable: modelEntry({
      text: "Este sitio no ofrece aplicaciones conectadas.",
      sourceHash: "6c730532d314d906b1cc0aa322e40c51842501828118a23f128f80372327bb78",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    TestAccounts: modelEntry({
      text: "Inicie sesión con una cuenta de prueba",
      sourceHash: "a5f32570ae1f72c8c18c53a02156ef8c06ad889605fa90b086035677e696bffa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    People: modelEntry({
      text: "Personas",
      sourceHash: "7db20897053bb2780b9b706e5505227b005de80c236e4a4836aab37a3a7bb298",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Organization: modelEntry({
      text: "Organización",
      sourceHash: "d764d42592fc968709b4c6c25c6e6b77919295dfce2c57ead02bedac5ddb3218",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Organizations: modelEntry({
      text: "Organizaciones",
      sourceHash: "2730183d6b776b400ed491c90b67ecb616fb9b699c2f06c8c41fa74f04bcd7d0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    ChooseOrganization: modelEntry({
      text: "Elija una organización",
      sourceHash: "9d563bd7228ade03e26bca2b26138f8eab8d1b9c24c4540d924f083b5c861b9a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    CurrentOrganization: modelEntry({
      text: "Organización actual",
      sourceHash: "432a5809478f04aa449283443bc766bb2950074cd2d8056210a54c04840d1908",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Viewer: modelEntry({
      text: "Visor",
      sourceHash: "678bfa6af48b17cde7e32964ff2a268394373b68af81109ce7c42fc1dff25a02",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Editor: modelEntry({
      text: "Editor",
      sourceHash: "936a161c39314b0540fe7415d2ad16cadb631568c4ebc57d6cff60f14edc099d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Admin: modelEntry({
      text: "Administrador",
      sourceHash: "c1c224b03cd9bc7b6a86d77f5dace40191766c485cd55dc48caf9ac873335d6f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SettingsLabel>
