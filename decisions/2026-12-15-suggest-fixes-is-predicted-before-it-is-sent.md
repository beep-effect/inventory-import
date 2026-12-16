---
type: Decision
title: "A press of Suggest fixes is predicted before it is sent"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Predict it"
  - "Leave unpredicted"
recommended: "Predict it"
answer: "Predict it"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** a press of Suggest fixes was sent without `Import.predict`, so a refusal (the import is not open, or the
person is a viewer) came back only after the round trip (web-34 of the
[inventory](../goals/alchemy-domain-uptake/INVENTORY.md)). Is the press predicted on the screen first?

**Answer:** it is predicted, as `MatchColumn` is. A refusal shows before the press is sent, and a pass that will start
shows as running at once. No new rule: the prediction runs the rules `Import` already has. The other option left the
press unpredicted, with the refusal after the round trip.

I chose; the agent recommended the same.

**What it changes for the person:** a press that will be refused says so at once, with the same words, and a press
that is taken shows the pass running without waiting on the server.
