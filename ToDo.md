# ToDo & Roadmap

## Project: Code Modernisation

### Phase 1: Workspace Bootstrap (Completed)
- [x] Clone/apply Antigravity workspace scaffolding from `VINYASGM/antigravity-setup`
- [x] Update workspace identifiers (`package.json`, `.antigravity/settings.json`, `.agents/settings.json`) to `code-modernisation`
- [x] Initialize project governance documents (`PRD.md`, `TRD.md`, `Architecture.md`, `ToDo.md`, `State.md`, `context.md`)
- [x] Verify lifecycle hook test suite (`npm test`)
- [x] Regenerate `.antigravity/graph.json` and `docs/architecture/` for this workspace
- [x] Initialize Git repository on `main` with baseline commit

### Phase 2: Project Definition & Discovery (Next)
- [ ] Define Code Modernisation target scope, legacy source, and success criteria in `PRD.md`
- [ ] Specify technical stack, target interfaces, and migration constraints in `TRD.md` and `Architecture.md`
- [ ] Break down initial delivery slices into `prd.json` via `to-prd` on a feature branch
