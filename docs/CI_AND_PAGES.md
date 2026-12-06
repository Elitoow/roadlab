# CI and GitHub Pages preparation

The CI workflow uses pinned GitHub Actions, minimal `contents: read` permissions and locked npm dependencies. It runs Node tests, JavaScript syntax checks, builds the static allowlist, then runs Chromium against that static output under `/roadlab/`.

The Pages workflow is manual (`workflow_dispatch`) and separate from CI. It builds the same static allowlist and uploads only `site/`. No workflow is triggered here and no remote deployment has been performed. Pages is expected to work as a static site with no Python backend; Python is used only by the independent test reader and optional local static server.

The workflow file and successful local validation do not imply GitHub CI or Pages has run. A future owner-authorized publication must confirm the actual remote job and URL.
