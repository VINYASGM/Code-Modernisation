---
type: community
cohesion: 0.16
members: 26
---

# Community 10

**Cohesion:** 0.16 - loosely connected
**Members:** 26 nodes

## Members
- [[AnalysisResult]] - code
- [[BuildCheckResult_4]] - code
- [[BusinessRule]] - code
- [[Deterministic source analysis, C4 dependency extraction, and Go target generatio]] - rationale - engine/src/coldboot/analyzer.py
- [[EngineConfig_4]] - code
- [[Extract (1-based line, copybook name) pairs while ignoring COBOL comments.]] - rationale - engine/src/coldboot/build_parity.py
- [[GenerationResult]] - code
- [[GoRevision_1]] - code
- [[Stage 02 Build-Parity Gate and safe staging helpers.]] - rationale - engine/src/coldboot/build_parity.py
- [[StagedFile]] - code
- [[StagedFile_1]] - code
- [[ValidationError]] - code - engine/src/coldboot/store.py
- [[_extract_copy_references()]] - code - engine/src/coldboot/build_parity.py
- [[_is_prepared_loanacc()]] - code - engine/src/coldboot/analyzer.py
- [[analyze_cobol_sources()]] - code - engine/src/coldboot/analyzer.py
- [[analyzer.py]] - code - engine/src/coldboot/analyzer.py
- [[build_c4_dependency_graph()]] - code - engine/src/coldboot/analyzer.py
- [[build_parity.py]] - code - engine/src/coldboot/build_parity.py
- [[create_staged_file()]] - code - engine/src/coldboot/build_parity.py
- [[execute_build_parity_check()]] - code - engine/src/coldboot/build_parity.py
- [[generate_go_target()]] - code - engine/src/coldboot/analyzer.py
- [[parse_safe_cobc_flags()]] - code - engine/src/coldboot/build_parity.py
- [[run_build_parity_check()]] - code - engine/src/coldboot/build_parity.py
- [[sanitize_stage_filename()]] - code - engine/src/coldboot/build_parity.py
- [[sha256_hex()]] - code - engine/src/coldboot/build_parity.py
- [[utc_now_iso()]] - code - engine/src/coldboot/store.py

## Live Query (requires Dataview plugin)

```dataview
TABLE source_file, type FROM #community/Community_10
SORT file.name ASC
```

## Connections to other communities
- 18 edges to [[_COMMUNITY_Community 16]]
- 17 edges to [[_COMMUNITY_Community 8]]
- 6 edges to [[_COMMUNITY_Community 13]]
- 6 edges to [[_COMMUNITY_Community 17]]
- 5 edges to [[_COMMUNITY_Community 21]]
- 2 edges to [[_COMMUNITY_Community 26]]

## Top bridge nodes
- [[utc_now_iso()]] - degree 23, connects to 6 communities
- [[ValidationError]] - degree 23, connects to 4 communities
- [[build_parity.py]] - degree 17, connects to 4 communities
- [[sha256_hex()]] - degree 10, connects to 3 communities
- [[analyzer.py]] - degree 12, connects to 2 communities