---
type: community
cohesion: 0.15
members: 20
---

# Community 17

**Cohesion:** 0.15 - loosely connected
**Members:** 20 nodes

## Members
- [[EngineConfig_1]] - code
- [[Path_8]] - code
- [[RepairAttemptRecord_1]] - code
- [[Serialize unsigned receipt payload using RFC 8785 JCS.]] - rationale - engine/src/coldboot/receipt.py
- [[StagedFile_4]] - code
- [[Start the FastAPI control-plane server.]] - rationale - engine/src/coldboot/cli.py
- [[Typer CLI entrypoint for serving the control plane and verifying receipts offlin]] - rationale - engine/src/coldboot/cli.py
- [[Verification receipt builder and RFC 8785 JCS + Ed25519 signingverification.]] - rationale - engine/src/coldboot/receipt.py
- [[VerificationReceiptData_1]] - code
- [[VerificationSummary_3]] - code
- [[Verify an Ed25519-signed verification receipt offline without SQLite.]] - rationale - engine/src/coldboot/cli.py
- [[_load_or_create_ed25519_keys()]] - code - engine/src/coldboot/receipt.py
- [[build_receipt()]] - code - engine/src/coldboot/receipt.py
- [[canonical_receipt_payload()]] - code - engine/src/coldboot/receipt.py
- [[cli.py]] - code - engine/src/coldboot/cli.py
- [[receipt.py]] - code - engine/src/coldboot/receipt.py
- [[serve()]] - code - engine/src/coldboot/cli.py
- [[sign_receipt_with_ed25519()]] - code - engine/src/coldboot/receipt.py
- [[verify_receipt_cmd()]] - code - engine/src/coldboot/cli.py
- [[verify_signed_receipt()]] - code - engine/src/coldboot/receipt.py

## Live Query (requires Dataview plugin)

```dataview
TABLE source_file, type FROM #community/Community_17
SORT file.name ASC
```

## Connections to other communities
- 6 edges to [[_COMMUNITY_Community 10]]
- 5 edges to [[_COMMUNITY_Community 16]]
- 2 edges to [[_COMMUNITY_Community 13]]
- 1 edge to [[_COMMUNITY_Community 23]]
- 1 edge to [[_COMMUNITY_Community 8]]

## Top bridge nodes
- [[receipt.py]] - degree 13, connects to 3 communities
- [[build_receipt()]] - degree 9, connects to 3 communities
- [[sign_receipt_with_ed25519()]] - degree 7, connects to 2 communities
- [[verify_signed_receipt()]] - degree 7, connects to 1 community
- [[cli.py]] - degree 6, connects to 1 community