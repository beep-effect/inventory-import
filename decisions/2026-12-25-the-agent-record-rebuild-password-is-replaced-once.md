---
type: Decision
title: "The agent record's rebuild password is replaced once while deployments are paused"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Replace it now"
  - "Wait for deployments"
recommended: "Replace it now"
answer: "Replace it now"
---

# The agent record's rebuild password is replaced once while deployments are paused

**Question.** An agent printed the password `AGENT_RECORD_REBUILD`, which starts a rebuild of the agent record, into
its own session transcript. Replacing it puts a new version of the agent record's Worker live, and deployments are
paused. May an agent make this one change?

**Answer.** I chose to replace it now. The agent recommended the same. "Wait for deployments" would have left the old
password working until I allow deployments again. I approved this and nothing else:

- a new value in 1Password, in the Worker's secret of that name and in the settings file of the jobs on dankserver;
- the old value is refused afterwards;
- the Worker's code stays unchanged, and nothing else is deployed.

**What was done.** An agent made the change the same evening, from 21:22 to 21:23 CST. The old value is refused and the
new one is accepted. The Worker has the same bindings and secret names as before. Cloudflare records a new version for a
changed secret; the code in it is the same.

**What still stands.** This is a single exception, and that one change used it up.
[No deployments until further notice](2026-12-24-no-deployments-until-further-notice.md) holds as before, and so does
[the agent record's Worker keeps running as it is](2026-12-24-the-agent-record-worker-keeps-running.md).

**Reversal.** None: the old value cannot be brought back. Another replacement needs its own approval from me while
deployments are paused.
