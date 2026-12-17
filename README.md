# RoadLab

> **Live demo:** [https://elitoow.github.io/roadlab/](https://elitoow.github.io/roadlab/)

![RoadLab Desktop Workbench](captures/roadlab-desktop.png)

RoadLab is a browser tool for editing synthetic road control points, checking segment geometry, and exporting a generated mesh. It runs locally in the browser.

> This is not road-engineering software. It is not certified, physically validated, or tested for real-world safety. No Unity, Blender, Unreal, manufacturing, or simulator compatibility is claimed.

## Try it

The static demo has no backend or runtime package dependencies. A local server is recommended because browsers restrict ES modules on `file://` URLs:

```sh
python -m http.server 8000
```

Open `http://localhost:8000/`. The GitHub Pages workflow builds an allowlisted static site for the `/roadlab/` subpath. It is manual and has not been deployed from this candidate.

## What it does

- Edits control points by dragging them in plan view or changing coordinates, elevation, width, and crossfall.
- Generates a connected road-surface mesh using cubic Hermite spans and distance-based sampling.
- Shows the same generated geometry in synchronized plan and perspective views, with a separate longitudinal elevation profile.
- Reports sampled geometry diagnostics and configurable advisories.
- Saves and reimports schema-versioned `.roadlab.json` projects; derived mesh buffers reproduce deterministically from the saved inputs.
- Exports valid generated geometry as GLB 2.0 with positions, normals, UVs, indices, meter units, bounds, and a neutral PBR material.
- Includes five synthetic presets: straight, curve, S-curves, hill profile, and variable width.

The browser app does not connect to road services, vehicles, ECUs, or external telemetry. Examples are synthetic, not surveyed or geographic data.

## Geometry contract

Meters are the official units. The origin is `(0,0,0)`. Coordinates are right-handed: `+X` lateral/right, `+Y` up/elevation, `+Z` forward along the initial tangent. Positive crossfall raises the right edge on an initial straight oriented along `+Z`. See [the geometry contract](docs/GEOMETRY_CONTRACT.md).

## Build examples and run checks

Requirements: Node.js 20+ and Python 3. Install locked development-only test tools and run:

```sh
npm ci
npm run build:examples
npm test
npm run check
npm run build:static
npm run test:e2e:distribution
```

The existing 22 tests are preserved; five added regression tests cover every preset export. Each verifies Khronos glTF validation, the independent Python GLB reader, and deterministic JSON regeneration. Playwright runs a real Chromium browser against the generated `site/` under `/roadlab/`, checks geometry editing, synchronized selection, invalid input handling, JSON save/import, GLB download, mobile overflow, browser errors, and external requests. Actual local screenshots are stored in [`captures/`](captures/).

For all five presets the Khronos validator reports zero errors, zero warnings, and one informational `UNUSED_OBJECT` message (“This object may be unused.”) for UV coordinates not consumed by a material. UVs are retained because they are useful to downstream material workflows.

## Project structure

- `src/core/` — road interpolation, mesh generation, and diagnostics.
- `src/render/` — plan, perspective, and elevation views.
- `src/ui/` — browser controls and view coordination.
- `src/io/` — project JSON and GLB export.
- `examples/` — five synthetic source presets.
- `exports/` — corresponding generated JSON and GLB files.
- `tests/` — Node, Playwright, and independent Python-reader checks.
- `docs/` — geometry, validation, provenance, security, limitations, and Pages notes.

## Limitations

RoadLab only generates road segments. It has no junctions, complex intersections, roundabouts, OpenStreetMap import, terrain import, vehicle physics, or Beyond Horizon integration. Curve, overlap, and grade checks are sampled diagnostics, not standards-based engineering review. The perspective view is a lightweight Canvas projection, not a CAD viewer. See [known limitations](docs/LIMITATIONS.md).

## Provenance and license status

The implementation, synthetic examples, and project assets were developed for RoadLab with Codex assistance under the owner's direction. The public provenance record describes scope and limits without claiming absolute line-by-line originality. See [provenance](docs/PROVENANCE.md) and the included third-party notices.

The owner authorized MIT for RoadLab project-owned code and authorized synthetic examples/assets. Third-party material is outside that grant; its license notices remain applicable. See [license status](LICENSE_STATUS.html), [MIT License](LICENSE), and [third-party notices](THIRD_PARTY_NOTICES.html).

For Brazilian Portuguese, see [README.pt-BR.md](README.pt-BR.md).

## Project History

- **Public release:** repository created 2026-12-07.
- **Lineage:** A new public implementation started on 2026-12-06 (per the owner); code from the earlier private RoadLab R3 (November 2026) was not copied.
- **Last verified push:** 2026-12-16. Status: experimental.
- **Development and AI assistance:** Most code was generated with AI coding assistants (including Codex, ChatGPT and Claude) under the owner's direction; some parts were written by the owner. Line-by-line authorship is not claimed. Owner's contribution: requirements, technical direction, domain knowledge, testing, quality evaluation, integration and decisions.
- **Limits:** Experimental; limitations and negative results are kept in the docs.
