---
type: Decision
title: Review ignoring a hand-picked match is fixed forward by saving Match through the model
date: 2026-11-30
state: answered
---

After #403, Review read the Match step's choices from the model while Match still saved through the old endpoint, so a column picked by hand was ignored (a file showing 155 ready showed 200 blocked). Reverting #403 was offered.

I chose to fix it forward: web-24 saves Match through the model and is published first, merged when green. The agent recommended the same.
