---
type: Capture
title: "Data table: Benjamin's words"
description: "What Benjamin asked for when he opened the data-table exploration, verbatim and append-only."
---

# Capture

Benjamin, 2026-12-03 (his words; a path under his home folder is written from `~/`, since the repository refuses a
home path in a committed file):

> Within `scratchpad/experiments/data-table` I want to create a far more sophisticated data table component with the
> goals of it replacing `packages/foundation/ui-system/ui/src/components/data-table`. In
> `scratchpad/experiments/data-table/core` is a port of the core api of osdk-ts (`~/YeeBois/dev/osdk-ts`) to follow
> the principles of:
>
> - /crispen
> - /effect-first-development
> - /schema-first-development
>
> My ultimate goal is a more sophisticated matching mechanism where given the
> [@alchemy.run/domain](https://alchemy.run/domain/) abstractions (alchemy source code in
> `~/YeeBois/references/effect/alchemy`) we can match and derive in a more typesafe & flexible manner something like
> our data-table component & `~/YeeBois/references/ui-inspiration/Table` /
> https://signalt-table.vercel.app/dashboard/tabeller/regnskap-oslo (use chatgpt chrome extension to view &
> screenshot this).
>
> I want to create several new react ui components for which can serve as primitives to render & match against a
> more dynamic, faceted fileter, cell-values, sorting, aggregating & grouping feature.
>
> Get the idea?
>
> Help me complete this experiment & design what I'm envisioning. Use /grill-with-docs to ask clarifying questions,
> align with me & lock in decisions.
>
> I think to start you bootstrap a new exploration packet to help collect my fuzzy idea into somethign more
> concrete.

Benjamin, 2026-12-04, while the second round was open:

> And feel free to cut & prune anything I added. Like I said it was an osdk-ts core api port not exactly built with
> the intention of what I'm trying to achieve but I think the pattern I'm shooting for should be clear to you.
>
> I think in: `~/YeeBois/dev/osdk-ts/packages/react` `~/YeeBois/dev/osdk-ts/packages/react-components`
>
> the idea I'm shooting for is there.

Benjamin, 2026-12-04, on seeing slice 2 of the experiment (three messages):

> This looks like a degradation & loss of features compared to our original data-table. Where are the faceted
> filters.

> It also isn't using canonical shadcn components.

> It should look the same, have more features, more specific filters, table cells, rendering options. It should
> support aggregation & more. Just like how I originally defined the datatypes.
