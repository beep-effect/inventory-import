---
type: Decision
title: "Run the reasoner with the verified ROBOT release"
date: 2026-11-23
state: answered
chose: benjamin
asked: dialog
options:
  - "Pin ROBOT v1.9.11 and verify its downloaded bytes"
recommended: "Pin ROBOT v1.9.11 and verify its downloaded bytes"
answer: "Pin ROBOT v1.9.11 and verify its downloaded bytes"
governs:
  - packages/ontology/src/Reason.service.ts#RobotLock
---

The approved release is identified by the URL, size and SHA-256 in the lock file. The gate checks the contents before invoking the cached jar.

[Original decision](../DECISIONS.md#112-the-robot-release-for-the-reasoner-2026-11-23)
