# RoadLab geometry contract — E.02

## Coordinates and units

- Unit: meters for plan coordinates, elevations, widths, stations and lengths.
- Origin: fixed world origin `(0,0,0)`; examples use local synthetic coordinates.
- Axes: `+X` lateral/right, `+Y` up/elevation, `+Z` forward along the initial road tangent.
- Handedness: right-handed (`X × Y = Z`).
- Plan view: `X` horizontal and `Z` vertical, with `+Z` toward the top of the view.
- Positive crossfall raises the right (`+X`) edge for an initial straight in `+Z`.

## Interpolation and distance sampling

Each adjacent pair of control points defines a cubic Hermite span. Endpoint tangents use their adjacent chord; interior tangents use centered Catmull–Rom-like differences. The same cubic interpolation is applied to `X`, `Z`, and elevation. Width and crossfall are linear between control points.

Two sampling modes exist in the core API:

1. `sampleSpacingMeters` provided: each span gets at least 32 internal parameter subdivisions (increased for long chords and requested spacing). A cumulative horizontal-length table is built and points are interpolated at target station intervals. Both global endpoints are retained. Maximum station gap is measured and reported; because it includes the final remainder, it may be smaller than the target spacing. Dense and final sample counts have explicit budgets.
2. `sampleSpacingMeters` omitted: legacy compatibility sampling emits `samplesPerSpan` equal parameter intervals for each span plus the last endpoint.

The E.02 browser presets use a 4 m target station spacing. Imported older JSON without a spacing field also defaults to 4 m in the browser, while the core API retains legacy behavior when omitted.

At each station a normalized horizontal tangent defines a transverse vector. Left/right edges offset by half-width; the crossfall percentage defines their elevation difference. Each sample row contributes two vertices. Adjacent rows connect as an indexed triangle strip with two triangles per interval. Triangle winding faces positive Y. Vertex normals are area-weighted and normalized. UV `U` runs from 0 on the left to 1 on the right; UV `V` is horizontal station in meters. Lane guide curves are view overlays, not independent surface geometry.

## Measurements

- Horizontal plan length and station use accumulated plan distance.
- 3D length includes elevation change.
- Longitudinal grade is `100 × delta elevation / delta horizontal station`.
- Local radius is estimated by a circumcircle through three adjacent sampled centerline points; endpoints without three points have infinite radius.
- Segment diagnostic rows report station interval, plan/3D length, average width, grade, crossfall and minimum adjacent sampled radius.
- Sampling is approximate: radius and maximum-gap results depend on the input and sampling resolution.

## Objective errors and configurable advisories

Objective errors invalidate export: malformed buffer types/counts, non-finite arrays, out-of-range indices, degenerate or non-upward faces, non-unit normals, non-monotonic station/UVs, width/crossfall mismatch, detected non-adjacent centerline intersections, and detected road-edge overlaps. The overlap check is sampled and can miss narrow/near-tangent cases; a positive finding is not a complete topology proof.

Configurable advisory groups include minimum segment length, maximum absolute grade, and minimum radius-to-average-width ratio. Compatibility advisories for tight sampled curvature/fold risk remain explicit. These are simple software diagnostics, not highway design limits, standards, or engineering approval.

## Supported inputs

- 2–64 control points.
- 1–6 lanes.
- Width 2–40 m.
- Crossfall −15% to +15%.
- Elevation −10,000 to +10,000 m.
- Plan coordinates ±1,000,000 m.
- `samplesPerSpan`: 4–48.
- `sampleSpacingMeters`: 0.5–100 m when provided.
- Adjacent plan control points must be distinct.
- Output and dense sample budgets are capped to protect local responsiveness.

## JSON and GLB

Project JSON schema 1 stores project name, meter units, road settings (including optional distance spacing/diagnostic limits) and control points. Import validates the schema and regenerates derived geometry. With the same input settings and runtime, generation is deterministic.

GLB is a glTF 2.0 binary containing one triangle primitive and one neutral PBR material, with float32 positions/normals/UVs and uint32 indices. Coordinates remain meters in the project's right-handed `X/Y/Z` frame, origin unchanged. Exports are generated only after validation. Validation evidence in E.02 uses Khronos `gltf-validator`, the separate Python static reader, and an actual browser download passed to that reader. No Unity, Blender, Unreal, game-engine, manufacturing or physical road test is claimed.
