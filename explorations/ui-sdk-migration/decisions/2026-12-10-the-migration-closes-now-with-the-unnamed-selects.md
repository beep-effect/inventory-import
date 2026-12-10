---
type: Decision
title: "The migration closes now, with the unnamed selects"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/ui-sdk-migration
options:
  - "Close it now, with #1606"
  - "Close it, #1606 separately"
  - "Hold"
recommended: "Close it now, with #1606"
answer: "Close it now, with #1606"
---

# The migration closes now, with the unnamed selects

**Question.** The integration branch (#1518) reached `main` through the batch of 2026-12-10, but the plan still showed steps 13 and 17–18 as doing and 19–21 as todo. Step 18 takes the old UI libraries out of the catalog and the `package.json` files; step 21 marks the goal done. One regression came with it: issue #1606, four selects shown while a file loads have no accessible name (four console warnings; `main` before had none). Close the goal out now?

**Answer.** Benjamin chose to close it now, with #1606. The agent recommended the same.

**Rationale.** The work is on `main`; what is left is the old libraries' removal, the plan's record and one accessibility regression the move introduced, which belongs to the same goal.

**Rejected.** #1606 on its own lane; holding the goal open.

**Reversal.** A new decision; the old libraries can be added back from git history.
