---
type: community
cohesion: 0.12
members: 28
---

# Community 8

**Cohesion:** 0.12 - loosely connected
**Members:** 28 nodes

## Members
- [[.from_env()]] - code - engine/src/coldboot/config.py
- [[Any_1]] - code
- [[Apply a bounded Go repair patch to a RunSession and invalidate stale approvals.]] - rationale - engine/src/coldboot/repair.py
- [[Bounded Go-side repair proposal and application (COBOL oracle immutable).]] - rationale - engine/src/coldboot/repair.py
- [[Configuration and stderr-only JSON logging per ADR-0013.]] - rationale - engine/src/coldboot/config.py
- [[Controlled MCP tool registry and policy-enforced invocation engine.]] - rationale - engine/src/coldboot/mcp_server.py
- [[EngineConfig_3]] - code - engine/src/coldboot/config.py
- [[GoRevision_6]] - code
- [[Logger]] - code
- [[Path_9]] - code
- [[Persist verification summary, close pending repair reruns, and rebuild receipt.]] - rationale - engine/src/coldboot/oracle.py
- [[RepairAttemptRecord_2]] - code
- [[RepairProposal_1]] - code
- [[Return a stderr-only structured logger (never writes to stdout).]] - rationale - engine/src/coldboot/config.py
- [[RunSession_6]] - code
- [[RunSession_7]] - code
- [[VerificationSummary_1]] - code
- [[VerificationSummary_4]] - code
- [[apply_go_repair_patch()]] - code - engine/src/coldboot/repair.py
- [[apply_patch_to_run()]] - code - engine/src/coldboot/repair.py
- [[apply_verification_result_to_run()]] - code - engine/src/coldboot/oracle.py
- [[config.py]] - code - engine/src/coldboot/config.py
- [[get_logger()]] - code - engine/src/coldboot/config.py
- [[invoke_mcp_tool()]] - code - engine/src/coldboot/mcp_server.py
- [[log_event()]] - code - engine/src/coldboot/config.py
- [[mcp_server.py]] - code - engine/src/coldboot/mcp_server.py
- [[propose_bounded_go_repair()]] - code - engine/src/coldboot/repair.py
- [[repair.py]] - code - engine/src/coldboot/repair.py

## Live Query (requires Dataview plugin)

```dataview
TABLE source_file, type FROM #community/Community_8
SORT file.name ASC
```

## Connections to other communities
- 17 edges to [[_COMMUNITY_Community 10]]
- 13 edges to [[_COMMUNITY_Community 16]]
- 11 edges to [[_COMMUNITY_Community 13]]
- 2 edges to [[_COMMUNITY_Community 21]]
- 1 edge to [[_COMMUNITY_Community 23]]
- 1 edge to [[_COMMUNITY_Community 17]]

## Top bridge nodes
- [[mcp_server.py]] - degree 22, connects to 4 communities
- [[invoke_mcp_tool()]] - degree 15, connects to 4 communities
- [[apply_verification_result_to_run()]] - degree 11, connects to 4 communities
- [[repair.py]] - degree 13, connects to 3 communities
- [[apply_patch_to_run()]] - degree 14, connects to 2 communities