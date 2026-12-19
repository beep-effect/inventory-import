/**
 * Words for the applications this account has authorized.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * What the connected apps list says
 *
 * @see {@link ConnectedAppsCopy.Encoded} for the permission details and revocation messages
 * @category models
 */
export const ConnectedAppsCopy = S.TaggedUnion({
  Title: {},
  Loading: {},
  Empty: {},
  LoadFailed: {},
  Retry: {},
  Workspace: { name: S.String.annotateKey({ description: "The workspace covered by this grant" }) },
  Permissions: { scopes: S.String.annotateKey({ description: "The list of permissions granted to the app" }) },
  Remove: {},
  Removing: {},
  Confirm: { app: S.String.annotateKey({ description: "The app whose access would be revoked" }) },
  Consequence: {},
  Cancel: {},
  Removed: {},
  RemoveFailed: {}
}).pipe($I.annotate("ConnectedAppsCopy", { description: "What the connected apps list says" }))

export type ConnectedAppsCopy = typeof ConnectedAppsCopy.Type

export declare namespace ConnectedAppsCopy {
  /**
   * The permission details and revocation messages.
   *
   * @see {@link ConnectedAppsCopy} for the schema that checks the permission details and revocation messages
   * @category models
   */
  export type Encoded = ConnectedAppsCopy
}

/** The connected apps list's sentences and their parameters from {@link ConnectedAppsCopy}. @category constants */
export const connectedAppsBook = {
  cases: ConnectedAppsCopy,
  en: {
    Title: "Connected apps",
    Loading: "Loading connected apps…",
    Empty: "No apps have access to this account.",
    LoadFailed: "Connected apps could not be loaded. Try again.",
    Retry: "Try again",
    Workspace: "Workspace: {$name}",
    Permissions: "Permissions: {$scopes}",
    Remove: "Revoke access",
    Removing: "Revoking access…",
    Confirm: "Revoke access for {$app}?",
    Consequence: "This removes the selected permission grant. The app will need your permission to use it again.",
    Cancel: "Cancel",
    Removed: "Access revoked.",
    RemoveFailed: "Access could not be revoked. Try again."
  },
  es: {
    Title: modelEntry({
      text: "Aplicaciones conectadas",
      sourceHash: "c023d120dd17bd620b5eec0f3e322f28243ca9b144ff678d38d0f6056a9d028e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Loading: modelEntry({
      text: "Cargando aplicaciones conectadas…",
      sourceHash: "cd7a7120bad25bb85f12ae39886d92e88ffd5d8cb04a0c5692e59b110691e34b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "Ninguna aplicación tiene acceso a esta cuenta.",
      sourceHash: "4caad246401c3ef342aacafd31e3e468026cf978c8cffb86a3d2edb6a7e3b64f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    LoadFailed: modelEntry({
      text: "No se pudieron cargar las aplicaciones conectadas. Inténtelo de nuevo.",
      sourceHash: "712e165305e989705b58c549752388f26e632647de0569fb467eca826213c0e9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Inténtelo de nuevo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Workspace: modelEntry({
      text: "Espacio de trabajo: {$name}",
      sourceHash: "66cc45ac1ea272f95c886c91de4f31c927ee32dac6421f1901a03fd39bd4bdf8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Permissions: modelEntry({
      text: "Permisos: {$scopes}",
      sourceHash: "5b745bf13717f601557c1441f12e079f3ed591c34ce6298b8b87c47c73297597",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Remove: modelEntry({
      text: "Revocar acceso",
      sourceHash: "ab292ddb87d6ffacdf9d9de6f78f8e24993a7836f4705d021278af71d27a444a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Removing: modelEntry({
      text: "Revocando acceso…",
      sourceHash: "2d3787b0fdaca59f1adf0cc9c30ad926016f2136613a0b724c106df2a069c60c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Confirm: modelEntry({
      text: "¿Desea revocar el acceso de {$app}?",
      sourceHash: "06eb613400e0b2b1c58e9544dd4a572f999d03b55296fb59ab91b733d3ba9d01",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Consequence: modelEntry({
      text: "Esta acción elimina la concesión de permiso seleccionada. La aplicación necesitará su permiso para volver a usarla.",
      sourceHash: "ef3286b5d34b40959cf39111faafafe1fc1019bf1372feb314aa0f7c082f4868",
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
    Removed: modelEntry({
      text: "Acceso revocado.",
      sourceHash: "b474f6949f13209b0058123ca7f5c5f2bdd4d8c0755fbd6e38828de99c6bf28c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    RemoveFailed: modelEntry({
      text: "No se pudo revocar el acceso. Vuelva a intentarlo.",
      sourceHash: "2c0f981d542cbe6e3563f7ce7eb05de76f85d9fb6d10aaf97aa1bd710a7d3500",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ConnectedAppsCopy>
