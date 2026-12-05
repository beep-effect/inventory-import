---
type: Decision
title: "Pin the reasoner JVM by major version"
date: 2026-11-23
state: answered
chose: benjamin
asked: dialog
options:
  - "Use Java 17 and allow patch versions to differ"
recommended: "Use Java 17 and allow patch versions to differ"
answer: "Use Java 17 and allow patch versions to differ"
governs:
  - packages/ontology/src/Reason.service.ts#RobotLock
---

The workstation and CI may use different Java 17 patch versions. The compatibility boundary is the major version tested with the selected ROBOT release.

[Original decision](../DECISIONS.md#113-which-java-the-reasoner-pin-names-2026-11-23)
