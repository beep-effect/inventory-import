---
type: Standard
title: A reader’s language and time zone
description: How to carry a message case, word it for a reader, preserve what an import recorded and fill Spanish catalogs.
tags: [locale, messages, review]
status: draft
reach: kit
---

# A reader’s language and time zone

When two people open the same import in different languages, they should see the same decisions and file values. Each reads the explanation in their own language. The [locale foundations goal](../../goals/locale-foundations/SPEC.md) records the acceptance tests.

## Writing a message

Declare the reasons an operation can return as Effect Schema cases. Put the changing facts on each case. A missing SKU needs a different case from an unrecognized boolean. The boolean case carries the field and the spelling found in the file, so the person can locate and correct it.

Give each case an English MessageFormat 2 entry. Declare the book with `satisfies Book<typeof Cases>` so a renamed or forgotten case fails the type check. Put variable names, plural branches and word order in the message. Keep schema descriptions, diagnostics, repository documentation and terminal commands in English. [Catalog decisions](../../explorations/i18n/decisions/2026-12-03-catalogs-are-messageformat-2.md)

A reader comes with a language and a time zone. Resolve the language from the person’s setting, then the organization’s default, then the request’s accepted languages. Use the person’s saved zone or the browser’s zone. Pass that reader’s `Words` and `Formatters` to the code that draws a screen, explains a refusal or issues a download. A Spanish entry for Mexico can fall back to Spanish and then to English. The preview language `en-XA` derives its text from English and leaves message arguments available for inspection. [Reader precedence](../../explorations/i18n/decisions/2026-12-03-person-then-organization-then-browser.md)

Format counts, dates and exact decimal amounts with the reader’s formatters. Give money its currency and carry the formatted amount into the message as text. A file keeps its own reading rules. Preserve identifiers, file headings, raw cells and accepted spellings such as `true` and `false`. In the item editor, a cost of eight and a half is entered as `8.5`. If the person types `8,5`, keep their text and explain the decimal point beside the cost field. Quantity takes whole digits. [Item editor decision](../../decisions/2026-12-03-spanish-item-editor-keeps-current-number-input.md)

## Reading a record again

Send a typed case and its parameters across the wire. Persist the facts needed to explain a new outcome, change or Activity entry. Use an explicit storage format to distinguish a recorded case from historical prose. Display historical prose verbatim in every language, including en-XA. This also applies when the saved text resembles JSON. Keep a stable action code for callers that filter Activity by what happened. For a new Review action, carry the message case and its bounded count or value into the saved undo step. The reader can then switch languages or reload and still hear the action in that language. For an older step with only a label, display the label as saved.

Record the reader’s language and the catalog edition at Confirm and when issuing a download. Before Confirm, the Review CSV includes choices still on screen. The browser records the displayed language, catalog edition, the import's change and the digest of the bytes it saves. After Confirm, the server issues the Result CSV from stored outcomes and records the digest. Use the same command ID for a retry so the download leaves one receipt. [Storage decision](../../explorations/i18n/decisions/2026-12-03-stored-text-is-a-case-worded-at-read.md)

## Filling Spanish

Run `bun run beep i18n fill --locale es` after changing the English. It forwards to `bun run beep app i18n fill --locale es`, so either form does the same work. The inventory model fills missing and stale entries. When there is something to fill, the command reads the model’s key from `OPENROUTER_API_KEY`: set it to the key’s `op://` reference and start the command through `op run --`. The command checks each translation against the English variables, formatter options, plural branches and markup. Within a branch, the Spanish text can move a placeholder to suit the sentence. Keep accepted file values in the branch that explains them and use the approved Spanish terms. Every generated entry records its English source hash, the responding model, the date and its review state. A Spanish reviewer can mark an entry reviewed after reading it. A second fill against the same English should leave the files unchanged. A book whose words are only ever said in English, such as the automatic mail, says `englishOnly: true`, and the fill passes over it. A test reads every catalog the way the fill does, so a book it cannot read fails before anyone runs it. [Translation provenance](../../explorations/i18n/decisions/2026-12-03-every-entry-records-how-it-was-made.md)

When fill updates a file, it reports where it kept the original. If an editor saves while fill is writing, compare the live catalog with that saved original before removing the recovery directory. If a batch stops, earlier files can already contain their complete translations. Reconcile those files and rerun fill to finish the remaining entries.

## Checking a change

Run `bun run beep laws locale-format`, `plural-helpers`, `schema-messages` and `direction-classes` under the same `bun run beep laws` command. Each law compares the current findings with the package’s ledger. Use logical start and end utilities in the UI. Inspect Spanish and `en-XA` on the screen with a real file, including an invalid value and a plural count. Record the text seen, the text entered and any English still visible. [Law coverage](../laws.md)
