/**
 * The facts behind a refusal or an outcome discovered while writing an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"
import { englishWords } from "./RowReason.catalog.ts"
import { ReviewFailure } from "./values/ReviewFailure.value.ts"

const Detail = S.TaggedUnion({
  More: { count: S.Natural }
}).pipe($I.annotate("Detail", { description: "The number of other items a review message names after the first." }))
/**
 * Phrases for the other items a review failure counts after the one it names.
 *
 * @category constants
 */
export const details = {
  cases: Detail,
  en: {
    More: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{ and 1 other}}\n* {{ and {$count} others}}"
  },
  es: {
    More: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{ y 1 más}}\n* {{ y {$count} más}}",
      sourceHash: "f233b6e4c72e0d037bbb1afdaa30e60d97ba2ae63f4b9fd8c4528f9dcddc4d0c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Detail>

/**
 * Localized messages for refused review actions and write outcomes.
 *
 * @category constants
 */
export const reviewFailures = {
  cases: ReviewFailure,
  en: {
    MissingImport: "No import with that id in your organization.",
    MissingColumn: "{$fileName} has no column at that position.",
    AlreadyImported: "{$fileName} was already imported. Nothing was written a second time.",
    MissingUpload:
      "This upload is no longer on the server: it was cancelled or left unfinished. Choose the file again.",
    MovedDownload: "Open the current result and download its rows again.",
    MovedReviewDownload: "Open the current review and download its rows again.",
    MovedConfirm:
      "Someone else changed this import while you were reviewing it. Nothing was imported: look at what changed, then confirm again.",
    BusyDraft:
      "This import kept being changed (in another tab or by someone else) while your request was worked out, so nothing was written. Try again in a moment.",
    Retry: "Try again in a moment.",
    StillWriting:
      "The items of {$fileName} are still being written, so nothing was taken back. Take it back again in a moment.",
    StillWritingDownload: "The items of {$fileName} are still being written. Download the rows again in a moment.",
    StillTakingBack: "This import is still being taken back. Reopen it once that finishes.",
    MovedTakeBack:
      "{$fileName} changed since your screen read it, so nothing was taken back. Look at it again, then take it back.",
    MovedRemove:
      "{$fileName} changed since your screen read it, so nothing was removed. Look at it again, then remove it.",
    KeptDuringTakeBack: "This import is still being taken back. Remove it once that finishes.",
    KeptOpen: "{$fileName} has items in the system, so it stays with them. Nothing was removed.",
    KeptNothingImported:
      "{$fileName} was confirmed, so it stays with its result, even though its last confirm imported nothing. Nothing was removed.",
    KeptConfirmed: "{$fileName} was confirmed, so it stays with the items and results it wrote. Nothing was removed.",
    ChangedItem:
      "{$sku} ({$name}) changed since this review, so nothing was changed. Look at it again before you confirm.",
    ChangedCompared:
      "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at {$sku} ({$name}){$others} before you confirm.",
    ChangedReplacement:
      "An item this import would replace changed since this review, so nothing was changed. Look again at {$sku} ({$name}){$others} before you confirm.",
    StoredSince:
      "Another import stored {$sku} ({$name}){$others} since this review, so nothing was imported. Look at it again before you confirm.",
    ChangedStored:
      "The review of this file now comes out differently from what your screen shows, so nothing was imported. Look at it again before you confirm.",
    AsWritten: "{$text}",
    AlreadyStoredAtWrite: "This SKU is already there. It is skipped, not changed.",
    ChangedAfterConfirm: "{$sku} changed after you confirmed",
    KeptChangedSince: "{$sku} had changed since, so it was kept"
  },
  es: {
    MissingImport: modelEntry({
      text: "No hay ninguna importación con ese id en tu organización.",
      sourceHash: "b0d365706dce7f60d9690cea669e28baecdc006b1282e214658282fefab6b1c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MissingColumn: modelEntry({
      text: "{$fileName} no tiene ninguna columna en esa posición.",
      sourceHash: "5ceea2eb431d8f0c091bb296b3842bcbff8b6050040fb4cf0ae74ba1dc60d0ad",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AlreadyImported: modelEntry({
      text: "{$fileName} ya se importó. No se escribió nada una segunda vez.",
      sourceHash: "be3edf198c0104dab7e5bcfcc3ea235e6b4205e42e147e3e7cc486c3508f1120",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MissingUpload: modelEntry({
      text: "Esta carga ya no está en el servidor: se canceló o quedó sin terminar. Vuelve a elegir el archivo.",
      sourceHash: "f57487f5e606fa3ee3e84d0a7a14138d199d0328b815507ecb1b310cd4aaae79",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MovedConfirm: modelEntry({
      text: "Otra persona cambió esta importación mientras la revisabas. No se importó nada: revisa qué cambió y confirma de nuevo.",
      sourceHash: "7a15dcb5a59a0e58a770dcbf2ed40321230d7ba181b68e5103b533f89ffefb67",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    BusyDraft: modelEntry({
      text: "Esta importación siguió cambiando (en otra pestaña o por otra persona) mientras se calculaba tu solicitud, así que no se escribió nada. Inténtalo de nuevo en un momento.",
      sourceHash: "39f44acf6ddf86a73259271c05bc28bd6c676ef2f580e5d832ef03126c9c43fb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Inténtalo de nuevo en un momento.",
      sourceHash: "29cc3339fce99f054137a5a5565070e99f580ebb61786230eb42d109383eb685",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    StillWriting: modelEntry({
      text: "Los artículos de {$fileName} todavía se están escribiendo, así que no se retiró nada. Vuelve a intentar retirarlo en un momento.",
      sourceHash: "f89d47aaefc7daffde53ea610827607357c97dba6f4b6cf0ea1d8ee5fac8e5e6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    StillWritingDownload: modelEntry({
      text: "Los artículos de {$fileName} todavía se están escribiendo. Vuelve a descargar las filas en un momento.",
      sourceHash: "67a40041d9d0ef4622056df9c4cc663ea780baed93a4cccd808e179ede44afb6",
      model: "anthropic/claude-opus-5-6",
      on: "2026-12-25",
      reviewed: false
    }),
    StillTakingBack: modelEntry({
      text: "Esta importación todavía se está retirando. Vuelve a abrirla cuando termine.",
      sourceHash: "d8363fc813ddc503ab9aeb46c143e032661c69469eda4e23677c35ad25b4ebe5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MovedTakeBack: modelEntry({
      text: "{$fileName} cambió desde que lo leyó su pantalla, así que no se devolvió nada. Vuelva a revisarlo y luego devuélvalo.",
      sourceHash: "e7c6872a135847cdfba55dc58fcf6a8ad5c581ac8d59b1f2a0f4d8b77bc7e257",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MovedRemove: modelEntry({
      text: "{$fileName} cambió desde que lo leyó su pantalla, así que no se eliminó nada. Vuelva a revisarlo y luego elimínelo.",
      sourceHash: "c70d444bf240494680edf4c4737bdb8ebbf9e85f3c84b69c836a7a551ff05e2c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeptDuringTakeBack: modelEntry({
      text: "Esta importación todavía se está retirando. Elimínala cuando termine.",
      sourceHash: "6b124092f0139b4cd33c1ee20c4998773a0cca3fdebdc5090fdd6b7f980325e5",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-23",
      reviewed: false
    }),
    KeptOpen: modelEntry({
      text: "{$fileName} tiene artículos en el sistema, así que se queda con ellos. No se eliminó nada.",
      sourceHash: "c08b4e6732c89d0af88d065c3c2837ac2fae13b7f68ba7320a572c2d9b88fc0b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeptNothingImported: modelEntry({
      text: "{$fileName} fue confirmado, así que se queda con su resultado, aunque su última confirmación no importó nada. No se eliminó nada.",
      sourceHash: "53cd3bb99fc2c6b8add792853d6c383e794a39a55006f8323245bab55d30cc4b",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    KeptConfirmed: modelEntry({
      text: "{$fileName} fue confirmado, así que se queda con los artículos y resultados que escribió. No se eliminó nada.",
      sourceHash: "c6cea2f4a80e439d2cb1b6269356258f655d1f42e1ef47ca7cee0831ab488c60",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ChangedItem: modelEntry({
      text: "{$sku} ({$name}) cambió desde esta revisión, así que no se cambió nada. Vuelva a revisarlo antes de confirmar.",
      sourceHash: "6f5ef144b1a7776e1093af477560ef0e56913f398daaff70dca2784f14cd54ec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ChangedCompared: modelEntry({
      text: "Un artículo que esta importación reemplazaría, o con el que se compara, cambió desde esta revisión, así que no se cambió nada. Vuelva a revisar {$sku} ({$name}){$others} antes de confirmar.",
      sourceHash: "8af4bbfc5763a3fb05d03b4c8d3dfe97d5f811f39c56c629e81c9122437f864d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ChangedReplacement: modelEntry({
      text: "Un artículo que esta importación reemplazaría cambió desde esta revisión, así que no se cambió nada. Vuelva a revisar {$sku} ({$name}){$others} antes de confirmar.",
      sourceHash: "cfddc8e356cf0952e21cb4121918f8f816168024a8a5bdf4198064a7ec316cf5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    StoredSince: modelEntry({
      text: "Otra importación guardó {$sku} ({$name}){$others} desde esta revisión, así que no se importó nada. Vuelva a revisarla antes de confirmar.",
      sourceHash: "46213a0262638a007f9b6462c490ea7c20faf425689694e3b6703afb6c3f72fe",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    ChangedStored: modelEntry({
      text: "La revisión de este archivo da ahora un resultado distinto del que muestra su pantalla, así que no se importó nada. Vuelva a revisarla antes de confirmar.",
      sourceHash: "7af6e219d1bd878537cbfc321dbc181f34eb8c478a64b15a7d074dc37b3d5aa4",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    AsWritten: modelEntry({
      text: "{$text}",
      sourceHash: "1c44a432614a750a42d55a8f0b8403d810c66207e5ece6e28cc1f6b03dbec397",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AlreadyStoredAtWrite: modelEntry({
      text: "Este SKU ya existe. Se omite, no se cambia.",
      sourceHash: "01c3dd1973575553a50a2ce7cb85b19f97372ead140b0fd6fa25216b8a736c53",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ChangedAfterConfirm: modelEntry({
      text: "{$sku} cambió después de que confirmó.",
      sourceHash: "79bb078310511e2a9e0811c80d1659bbe6f5595700c28117d07fc238809c3d2a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeptChangedSince: modelEntry({
      text: "{$sku} había cambiado desde entonces, así que se mantuvo.",
      sourceHash: "460efec9820aaa9c72e907cf7ef3bf4cbcaf25a391ba27f6ab462fbe82aea201",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MovedDownload: modelEntry({
      text: "Abre el resultado actual y vuelve a descargar sus filas.",
      sourceHash: "d32f13f97132538119793ad160f2444a90df764726c6c8e728481ebb91170865",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MovedReviewDownload: modelEntry({
      text: "Abra la revisión actual y vuelva a descargar sus filas.",
      sourceHash: "d37cface65e643feec734e236d0aec57c133f7ec6daa9fd3625080adfdb03fea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    others: ({ value, say }) => (value === 0 ? "" : say(Detail.cases.More.make({ count: value }), details))
  }
} satisfies Book<typeof ReviewFailure>
/**
 * The failure said on the English review and at a legacy storage boundary.
 *
 * @category formatting
 */
export const englishFailure = englishWords.say(reviewFailures)

/**
 * The catalogs used when rendering this case and its nested parameters.
 *
 * @category constants
 */
export const reviewFailureBooks = { reviewFailures, details }
