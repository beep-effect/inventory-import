---
type: Decision
title: "Our goal and exploration statuses stay as they are under OKF 0.3"
date: 2026-12-03
state: answered
reversal: "Move a goal's and a packet's lifecycle to a key of its own by one command over their files, and keep `status:` for OKF's three values."
---

Question: OKF 0.3 knows three statuses (`draft`, `stable`, `deprecated`), and a generic OKF reader treats any other as not current. On `main` 51 goals say `active` or `done` and 11 packets say `graduated`; the 37 pages under `docs/` already say `draft` or `stable`. Do the goal and exploration statuses change for OKF 0.3? [The bundles move to OKF 0.3](2026-12-03-the-bundles-move-to-okf-0-3-with-plain-key-names.md) left this open.

Answer: they stay. A goal is `active` or `done`, a packet is `active`, `parked`, `graduated` or `dropped`, as `goals/README.md` and `explorations/README.md` say, and no file is rewritten. Our own schemas say which values each type takes. "I chose; the agent recommended the same."

Rationale: [our own schemas are the law](2026-12-03-our-own-schemas-are-the-law-and-the-files-stay-valid-okf.md), and OKF 0.3 tells a reader to accept a value it does not know, so the files stay valid. `rg '^status:' goals` is how every session reads where a goal stands. A generic OKF reader would pass over goals and packets as not current, and no such reader is used here. Rejected: moving the lifecycle to another key by a command over 62 files, with the plan law, both READMEs and the skills changed.

Known when taken: if a generic OKF reader is ever pointed at these folders, it drops every goal and packet until this is reversed.
