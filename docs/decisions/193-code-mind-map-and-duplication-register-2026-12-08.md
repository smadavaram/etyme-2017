# 193. Code mind map and duplication register (Sharath via Pax, 2026-12-08)

Sharath: "mind map and code issues, duplication."

- **One map of the whole architecture hierarchy**: the core, every door
  (public site, tenant doors, plugin micro-sites, vendor portal, the LearnAI
  doors, the founder doors), the plugins, and the code modules, flows and
  the shared core each calls. Rendered visual, saved in the repo.
- **The map is maintained**: generated from one source file in the repo,
  versioned, and a release-gate test fails when a module, door or plugin
  exists in the code but not on the map (or the reverse).
- **The duplication register** lists every group where the same logic, or
  the same page, flow or surface, exists more than once: what it is, where
  each copy lives, the correct copy, the consolidation move. It folds in the
  sweeps of 2026-12-09.
- This pass maps and registers only. Pax rules on consolidation order; each
  consolidation build follows the validation pipeline (record 173).
