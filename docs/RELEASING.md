# Release process

This project is distributed through GitHub Releases as an unsigned macOS Apple Silicon desktop app.

## Automated release with GitHub Actions

1. Confirm that the working tree is clean.
2. Confirm that tests pass locally:

   ```bash
   npm test
   ```

3. Update the version in `package.json` if needed.
4. Commit the version change.
5. Create and push a matching tag:

   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

6. The workflow in `.github/workflows/release.yml` will:
   - check out the repository;
   - install dependencies with `npm ci`;
   - run the SCORM export tests;
   - package the macOS app;
   - create `SCORM-Random-Question-Studio-macOS-arm64.zip`;
   - publish or update the GitHub Release for that tag;
   - upload the zip as a release asset.

## Manual release

Run the macOS build and zip steps locally:

```bash
npm ci
npm test
npm run release:macos
```

The archive is created at:

```text
dist/release/SCORM-Random-Question-Studio-macOS-arm64.zip
```

Upload that file to a GitHub Release.

## Signing and notarization

The current build pipeline produces an unsigned app. Before broad public distribution outside a controlled environment, configure Apple Developer signing and notarization. Typical production additions include:

- a Developer ID Application certificate;
- a valid `APPLE_TEAM_ID`;
- electron-builder or a custom `codesign` workflow;
- Apple notarization credentials or API key;
- Gatekeeper verification with `spctl` and `stapler`.

Do not commit certificates, passwords, API keys, or notarization credentials to this repository. Store them as GitHub Actions secrets.
