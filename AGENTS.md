# Project operational notes

- Start the desktop app: `npm start`
- Run SCORM export tests: `npm test`
- Build the macOS arm64 app: `npm run pack` (output in `dist/`)
- On this machine, `ELECTRON_RUN_AS_NODE=1` is already present in the environment. For that reason, `npm start` uses `env -u ELECTRON_RUN_AS_NODE electron .`. Do not remove that prefix; otherwise Electron starts in Node mode and `app` is undefined.
- The test suite uses the bundled MP4 fixture in `test/fixtures/` and verifies both SCORM 1.2 and SCORM 2004 packages.
- The player designer uses `src/theme-presets.js` in both the renderer and the SCORM builder. Keep presets, fonts, and radius tokens synchronized in that file.
- Exported branding generates `theme.css` and copies the logo to `assets/brand-logo.<ext>`; the local logo path must never be written to `course-data.js`.
- To recreate the macOS release zip while preserving app symlinks: `node scripts/create-release-zip.js` after `npm run pack`, or run `npm run release:macos`.
