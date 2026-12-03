---
type: Decision
title: Publish verified conflict resolutions for the remaining knowledge-format pull requests
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Push verified resolutions
  - Wait for the full check
recommended: Push verified resolutions
answer: Push verified resolutions
---

Pull request 949 needed the glossary and origin migration commands to work together after the origin command landed.
For this and later conflict resolutions on the remaining knowledge-format pull requests, I chose to push once the
focused tests pass, the generated pages are current and the diff against main has been reviewed. The full local
changed check continues. Each merge still goes through the repository's gate on the exact published commit.
