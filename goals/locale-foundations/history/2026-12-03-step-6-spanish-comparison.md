---
type: History
title: "Spanish in the 43 import Review row reasons"
description: "English, the configured model's Spanish and General Translation's Spanish for every row-reason case."
date: 2026-12-03
---

# Spanish in the 43 import Review row reasons

The inventory model and General Translation each translated the same 43 English messages in the Review row-reason catalog. Both returned all 43. All 86 Spanish messages parsed as MessageFormat 2 and retained their English variables. The providers returned identical wording on 7 rows. The other 36 differ in vocabulary, register or phrasing. This is a comparison of the catalog messages before a row supplies its values.

| Case | English | Inventory model | General Translation |
| --- | --- | --- | --- |
| NoColumn | The file has no column for {$field}. | El archivo no tiene una columna para {$field}. | El archivo no tiene ninguna columna para {$field}. |
| Missing | {$field} is empty. | {$field} está vacío. | {$field} está vacío. |
| DiscontinuedImplicit | Discontinued on {$date}, yet Active is empty, which means true. A discontinued item is not active. | Descatalogado el {$date}, pero Active está vacío, lo que significa verdadero. Un artículo descatalogado no está activo. | Descatalogado el {$date}, pero Activo está vacío, lo que equivale a verdadero. Un artículo descatalogado no está activo. |
| DiscontinuedActive | Discontinued on {$date}, yet Active is true. A discontinued item is not active. | Descatalogado el {$date}, pero Active es verdadero. Un artículo descatalogado no está activo. | Descatalogado el {$date}, pero Activo es verdadero. Un artículo descatalogado no está activo. |
| Spaces | {$field} {$cell} has spaces around it. | {$field} {$cell} tiene espacios alrededor. | {$field} {$cell} tiene espacios al principio o al final. |
| InvalidSku | SKU {$cell} is not three capital letters, a hyphen and four digits, like BLT-0042. | El SKU {$cell} no tiene tres letras mayúsculas, un guion y cuatro dígitos, como BLT-0042. | El SKU {$cell} no consta de tres letras mayúsculas, un guion y cuatro dígitos, como BLT-0042. |
| LongName | Name is {$length} characters long. A name has at most {$maximum}. | El nombre tiene {$length} caracteres. Un nombre puede tener como máximo {$maximum}. | El nombre tiene {$length} caracteres. Un nombre puede tener como máximo {$maximum}. |
| InvalidCategory | Category {$cell} is not one of the {$count :integer useGrouping=never} categories. | La categoría {$cell} no es una de las {$count :integer useGrouping=never} categorías. | La categoría {$cell} no es una de las {$count :integer useGrouping=never} categorías. |
| InvalidUnit | Unit of measure {$cell} is not one of {$units}. | La unidad de medida {$cell} no es una de {$units}. | La unidad de medida {$cell} no es una de las siguientes: {$units}. |
| NegativeCost | Unit cost {$cell} is below zero. A cost is 0 or more. | El costo unitario {$cell} es menor que cero. El costo debe ser 0 o más. | El coste unitario {$cell} es inferior a cero. Un coste debe ser igual o superior a 0. |
| CostPrecision | Unit cost {$cell} has more than 4 decimals. | El costo unitario {$cell} tiene más de 4 decimales. | El coste unitario {$cell} tiene más de 4 decimales. |
| InvalidCost | Unit cost {$cell} is not an amount in dollars written as digits. | El costo unitario {$cell} no es un importe en dólares escrito con cifras. | El coste unitario {$cell} no es un importe en dólares escrito en cifras. |
| FractionalCount | {$field} {$cell} is not a whole number. | {$field} {$cell} no es un número entero. | {$field} {$cell} no es un número entero. |
| NegativeCount | {$field} {$cell} is below zero. | {$field} {$cell} es menor que cero. | {$field} {$cell} es inferior a cero. |
| InvalidCount | {$field} {$cell} is not a whole number written as digits. | {$field} {$cell} no es un número entero escrito con cifras. | {$field} {$cell} no es un número entero escrito en cifras. |
| InvalidBoolean | {$field} {$cell} is not true or false. | {$field} {$cell} no es verdadero ni falso. | {$field} {$cell} no es true ni false. |
| InvalidTags | Tags {$cell} are not lower case, each once. | Las etiquetas {$cell} no están en minúsculas o cada una debe aparecer una sola vez. | Las etiquetas {$cell} no están en minúsculas o contienen duplicados. |
| ImpossibleDay | {$field} {$cell} is not a day on the calendar. | {$field} {$cell} no es un día del calendario. | {$field} {$cell} no es una fecha válida del calendario. |
| ShortYear | {$field} “{$raw}” has a two-digit year; type it as year-month-day. | {$field} “{$raw}” tiene un año de dos dígitos; escríbalo como año-mes-día. | {$field} «{$raw}» tiene un año de dos dígitos; escríbelo en formato año-mes-día. |
| InvalidDay | {$field} {$cell} is not written as year-month-day. | {$field} {$cell} no está escrito como año-mes-día. | {$field} {$cell} no está en formato año-mes-día. |
| UnreadableDimensions | Dimensions cannot be read: the cell is cut off or is not length, width, height and unit. | No se pueden leer las dimensiones: la celda está cortada o no contiene largo, ancho, alto y unidad. | No se pueden leer las dimensiones: la celda está truncada o no contiene longitud, anchura, altura y unidad. |
| MissingMeasurements | Dimensions has no {$missing}. Give all three measurements together, or none. | Dimensiones no tiene {$missing}. Indique las tres medidas juntas, o ninguna. | Falta {$missing} en Dimensiones. Indica las tres medidas juntas o ninguna. |
| NonpositiveMeasurement | Dimensions has a measurement that is not above zero. | Dimensiones tiene una medida que no es mayor que cero. | Dimensiones contiene una medida que no es superior a cero. |
| InvalidDimensionUnit | Dimensions has the unit {$cell}, not cm or in. | Dimensiones tiene la unidad {$cell}, no cm ni in. | Dimensiones tiene la unidad {$cell}, en lugar de cm o in. |
| UnreadableVendors | Vendors cannot be read: the cell is cut off or is not a list of vendors. | No se pueden leer los proveedores: la celda está cortada o no es una lista de proveedores. | No se pueden leer los proveedores: la celda está truncada o no es una lista de proveedores. |
| TooManyVendors | Vendors lists {$count :integer useGrouping=never} vendors. An item has at most 3. | Proveedores enumera {$count :integer useGrouping=never} proveedores. Un artículo tiene como máximo 3. | Proveedores incluye {$count :integer useGrouping=never} proveedores. Un artículo puede tener como máximo 3. |
| VendorNameMissing | Vendor {$position} has no name. | El proveedor {$position} no tiene nombre. | El proveedor {$position} no tiene nombre. |
| VendorCostMissing | Vendor {$position} ({$name}) has no unit cost. | El proveedor {$position} ({$name}) no tiene costo unitario. | El proveedor {$position} ({$name}) no tiene coste unitario. |
| VendorCostInvalid | Vendor {$position} ({$name}) has the unit cost {$written}, not 0 or more with up to 4 decimals. | El proveedor {$position} ({$name}) tiene el costo unitario {$written}, que no es 0 o mayor con hasta 4 decimales. | El proveedor {$position} ({$name}) tiene un coste unitario de {$written}, que no es un valor igual o superior a 0 con un máximo de 4 decimales. |
| VendorLeadInvalid | Vendor {$position} ({$name}) has the lead time {$days}, not a whole number of days. | El proveedor {$position} ({$name}) tiene el plazo de entrega {$days}, que no es un número entero de días. | El proveedor {$position} ({$name}) tiene un plazo de entrega de {$days}, que no es un número entero de días. |
| VendorLeadTooLong | Vendors: Vendor {$position} ({$name}) has the lead time {$days} days. A lead time is at most {$maximum} days. | Proveedores: el proveedor {$position} ({$name}) tiene un plazo de entrega de {$days} días. Un plazo de entrega puede ser de como máximo {$maximum} días. | Proveedores: El proveedor {$position} ({$name}) tiene un plazo de entrega de {$days} días. El plazo de entrega máximo es de {$maximum} días. |
| PreferredVendors | {$names} An item has at most one. | {$names} Un artículo puede tener como máximo uno. | {$names} Un artículo puede tener como máximo uno. |
| SkuInUse | SKU {$sku} is already there: an item your organization has uses it. | El SKU {$sku} ya existe: un artículo de su organización lo utiliza. | El SKU {$sku} ya existe: lo utiliza un artículo de tu organización. |
| CopyOfRows | This row is a copy of row {$rivals}. | Esta fila es una copia de la fila {$rivals}. | Esta fila es una copia de la fila {$rivals}. |
| ClashingRows | SKU {$sku} is also on row {$rivals} with different values. Keep one row, or leave one out. | El SKU {$sku} también aparece en la fila {$rivals} con valores diferentes. Conserve una fila o excluya una. | El SKU {$sku} también aparece en la fila {$rivals} con valores diferentes. Conserva una fila u omite una. |
| StoredDiffers | SKU {$sku} is already there with other values: {$differences}. Keep the stored item, or replace it with this row. | El SKU {$sku} ya existe con otros valores: {$differences}. Conserve el artículo guardado o reemplácelo con esta fila. | El SKU {$sku} ya existe con otros valores: {$differences}. Conserva el artículo guardado o sustitúyelo por esta fila. |
| LeftOut | You left this row out. | Usted excluyó esta fila. | Has omitido esta fila. |
| KeptCopy | This row is a copy of row {$kept}, which was kept. It is left out. | Esta fila es una copia de la fila {$kept}, que se conservó. Se excluye. | Esta fila es una copia de la fila {$kept}, que se ha conservado. Se omite. |
| KeptClash | SKU {$sku} is also on row {$kept} with different values. Row {$kept} was kept, so this row is left out. | El SKU {$sku} también aparece en la fila {$kept} con valores diferentes. Como se conservó la fila {$kept}, esta fila se excluye. | El SKU {$sku} también aparece en la fila {$kept} con valores diferentes. Se ha conservado la fila {$kept}, por lo que se omite esta fila. |
| PreviouslyImported | This row was imported from this file earlier. | Esta fila se importó antes desde este archivo. | Esta fila ya se importó anteriormente desde este archivo. |
| KeptStored | SKU {$sku} is already there with other values. You kept the stored item. | El SKU {$sku} ya existe con otros valores. Usted conservó el artículo guardado. | El SKU {$sku} ya existe con otros valores. Has conservado el artículo guardado. |
| AlreadyThere | SKU {$sku} is already there. It is skipped, not changed. | La referencia SKU {$sku} ya existe. Se omite, no se modifica. | El SKU {$sku} ya existe. Se omite, sin modificarlo. |
| UnreadableValue | A value could not be read. | No se pudo leer un valor. | No se ha podido leer un valor. |

