---
type: community
cohesion: 0.15
members: 22
---

# Community 16

**Cohesion:** 0.15 - loosely connected
**Members:** 22 nodes

## Members
- [[Any_2]] - code
- [[EngineConfig]] - code
- [[Exception]] - code
- [[FastAPI]] - code
- [[FastAPI control-plane routes matching the api workbench contract.]] - rationale - engine/src/coldboot/api.py
- [[Request]] - code
- [[RunNotFoundError]] - code - engine/src/coldboot/store.py
- [[RunSession]] - code
- [[SQLite WAL StateStore implementation per ADR-0013.]] - rationale - engine/src/coldboot/store.py
- [[TestVectorSpec]] - code
- [[_read_json_dict()]] - code - engine/src/coldboot/api.py
- [[_serialize_run()]] - code - engine/src/coldboot/api.py
- [[_toolchain_status()]] - code - engine/src/coldboot/api.py
- [[api.py]] - code - engine/src/coldboot/api.py
- [[clear_downstream_from_analysis()]] - code - engine/src/coldboot/store.py
- [[clear_downstream_from_build()]] - code - engine/src/coldboot/store.py
- [[clear_downstream_from_generation()]] - code - engine/src/coldboot/store.py
- [[create_app()]] - code - engine/src/coldboot/api.py
- [[load_boundary_vectors()]] - code - engine/src/coldboot/loanacc_slice.py
- [[load_sample_cobol_source()]] - code - engine/src/coldboot/loanacc_slice.py
- [[load_sample_copybook_source()]] - code - engine/src/coldboot/loanacc_slice.py
- [[store.py]] - code - engine/src/coldboot/store.py

## Live Query (requires Dataview plugin)

```dataview
TABLE source_file, type FROM #community/Community_16
SORT file.name ASC
```

## Connections to other communities
- 18 edges to [[_COMMUNITY_Community 10]]
- 13 edges to [[_COMMUNITY_Community 8]]
- 10 edges to [[_COMMUNITY_Community 21]]
- 9 edges to [[_COMMUNITY_Community 13]]
- 5 edges to [[_COMMUNITY_Community 17]]
- 5 edges to [[_COMMUNITY_Community 23]]
- 1 edge to [[_COMMUNITY_Community 26]]

## Top bridge nodes
- [[store.py]] - degree 18, connects to 7 communities
- [[api.py]] - degree 32, connects to 6 communities
- [[create_app()]] - degree 20, connects to 5 communities
- [[load_sample_cobol_source()]] - degree 6, connects to 3 communities
- [[load_boundary_vectors()]] - degree 8, connects to 2 communities