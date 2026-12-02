# STRATA branch preview deployment

Repository: jacobabrahammartin/strata-showcase
Feature: feature/cinematic-entrance
Module: modules/cinematic-entrance/
Workflow: .github/workflows/cinematic-entrance.yml
Expected URL: https://jacobabrahammartin.github.io/strata-showcase/cinematic-entrance/

Configure repository Settings > Pages > Build and deployment > Source: GitHub Actions. Check Settings > Environments > github-pages > Deployment branches and tags: allow feature/cinematic-entrance. Existing branch-published site should not be switched until the combined artifact build and smoke tests succeed. Run the feature workflow (push a new feature commit if manual dispatch is unavailable because the workflow is not on the default branch). The combined artifact copies the current main root index exactly and publishes the module under a subdirectory. Main source is never overwritten or merged. If production later changes, rerun the workflow against the updated main. To revert publishing configuration, select Deploy from a branch > main > / (root). No tokens or secrets are included.
