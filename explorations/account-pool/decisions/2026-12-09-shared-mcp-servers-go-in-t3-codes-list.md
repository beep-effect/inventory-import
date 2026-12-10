---
type: Decision
title: "The shared MCP servers go in T3 Code's own list on each machine"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "T3 Code's list, written by the enroll command"
  - "Each harness's own user config as well"
  - "System-wide managed files"
recommended: "T3 Code's list, written by the enroll command"
answer: "T3 Code's list, written by the enroll command"
---

Question: alphaxiv, firecrawl and the t3-code MCP server are to be in every harness on every machine. T3 Code keeps
an MCP server list a machine, adds it to every harness it launches, and provides t3-code itself. How is the shared
set delivered?

Answer: I chose T3 Code's list, written by the enroll command. The agent recommended the same.

The manifest names alphaxiv and firecrawl once. The enroll command writes them into each machine's T3 Code
settings, and the firecrawl key into its secret store.

Rationale: every thread on every instance gets the same servers with no root and no file a harness. Writing each
harness's own config as well keeps bare CLI sessions in step, at three more files a machine, one of which Claude
Code rewrites itself. System-wide managed files need root on every machine, and two workers have no sudo.
Accepted: a harness started outside T3 Code keeps whatever its own config has.

Reverse: remove the servers from the manifest and enroll again.
