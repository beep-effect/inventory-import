---
type: History
title: "Step 7: Review and number entry in Chromium"
description: What the messy sample, the suggestion fallback and an edited item showed in Spanish and the development preview.
---

# Review and number entry in Chromium

On a fresh worktree-local D1 database, Dana opened `items_messy.csv` and chose Español. Review showed 200 rows. Its tabs read “Necesita una decisión 24”, “No se puede importar 21”, “Listo 155” and “Todos 200”. The primary action read “Importar 155, omitir 45”. Pressing “Sugerir correcciones” returned two names from descriptions and explained “No hay una clave de IA configurada, así que no se consultó al modelo.”

Changing the reader to en-XA redrew the same file, counts and suggestion response. The heading became “[Révíéw items_messy.csv ~~~]”. The response began “[Súggéstéd 2 ñámés” and explained “[Ñó ÁÍ kéý ís sét úp”. The filename and counts survived both language changes. Screenshots are in `.scratch/shots/locale-review-spanish.png` and `.scratch/shots/locale-review-en-XA.png`.

Back in Spanish, Dana confirmed 155 items and the result listed 45 left out. In Items she opened Brass Washer M6 (AAT-7076), entered `8,5` as its unit cost and `2,5` as its quantity, and pressed Save. Both strings stayed in their boxes. The messages read “Introduzca el costo unitario en dólares usando un punto decimal, por ejemplo 8.5. Use hasta cuatro decimales.” and “Introduzca la cantidad con dígitos enteros, por ejemplo 120 o 0.” See `.scratch/shots/locale-item-editor-spanish.png`. Changing the values to `8.5` and `120` closed the editor on Save. Reopening the item showed `8.5` and `120`.

The client build of the combined import records, Spanish catalogs and Review changes produced a 1,593.6 kB minified entry, 506.4 kB with gzip and 416.1 kB with Brotli quality 11. Step 1's temporary runtime import measured 1,444.8 kB minified, 455.7 kB with gzip and 378.9 kB with Brotli. These builds span intervening application changes, so the 37.2 kB Brotli difference includes more than the Review catalogs.

A second run of the same sample showed “200 filas leídas · “Internal Notes” no se importa (20 filas tienen un valor)”. Pressing the suggestion button directly in en-XA produced “[Súggéstéd 2 ñámés” and “[Ñó ÁÍ kéý ís sét úp” again.

The application navigation, step tabs, account menu and item editor labels were still in English. Grouped proposal counts, attribution, the “Why?” button and the explanation for a group with different final values now use the reader’s catalog. The sample's product names, field values and file headings were preserved as supplied.

With all 17 migrations applied to a fresh local database, Dana confirmed the sample in Spanish. The Result download returned 18,863 bytes. Its first line preserved the file’s original headings through `Internal Notes` and ended with `Fila,Por qué no se importó`. After taking back the import and reopening Review, the stock summary said “155 para importar” and the Confirm dialog offered “Mostrar Necesita una decisión 24”, “Mostrar No se puede importar 21” and “Mostrar Listo 155”.

## Final integrated run

Chromium 158.0.8127.107 opened the bundled sample on the worktree-local Alchemy stack. All 17 migrations had applied, and D1 contained zero drafts and zero Activity rows before Dana opened the file. The final Spanish Review showed the same counts and opened the column menu with “Ver columnas”. Its accessible names included “propuesto AWP-1853 (leído por una regla)”, “¿Por qué? true para Brass Label Roll” and “Dejar fuera Brass Label Roll”. The 390 px mobile view showed “Revise 2 uno por uno”. Switching to en-XA changed the control and attribution labels, including the mobile action, while preserving identifiers and literal boolean values. Screenshots are in `.scratch/shots/locale7-combined-*.png`. Exact accessible names are in `.scratch/integration/final-review-labels.json`.

Dana downloaded the Review CSV in each language before pressing Confirm. Both responses returned HTTP 200, and each Chromium download contained a UTF-8 BOM and 45 data rows. D1 stored both `ReviewDownload` facts for draft `4022b4f0-a873-47c4-8676-6e6173a01282`. The draft stayed open at revision 0 with zero items imported.

| Reader | First two CSV headings | Bytes | SHA-256 of saved bytes | Activity receipt |
| --- | --- | ---: | --- | --- |
| Spanish (`es`) | `Fila,Motivo` | 18,348 | `043cf72c8f1a19f1b6364c7f53c727b4e8122351f119325771830ed8fca06c89` | `508e33e5-4526-4200-805c-5ee1496474fe` |
| Development preview (`en-XA`) | `[Rów ~~],[Réásóñ ~~~]` | 20,172 | `15c762d247d8be7431d563d64f76053880113490480ad2782bb0cc6c7f769c9c` | `dc1db9df-e50c-45a9-b751-06f412d1efef` |

The stored facts matched both download hashes and reader locales. They recorded the same catalog edition, `2b7d9b776d665e2f1ce454f4f53e35dd8340422419da67bf2a65c8a2d1b1c8bc`. The CSV bytes and the read-only D1 extraction are in `.scratch/integration/`. Application navigation still uses English, and Review preserves source values and verbatim reader evidence.

The production client build of this final composition emitted a 1,599,417-byte minified entry. Vite reported 507.50 kB for its gzip size, and Brotli quality 11 measured 416,780 bytes from the emitted JavaScript file.

## Rerun in the closure worktree

Chromium 158.0.8127.107 opened the sample in a new browser context on the local Alchemy stack from `locale-foundations/final-review-and-closure`, based on `67e9f4f02`. A read-only D1 query before the upload found 17 migrations, no drafts, no Activity rows and no items.

Spanish Review said "200 filas leídas · 20 valores corregidos automáticamente" and "Importar 155, omitir 45". The boolean group said "Más respuestas", with actions for `true` and `false`. "Sugerir correcciones" returned two names and said that without an AI key the fixed rules answered. In en-XA the 390 px view showed "[Révíéw 2 óñé bý óñé ~~~~~~~]".

Before Confirm, both Review downloads returned HTTP 200 and D1 still showed an open draft at revision 0 and zero imported items. When Playwright held the Spanish request before sending it, the download button was disabled and read "Preparando el CSV…". Releasing the request completed the download. Both generated files had a BOM, 45 data rows and the same byte digests as in the earlier run. Read-only SQL matched the saved bytes to these Activity facts.

| Reader | Receipt | Catalog edition |
| --- | --- | --- |
| `es` | `0fd75128-b81d-4e4c-9ab3-606950761341` | `70d641d54d871be921a44a5156839f9e3f2ae6b47c6a0b76e61f1db2c46a7fe0` |
| `en-XA` | `85faca1e-1a62-4904-b95b-f40eb54c221f` | `70d641d54d871be921a44a5156839f9e3f2ae6b47c6a0b76e61f1db2c46a7fe0` |

Dana confirmed in Spanish. D1 stored 155 items and the Confirm language `es`. The Result page showed 155 imported and 45 left out. The 18,863-byte Result CSV ended its heading row with `Internal Notes,Fila,Por qué no se importó`. The saved bytes had SHA-256 `cb46f798b565fddd1d72a0179a1ce6cfe7ce8a86031a1b87d6aa4f28a6398389`, which matched receipt `e859275f-ed7a-44be-b3c0-9c6b9c7cd3e6`. Confirm and Result recorded server catalog edition `be56a9668e36aa1273add293f0af2023bbbdc0bf27415bf45b69ba97990e3851`.

In Items, Brass Washer M6 (AAT-7076) kept the refused strings `8,5` and `2,5` and showed the Spanish decimal-point and whole-digit instructions again. Reopening after Save showed `8.5` and `120`.

The sidebar, step tabs, account menu, and the Result and Items screens still used English. The loading skeleton also included the English word "loading" in its accessible name after an earlier hot reload. Review preserved the sample's file headings, product names, and values where it quoted the source. Screenshots are in `.scratch/shots/locale-final-*.png`. The saved CSVs and read-only D1 results are in the closure worktree's `.scratch/integration/`.

After the last wording changes, Dana reopened Review from Result. The one-row Spanish boolean action read "Seleccione para la fila marcada" and retained "Usar true para 1" and "Usar false para 1". Holding the table request made the loading grid available to inspect. It read "Filas del archivo, cargando" in Spanish and "[Róws óf thé fílé, lóádíñg ~~~~~~~~~]" in en-XA.

The loading message changed the shipped Review catalog edition to `8685200365de49a58d307273d6f486b7d1fa55496418a2f3494e1155557cfe1d`. Two more downloads verified that edition on the reopened draft. Both returned HTTP 200 and D1 kept the draft open at revision 2. The receipts each recorded 200 rows and matched the digests of the saved files. The reopened Review CSV includes rows already imported when it lists what would be left out of the next Confirm.

| Reader | Receipt | SHA-256 of saved bytes |
| --- | --- | --- |
| `es` | `ea19c26c-b070-493d-88af-8fc0e18e80c6` | `790eb6960aba66c380200bcb8adf73d58624bc87d53c62382dd1931cfeddf2ca` |
| `en-XA` | `b42df10f-0a31-4b2f-b234-e642a8c99093` | `f3aa85aa181d3a472a07d173e4f687624ee0df4cfbbfb704c398a712930aed1a` |

Dana left out row 175, Brass Label Roll, from the reopened Spanish Review. The live status announced "1 fila omitida". The Reason cell said "Ha omitido esta fila." in Spanish and "[Ýóú léft thís rów óút. ~~~~~~~~]" in en-XA. Undo restored the row to the 24 needing a decision. The browser captured the announcement and both versions of the Reason cell in `.scratch/shots/locale-final-*-out-reason.png` and `.scratch/shots/locale-final-es-announcement.png`.

## Final receipt and history check

The model update restarted the isolated Alchemy stack. Its new D1 database had all 17 migrations and zero drafts, Activity rows or items. Dana opened the sample again and left out Brass Label Roll (row 175). The Spanish live status read "1 fila omitida", and "Deshacer: 1 fila omitida" survived a full reload. After switching to en-XA, the same stored decision's control read "[Úñdó: [1 rów léft óút ~~~~~] ~~~]". Spanish Undo restored the 24th undecided row. "Rehacer: 1 fila omitida" survived another reload, and pressing it left the row out again.

The Review download now includes the same reader-aware omission reason as the grid. Both downloads returned HTTP 200 and contained 45 data rows. Row 175 said "Ha omitido esta fila." in Spanish and "[Ýóú léft thís rów óút. ~~~~~~~~]" in en-XA. Both files preserved the product name Brass Label Roll. Read-only SQL confirmed an open draft at revision 0, zero imported items and the final Review catalog edition `3be15d519b68ff8f27591a7beafcf9c508a7d0bceda70f04e86b29d7abb01a90` on both receipts.

| Reader | Bytes | Receipt | SHA-256 of saved bytes |
| --- | ---: | --- | --- |
| `es` | 18,317 | `13062e65-60a5-4c42-9392-e3624479dc3b` | `65087c0f21dd369be897c0321af443e708641008396b0221b3098a20c328818b` |
| `en-XA` | 20,137 | `22e00d8d-c0a7-482b-94db-4bca77dcf210` | `c62e24613ebf256acb3b41f766fceb074e4a3ec8408737a7dc84af2213f806d6` |

The closure worktree's `.scratch/integration/` holds the two `final-typed-review-*.csv` files and the `typed-history-d1-*.json` queries. The `.scratch/shots/locale-final-*-typed-*.png` screenshots capture the controls.
