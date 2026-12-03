---
type: Glossary
title: Inventory glossary
description: The trade words in stock, purchasing and production files, each with the mistake an import makes with it.
tags: [inventory, import, units, money]
---

# Inventory glossary

What each word means in a stock, purchasing or production file, then the mistake an import makes with it.

<!-- Generated from the term files. -->

## Items

- **[Barcode](terms/barcode.md)** (GTIN, EAN, UPC). Mistake: stored as a number, losing leading zeros; the each's barcode reused for a case.
- **[Category](terms/category.md)**: a grouping, often a path ("Food > Dairy"). Mistake: levels lost, or each level made a category.
- **[Item (SKU)](terms/item-sku.md)**: one thing you stock, buy, make or sell. Mistake: two pack sizes merged, or one item split by a code.
- **[Item code](terms/item-code.md)**: the item's stable identifier. Mistake: matching on the name, which breaks on any spelling change.
- **[Kit](terms/kit.md)**: a set picked from stock and sold together. Mistake: treated as a bill of materials, which makes something.
- **[Name, description](terms/name-description.md)**: a label and a longer text. Mistake: a "Description" column that the file uses as the name.
- **[Non-stock item](terms/non-stock-item.md)**: a line with no stock, such as freight or labour. Mistake: quantities imported for it.
- **[Variant, option](terms/variant-option.md)**: one buyable combination (M, red); what variants differ on. Mistake: "Red / L" left in the name.

## Units and packs

- **[Base unit](terms/base-unit.md)**: the one unit an item's stock is held in. Mistake: the case price entered as the each price.
- **[Catch weight](terms/catch-weight.md)**: counted in pieces, priced by real weight. Mistake: converted with an average weight.
- **[Conversion factor (pack size)](terms/conversion-factor-pack-size.md)**: base units per purchase or sales unit. Mistake: inverted (1/12), or "12 x 500 ml" read as 12 litres.
- **[Each, inner, case, pallet](terms/each-inner-case-pallet.md)**: nested pack levels. Mistake: one case size assumed for every item.
- **[Quantity with its unit](terms/quantity-with-its-unit.md)**: "12 cs", "2,5 kg". Mistake: the unit dropped, or "2,5" read as 25.
- **[Unit of measure](terms/unit-of-measure.md)**: what a quantity counts (each, kg, litre). Mistake: case counts put on an item stocked in eaches.

## Places and stock

- **[Expiry date](terms/expiry-date.md)**: the last usable date of a lot. Mistake: day and month swapped.
- **[Incoming (on order)](terms/incoming-on-order.md)**: ordered, not yet received. Mistake: added into on hand.
- **[Lot (batch), serial number](terms/lot-batch-serial-number.md)**: units made or received together; one single unit. Mistake: a lot used as the item code, or a serial with a quantity above 1. Tracking by lot or serial is hard to change later: never set it casually.
- **[Negative stock](terms/negative-stock.md)**: a book quantity below zero. Mistake: silently set to zero instead of flagged.
- **[On hand, committed, available](terms/on-hand-committed-available.md)**: present; promised to orders; what is left, usually calculated. Mistake: "available" imported as on hand, or committed subtracted twice.
- **[Opening stock](terms/opening-stock.md)**: quantity and value on the start date. Mistake: no cost, so the stock is worth zero.
- **[Quarantine (on hold)](terms/quarantine-on-hold.md)**: present, not usable until inspected. Mistake: counted as available.
- **[Stock count](terms/stock-count.md)**: a physical count compared with the records. Mistake: counts from different days taken as one.
- **[Transfer, in transit](terms/transfer-in-transit.md)**: stock moving between places. Mistake: counted at both ends, or at neither.
- **[Warehouse, bin](terms/warehouse-bin.md)**: a place that holds stock, a slot in it. Mistake: two warehouses added into one quantity.

## Buying and making

- **[Bill of materials](terms/bill-of-materials.md)**: the components to make one unit or one batch. Mistake: a batch quantity read as per unit.
- **[Landed cost](terms/landed-cost.md)**: price plus freight, duty and fees. Mistake: only the invoice price imported.
- **[Lead time, minimum order, reorder point](terms/lead-time-minimum-order-reorder-point.md)**: three different numbers. Mistake: weeks stored as days, or swapped.
- **[Purchase order, receipt](terms/purchase-order-receipt.md)**: what was ordered; what arrived, often in parts. Mistake: an order counted as stock.
- **[Supplier](terms/supplier.md)**: who you buy from. Mistake: matched by name, so spelling variants become two suppliers.
- **[Supplier or manufacturer part number](terms/supplier-or-manufacturer-part-number.md)**: their code for your item. Mistake: used as your own item code.
- **[Yield, scrap](terms/yield-scrap.md)**: good output over input; the expected loss. Mistake: a yield entered as a scrap percentage.

## Money

