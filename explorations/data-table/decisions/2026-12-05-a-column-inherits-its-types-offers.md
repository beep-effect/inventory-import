---
type: Decision
title: "A column inherits the operations its value type offers"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Inherit offers"
  - "Require explicit lists"
recommended: "Inherit offers"
answer: "Inherit offers"
---

A column inherits the filters, metrics and groupings offered by its value type. Omitting
any list of removals means removing zero operations from that list. The type still sets
the upper bound. For example, omitting the list of metrics on a text column can never
make Sum available.

I chose inheritance so a table author writes only the exceptions. The agent recommended
the same. This settles the default for offer removals in the data-table experiment.