## What a reader would notice

- On `InvalidBoolean`, General Translation preserves the file values `true` and `false`. The inventory model translates them to *verdadero* and *falso*. A person correcting the file needs the accepted spellings.
- On `DiscontinuedImplicit`, the inventory model keeps the English field name *Active*. General Translation writes *Activo*. Whether the heading appears in a Spanish view or an English source file matters here.
- On `SkuInUse` and `LeftOut`, the inventory model addresses the person formally (*su*, *usted*). General Translation uses *tu* and *has*. For `CostPrecision`, one uses *costo* and the other *coste*.

## How the comparison ran

The checked-in fill command asked the inventory application's configured OpenRouter model for Spanish. All 297 catalog entries in that run record `anthropic/claude-haiku-5.5`, their English source hash, the date and an unreviewed status. A second invocation with no key changed no files. The comparison sent General Translation's runtime API 43 ICU patterns with inventory-review context and case names. A local converter restored each original MessageFormat expression by its numbered placeholder and checked for a missing, duplicated or unknown placeholder. Neither provider received source snippets. The ontology supplied no approved Spanish term pairs at the time of the run.

## Decision and correction

Benjamin [chose the inventory model](../../../decisions/2026-12-03-the-inventory-model-fills-spanish-catalogs.md) and asked that boolean guidance preserve the accepted spellings before shipping. The table above records the original comparison. The fill command now rejects translations that drop a literal `true` or `false` from their English text. The model regenerated the five affected entries. The corrected `InvalidBoolean` message reads `{$field} {$cell} no es true o false.` A second run found every Spanish entry current.

After integrating the stored import catalogs, the same command filled 52 missing or stale Spanish entries across four files. These include the two generated CSV headings and the Activity actions and details. On the next run, with no key supplied, the command reported “Spanish is current. No files changed.”

Codex revised the model drafts for `DayFirst`, `MonthFirst` and `Outlived` after code review. The two date messages share the modal verb already supplied by the date count. Both recovery messages describe one reopened import and identify the unsent decisions. Their entries retain the original provider, generation date and English source hash. The edited wording still awaits human review.

During fill, the CLI reads catalog declarations as data. It checks each catalog again when publishing and installs the generated file only if the destination is vacant. Every replaced catalog keeps its original in a private sibling directory named in the command output. If an editor still has the old file open, its save can be recovered there. When a later file fails, earlier complete files stay installed. Reconcile the named originals with the live files before removing those directories, then rerun the fill to process any missing or stale messages.
