/**
 * What a reader sees for a client, transport or request failure.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "./internal/identity.ts"

/**
 * Messages for client, transport and request failures.
 *
 * @see {@link FailureText.Encoded} for the cases tagged `MissingImport` and `Unhandled` among others
 * @category models
 */
export const FailureText = S.TaggedUnion({
  MissingImport: {},
  Unhandled: {},
  RetryReload: {},
  RequestTitle: {},
  ReloadRequest: {},
  SessionTitle: {},
  AnotherMember: {},
  NoSession: {},
  RoleTitle: {},
  AskEditor: {},
  StorageTitle: {},
  ModelTitle: {},
  ModelDown: {},
  BusyTitle: {},
  BusyRetry: {},
  FileTitle: {},
  RefusalTitle: {},
  ConnectionTitle: {},
  ConnectionRetry: {},
  ServerTitle: {},
  CheckBeforeRetry: {},
  BehindTitle: {},
  WaitForRead: {},
  FileNotKeptTitle: {},
  FinishHere: {},
  ReloadTitle: {},
  Reload: {},
  ReloadButton: {},
  ChooseAgain: {},
  TooManyTitle: {},
  Wait: {},
  UnreadableTitle: {},
  ReloadRetry: {},
  ValueRefused: {},
  FieldRefused: { label: S.String },
  SeveralProblems: { count: S.Natural },
  Reference: { id: S.String }
}).pipe($I.annotate("FailureText", { description: "Messages for client, transport and request failures." }))
export type FailureText = typeof FailureText.Type
export declare namespace FailureText {
  /**
   * The encoded form accepted by the `FailureText` schema.
   *
   * @see {@link FailureText} for the schema that checks the cases tagged `MissingImport` and `Unhandled` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "MissingImport" }
    | { readonly _tag: "Unhandled" }
    | { readonly _tag: "RetryReload" }
    | { readonly _tag: "RequestTitle" }
    | { readonly _tag: "ReloadRequest" }
    | { readonly _tag: "SessionTitle" }
    | { readonly _tag: "AnotherMember" }
    | { readonly _tag: "NoSession" }
    | { readonly _tag: "RoleTitle" }
    | { readonly _tag: "AskEditor" }
    | { readonly _tag: "StorageTitle" }
    | { readonly _tag: "ModelTitle" }
    | { readonly _tag: "ModelDown" }
    | { readonly _tag: "BusyTitle" }
    | { readonly _tag: "BusyRetry" }
    | { readonly _tag: "FileTitle" }
    | { readonly _tag: "RefusalTitle" }
    | { readonly _tag: "ConnectionTitle" }
    | { readonly _tag: "ConnectionRetry" }
    | { readonly _tag: "ServerTitle" }
    | { readonly _tag: "CheckBeforeRetry" }
    | { readonly _tag: "BehindTitle" }
    | { readonly _tag: "WaitForRead" }
    | { readonly _tag: "FileNotKeptTitle" }
    | { readonly _tag: "FinishHere" }
    | { readonly _tag: "ReloadTitle" }
    | { readonly _tag: "Reload" }
    | { readonly _tag: "ReloadButton" }
    | { readonly _tag: "ChooseAgain" }
    | { readonly _tag: "TooManyTitle" }
    | { readonly _tag: "Wait" }
    | { readonly _tag: "UnreadableTitle" }
    | { readonly _tag: "ReloadRetry" }
    | { readonly _tag: "ValueRefused" }
    | { readonly _tag: "FieldRefused"; readonly label: string }
    | { readonly _tag: "SeveralProblems"; readonly count: number }
    | { readonly _tag: "Reference"; readonly id: string }
}
/**
 * Messages shown for request failures and their support references, grouped by locale.
 *
 * @category constants
 */
export const failures = {
  cases: FailureText,
  en: {
    MissingImport: "No import with that id in your organization.",
    Unhandled: "Something went wrong",
    RetryReload: "Try again, and reload the page if it keeps happening.",
    RequestTitle: "This was not accepted",
    ReloadRequest: "Something in it was not accepted. Reload the page and try again.",
    SessionTitle: "We could not tell who you are",
    AnotherMember: "You are signed in as someone else in this browser. Reload to carry on as them.",
    NoSession: "Reload the page. If it happens again, sign in again.",
    RoleTitle: "Your role does not allow this",
    AskEditor: "Ask an admin in your organization for the editor role.",
    StorageTitle: "The records could not be reached",
    ModelTitle: "The model did not answer",
    ModelDown: "The model is not answering right now. Try again later.",
    BusyTitle: "Nothing was written",
    BusyRetry: "Something kept changing meanwhile. Try again in a moment.",
    FileTitle: "The file was not read",
    RefusalTitle: "That did not work",
    ConnectionTitle: "The server could not be reached",
    ConnectionRetry: "Check the connection and try again. Nothing was lost on this page.",
    ServerTitle: "Something went wrong on our side",
    CheckBeforeRetry: "It may not have gone through. Reload the page to see what is stored before trying again.",
    BehindTitle: "This is taking longer than usual",
    WaitForRead: "The page has not caught up yet. Reload it in a moment to see what is stored before trying again.",
    FileNotKeptTitle: "This browser would not keep your progress",
    FinishHere:
      "Your work on this page is fine, but a refresh would lose it. Finish here, or allow this site to store data.",
    ReloadTitle: "A newer version is out",
    Reload: "Reload to carry on.",
    ReloadButton: "Reload",
    ChooseAgain: "The file was moved or changed, choose it again.",
    TooManyTitle: "Too many requests at once",
    Wait: "Wait a few seconds and try again.",
    UnreadableTitle: "The server's answer could not be read",
    ReloadRetry: "Reload the page and try again.",
    ValueRefused: "A value was not accepted. Check it and try again.",
    FieldRefused: "{$label} was not accepted. Check it and try again.",
    SeveralProblems: "{$count} things need a look before it can be saved.",
    Reference: "Reference {$id}"
  },
  es: {
    MissingImport: modelEntry({
      text: "No hay ninguna importación con ese id en su organización.",
      sourceHash: "b0d365706dce7f60d9690cea669e28baecdc006b1282e214658282fefab6b1c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Unhandled: modelEntry({
      text: "Algo salió mal",
      sourceHash: "ab827e3fe17da220a9a652087a35d20adda002aa4df887c5d813b2b1e95228f9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RetryReload: modelEntry({
      text: "Intente de nuevo y recargue la página si el problema continúa.",
      sourceHash: "1f146ff603b2d518f73d4aae3622bf45bec2a4613b10957b022290b18d6b062a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RequestTitle: modelEntry({
      text: "Esto no fue aceptado",
      sourceHash: "b8901260dfc2e7b30e3df91c3c51b56cc9dd76bf122c4503c005268c20847f15",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReloadRequest: modelEntry({
      text: "Algo en ello no fue aceptado. Recargue la página e intente de nuevo.",
      sourceHash: "b296eec4bf24557d3159ab67b01668a2d2fff3573e4c7fc2fc2f007959a1331a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SessionTitle: modelEntry({
      text: "No pudimos saber quién es usted",
      sourceHash: "ca755ed383577a9b1aee45981450c73c54abd44075f3b9f7fe046f5599a94b62",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AnotherMember: modelEntry({
      text: "Has iniciado sesión con otra persona en este navegador. Recarga la página para continuar como esa persona.",
      sourceHash: "4c8bc8ec89376ae1085e8af82aaa062f62ea9ce79e2c6d7e9018d93a2f7f4ca1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoSession: modelEntry({
      text: "Recarga la página. Si vuelve a ocurrir, inicia sesión de nuevo.",
      sourceHash: "7763d4d3f516d0b4ec16386a08848f0690bc1ad85a0320a1bcd1c94fe85278ea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RoleTitle: modelEntry({
      text: "Tu rol no permite esta acción",
      sourceHash: "5b39402005be1b72bde51ca27f97b3dd46f4ef29a1363cf4e8971abb309986d7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AskEditor: modelEntry({
      text: "Pide a un administrador de tu organización el rol de editor.",
      sourceHash: "381104766bc5428b34052884d02cd07d100af2c010a9499100b8f9dda90265ce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    StorageTitle: modelEntry({
      text: "No se pudo acceder a los registros",
      sourceHash: "8f37126fad04580fafd6cb1c4a546f507ccf11e3f21c733d43d4592670dee0e0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ModelTitle: modelEntry({
      text: "El modelo no respondió",
      sourceHash: "8dcb5fe6c822419879b7b9fde55283f53490d158b343b8ab116014e931e5833e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ModelDown: modelEntry({
      text: "El modelo no está respondiendo en este momento. Inténtalo más tarde.",
      sourceHash: "ba18f1fb87bc362f64cbd271f225c5f4371fac561511078928de3f09037ca031",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    BusyTitle: modelEntry({
      text: "No se guardó nada",
      sourceHash: "2145cd41c9154984156991c157077de59a626ce2cf756dc3f6d074d9d0ea4219",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    BusyRetry: modelEntry({
      text: "Algo siguió cambiando mientras tanto. Inténtalo de nuevo en un momento.",
      sourceHash: "d06755e5ec88689c8b02980ab941d9531619109205005ffeec59ca43645533ea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FileTitle: modelEntry({
      text: "No se pudo leer el archivo",
      sourceHash: "0911c323032c57e8b55af78c55eda4056a06508ac397ecdced16f31cb49a49c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RefusalTitle: modelEntry({
      text: "Eso no funcionó",
      sourceHash: "93a20328f104fcc5979f1523a32c40fd35e4f97a6d70ce175bcac37940762e35",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ConnectionTitle: modelEntry({
      text: "No se pudo conectar con el servidor",
      sourceHash: "99a62dafee89ef5d6d8623c26fc4fe6f0ce2838db3ccc2815e22b48e4377a8fa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ConnectionRetry: modelEntry({
      text: "Revisa la conexión e inténtalo de nuevo. No se perdió nada en esta página.",
      sourceHash: "90ca2958218a090f71a06bac308b790b122ad065789a1c70e9158516a4bcf231",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ServerTitle: modelEntry({
      text: "Algo salió mal por nuestra parte",
      sourceHash: "dda10dd71353db2e6769cbe73eb41a3e200ab6fefc3074f1314fefe683ff0580",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CheckBeforeRetry: modelEntry({
      text: "Es posible que no se haya completado. Recarga la página para ver lo que está guardado antes de volver a intentarlo.",
      sourceHash: "58a2d4706dbafd6132d90c76b9fca67973fae7f79d8863d38f4158f2d1791920",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    BehindTitle: modelEntry({
      text: "Esto está tardando más de lo habitual",
      sourceHash: "976a6bb05133b5fe1c6708e5da80346708a9453da19e113cb785064b2c05c029",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    WaitForRead: modelEntry({
      text: "La página aún no se ha actualizado. Recárgala en un momento para ver lo que está guardado antes de volver a intentarlo.",
      sourceHash: "a7496e5a7171038a3389122a79b7a40863aca287dc60071261c16434168471cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FileNotKeptTitle: modelEntry({
      text: "Este navegador no ha podido guardar tu progreso",
      sourceHash: "a3297d887040afe493a289e5afb1557530d64bf2addd418f4b27aa6e09cb4fec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FinishHere: modelEntry({
      text: "Tu trabajo en esta página está bien, pero si la actualizas se perderá. Termínalo aquí o permite que este sitio almacene datos.",
      sourceHash: "f0e0f7f98326a47f5822bda6f08a149d38afc4f1712406991193f78c81ec9620",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReloadTitle: modelEntry({
      text: "Ya hay una versión nueva disponible",
      sourceHash: "cc08ac9a658c2cd086801be9fcb3c2f922e7e1b5fd5f445631076c569f49b645",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReloadButton: modelEntry({
      text: "Recargar",
      sourceHash: "bdc090ec61e3fcfc65f469951dfe00f3f2ecfc6003c44deac8e05b7237092de6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Reload: modelEntry({
      text: "Recargue la página para continuar.",
      sourceHash: "8c5347ff5998ec713a745367c862623a25b5cd3eaa1fbe6492538a4d841fd592",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ChooseAgain: modelEntry({
      text: "El archivo se ha movido o modificado; elígelo de nuevo.",
      sourceHash: "9ff713dc58886b795b6503d0ef0566e361bcdd87abb4c61a751c352f6b35eb6b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    TooManyTitle: modelEntry({
      text: "Demasiadas solicitudes a la vez",
      sourceHash: "1459645d3c5e38ba7c9c2763a833c5ed28a7784c3f72cfcf089a675702290ffb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Wait: modelEntry({
      text: "Espera unos segundos e inténtalo de nuevo.",
      sourceHash: "755da66189be18bc06ad68bd865236b1e1add1561df4ecb36a95b74fc23ac64d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnreadableTitle: modelEntry({
      text: "No se pudo leer la respuesta del servidor",
      sourceHash: "fe42bd349745badedfbd5a2c21922b981bfe4b3e45e9ed0fa7f547aa77426c92",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReloadRetry: modelEntry({
      text: "Recarga la página e inténtalo de nuevo.",
      sourceHash: "f42b0357cd3860b4238b940bc1aae62b038d8b8ba2a4595d2835c8407901db6d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ValueRefused: modelEntry({
      text: "No se aceptó un valor. Revísalo e inténtalo de nuevo.",
      sourceHash: "b0a1033036c2e71d02ec778acdfd8f633852a3677124c3a9674f0ea0e2b00327",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldRefused: modelEntry({
      text: "No se aceptó {$label}. Revísalo e inténtalo de nuevo.",
      sourceHash: "b891448ad655ac6dfade59b5c0ad0ad2ff1e05120276d357ea43eec3505a03c5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SeveralProblems: modelEntry({
      text: "{$count} elementos necesitan revisión antes de poder guardarse.",
      sourceHash: "c596c13d3443bd9042cbc4bd27e93dae7572d302e7655b030a0477b5c7989930",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Reference: modelEntry({
      text: "Referencia {$id}",
      sourceHash: "709a7097e7b2b4d9edde86364da8c3ca0681807f4f8d0d6aa3fec091ac9d3525",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: { count: ({ value }) => String(value) }
} satisfies Book<typeof FailureText>
