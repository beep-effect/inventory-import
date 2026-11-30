---
type: Decision
title: "Whether a row unticked in a fix group stays unticked after a reload"
date: 2026-11-29
state: answered
---

**Decision:** Whether a row the person unticked inside a fix group stays unticked after a reload

**Options (recommended first):** Save the ticks with the rest of the saved progress, so a fix the person refused stays refused; treat the ticks as a passing selection, so after a reload the person re-checks each group before accepting it for the ticked rows

**Who decided:** I chose; the agent recommended the same, 2026-11-29: "Yes, save the ticks with the rest of the progress"

**Evidence:** the quality loop's browser walk of the review step (PR #258, the sample file): in Cost, unticking row 191 and reloading brought "In this fix: Kraft Washer M6" back ticked, one click from "Use 30.46 for the 1 ticked" accepting a fix that was turned down. Saved progress has never stored ticks.
