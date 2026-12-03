---
type: Decision
title: "Catalog text is Unicode MessageFormat 2, formatted by the messageformat package"
date: 2026-12-03
state: answered
reversal: "A command converts the catalogs to ICU MessageFormat 1 for FormatJS."
superseded_by:
  - "explorations/i18n/decisions/2026-12-03-money-is-formatted-before-it-enters-a-message#plurals and money inside the message"
---

Question: which message format the catalogs use.

Answer: MessageFormat 2 through `messageformat` 4: no dependencies, no global locale, plurals and money inside the message. A date is formatted outside the message until the package marks its date functions stable (research/10-checked-claims.md, claim 13). "I chose; the agent recommended the same."

Rationale: it is the current Unicode standard, so no migration waits later. Few translation services read it yet: General Translation as an engine would need an export to a format it keeps the syntax of. Rejected: ICU MessageFormat 1 (read by every service, but a conversion some year), and whatever the chosen library uses (design W chooses no library).