- **[Cost, price](terms/cost-price.md)**: what you pay; what you charge. Mistake: the two columns swapped.
- **[Currency](terms/currency.md)**: what a price is in. Mistake: currencies mixed in one column, or added into one total.
- **[Inventory value](terms/inventory-value.md)**: quantity times unit cost. Mistake: a unit cost imported as a total, or the reverse.
- **[Rates, discounts](terms/rates-discounts.md)**: "5%", "5" or "0.05". Mistake: 5 read as 500%, or an amount read as a percentage.
- **[Tax-inclusive price](terms/tax-inclusive-price.md)**: price with sales tax in it. Mistake: gross prices imported as net.
- **[Valuation](terms/valuation.md)**: standard, average or first-in-first-out cost. Mistake: last purchase price imported as average.

## In the file

- **[Audit trail](terms/audit-trail.md)**: which file, row and decision made each change. Mistake: a change nobody can trace or undo.
- **[Blank cell](terms/blank-cell.md)**: "leave as is" in some systems, "clear it" in others. Mistake: the wrong reading wipes good data.
- **[Create or update](terms/create-or-update.md)**: a row makes a record or changes one. Mistake: duplicates made, or new rows skipped.
- **[Date format](terms/date-format.md)**: day first or month first. Mistake: 03/04 guessed; check whether any day is above 12.
- **[Duplicate rows](terms/duplicate-rows.md)**: one record twice. Mistake: the first or last kept without saying so.
- **[Header row](terms/header-row.md)**: not always row 1. Mistake: title or instruction rows read as data.
- **[Leading zeros](terms/leading-zeros.md)**: codes that look like numbers. Mistake: "00123" becomes 123, a long code "1.23E+12".
- **[Match key](terms/match-key.md)**: the column that finds existing records. Mistake: a field that is not unique, such as a name.
- **[Number format](terms/number-format.md)**: comma or point as the decimal mark. Mistake: "1.234" read as 1.234 when it means 1234.
- **[Rejected rows](terms/rejected-rows.md)**: the rows that failed, with reasons. Mistake: only counted, never returned for correction.
- **[Yes and no](terms/yes-and-no.md)**: TRUE, Yes, Y, 1 or a word. Mistake: anything but "true" read as false.

## How we work

- **[Brief](terms/brief.md)**: An exploration's plan for what to build: Problem, Appetite, Sketch, Rabbit holes, No-gos and a Map.
- **[Capture](terms/capture.md)**: Benjamin's words on a question, kept verbatim and only added to.
- **[Carried goal](terms/carried-goal.md)**: A goal carried on from another goal. Broader: [Goal](terms/goal.md).
- **[Command](terms/command.md)**: One `*.command.ts` mounted on the CLI that owns it; the only way anything is run.
- **[Decision](terms/decision.md)**: One question and its answer in a file of its own, with the reason and how to reverse it.
- **[Exploration](terms/exploration.md)**: A question being shaped before anyone builds.
- **[Family](terms/family.md)**: One of the kinds of package `create-package` offers.
- **[Frozen log](terms/frozen-log.md)**: A `DECISIONS.md` from before 2026-11-29, which the check refuses to let anyone edit. Mistake: A line added to it.
- **[Gate](terms/gate.md)**: `bun run beep pr merge`, which refuses a merge while `main` or the pull request's own run is red.
- **[Goal](terms/goal.md)**: Work with a definition of done. Narrower: [Carried goal](terms/carried-goal.md).
- **[Graduation](terms/graduation.md)**: An exploration becoming goals, once its brief is whole and Benjamin says it matches.
- **[Hand-back](terms/hand-back.md)**: The message a lane ends with: what it did, what it checked, the pull request's address and whether anything needs Benjamin.
- **[History](terms/history.md)**: What a lane has to say of a step beyond its one-word status, in a file of its own.
- **[Kind](terms/kind.md)**: What a file is, named by its ending (`Import.aggregate.ts` is an aggregate).
- **[Lane](terms/lane.md)**: One line of work given to one session or sub-agent, on its own branch and worktree.
- **[Law](terms/law.md)**: One of the repository's own rules, run as a task of `bun run check`.
- **[Ledger](terms/ledger.md)**: A law's list of the files that still break it, whose numbers may only fall.
- **[Needs Benjamin](terms/needs-benjamin.md)**: The heading in a hand-back for a question only Benjamin can answer, with its options. Mistake: Choosing for him and carrying on.
- **[Orchestrator](terms/orchestrator.md)**: The session that splits work into lanes, owns the branch and asks Benjamin.
- **[Outcome](terms/outcome.md)**: What happens to a row: Ready, Needs a decision, Cannot import, Left out or Already there.
- **[Packet](terms/packet.md)**: The files of one exploration or one goal, kept together in its folder.
- **[Plan](terms/plan.md)**: A goal's steps, each with its status.
- **[Reference point](terms/reference-point.md)**: The branch `reference`, the last commit whose run of `main` passed.
- **[Standard](terms/standard.md)**: One of Benjamin's rules for this work, with its check.
- **[Step](terms/step.md)**: One row of a plan, built as one pull request.
- **[Sweep](terms/sweep.md)**: A change that touches files across the repository because a rule changed, not because a feature did. Mistake: A change a person wrote across many files for one feature.
