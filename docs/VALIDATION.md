# Validation

Run from the repository root with Node.js 20 or later and Python 3:

```sh
npm ci
npm run build:examples
npm test
npm run check
npm run build:static
npm run test:e2e:distribution
```

`npm test` preserves the 22 E.01/E.02 Node tests and adds five regression tests, one for each synthetic preset. Each verifies JSON round-trip equality for positions, normals, UVs and indices, validates GLB 2.0 with the Khronos `gltf-validator`, and checks the produced bytes with the independent Python reader. For all five presets the validator reports zero errors, zero warnings and one informational `UNUSED_OBJECT` (“This object may be unused.”) for UV coordinates not consumed by a material. UVs remain useful for downstream materials and are retained.

The Chromium distribution test serves only the generated `site/` allowlist under `/roadlab/`. It exercises point edits, parameters, synchronized segment selection, invalid-geometry handling, JSON save/import, real GLB download, the independent GLB reader, desktop/mobile overflow, JavaScript errors, and external network requests. It writes actual screenshots to `.candidate-tmp/site-captures/`.

These are software and artifact checks only. They do not validate engineering standards, physical roads, or downstream engine compatibility.
