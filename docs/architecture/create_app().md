---
source_file: "engine/src/coldboot/api.py"
type: "code"
community: "Community 16"
location: "L99"
tags:
  - graphify/code
  - graphify/EXTRACTED
  - community/Community_16
---

# create_app()

## Connections
- [[EngineConfig]] - `references` [EXTRACTED]
- [[FastAPI]] - `references` [EXTRACTED]
- [[RunNotFoundError]] - `indirect_call` [INFERRED]
- [[SqliteStateStore]] - `calls` [EXTRACTED]
- [[ValidationError]] - `calls` [EXTRACTED]
- [[_make_client()]] - `calls` [INFERRED]
- [[api.py]] - `contains` [EXTRACTED]
- [[apply_patch_to_run()]] - `calls` [EXTRACTED]
- [[apply_verification_result_to_run()]] - `calls` [EXTRACTED]
- [[clear_downstream_from_analysis()]] - `calls` [EXTRACTED]
- [[clear_downstream_from_build()]] - `calls` [EXTRACTED]
- [[clear_downstream_from_generation()]] - `calls` [EXTRACTED]
- [[create_staged_file()]] - `calls` [EXTRACTED]
- [[load_boundary_vectors()]] - `calls` [EXTRACTED]
- [[load_sample_cobol_source()]] - `calls` [EXTRACTED]
- [[load_sample_copybook_source()]] - `calls` [EXTRACTED]
- [[propose_bounded_go_repair()]] - `calls` [EXTRACTED]
- [[sha256_hex()]] - `calls` [EXTRACTED]
- [[utc_now_iso()]] - `calls` [EXTRACTED]
- [[verify_signed_receipt()]] - `calls` [EXTRACTED]

#graphify/code #graphify/EXTRACTED #community/Community_16