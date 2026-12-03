---
type: History
title: Plan for claims from Claude Code evidence
description: The implementation and fixture checks for step 8 of the agent record.
---

# Step 8 implementation plan

1. Start from the surviving evidence used to rebuild Witness. Preserve each observation's stamped sender, source, file and harness identifier while resolving relationships. Identify repeated observations separately from a session's identity. The current Claim endpoints carry only a harness and session identifier. Before changing that shared model, check that two observations of the same run can be distinguished and coordinate any necessary change with the outcomes and briefings owners.
2. Implement versioned rules for SameRun, PartOf and SpawnedBy. Use a fixture for each relation and state which evidence supports it. A captured companion path establishes containment. A recorded tool call and its child identifier establish spawning. Similar names and timestamps alone do not establish either. Count a child whose parent is missing or ambiguous once per source file, across segments.
3. Publish the claim partitions with their Witness generation. Read them back through DuckDB and verify the rule name, version, trust and both endpoints. Rebuilding the same synthetic evidence twice must give the same claims and unmatched-file counts.
4. Exercise a parent with two children, a workflow with repeated progress events, a missing parent, conflicting parent references, and two writers using the same harness identifier. Repeat after removing one child's synthetic evidence and check that its derived claims disappear with it.

The [goal specification](../SPEC.md) defines the acceptance conditions. The [goal plan](../PLAN.md) tracks completion.
