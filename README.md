# SCORM Random Question Studio

A desktop authoring tool for creating branded, video-based SCORM courses with randomized quiz checkpoints. Built with Electron for macOS.

SCORM Random Question Studio helps instructional designers package MP4 videos or Vimeo links as SCORM 1.2 or SCORM 2004 courses. During playback, the generated player asks configurable multiple-choice questions at randomized checkpoints. Learners have 30 seconds to answer; a wrong answer or timeout restarts the current lesson.

![SCORM Random Question Studio authoring interface](docs/images/authoring-ui.png)

## Features

- **Multi-lesson video courses** using local MP4 files or Vimeo links
- **SCORM 1.2 and SCORM 2004 export** as LMS-ready `.zip` packages
- **Randomized quiz checkpoints** at configurable intervals
- **30-second answer timer** for every question
- **Lesson-level restart** after a wrong answer or timeout
- **Forward seeking disabled** while preserving rewind and progress tracking
- **Cross-lesson frequency control** so questions do not appear too close together
- **Progress persistence** through SCORM `suspend_data`
- **Completion reporting** when every lesson is completed
- **Storyline-style player designer** with presets, colors, fonts, layout, border radius, and logo branding
- **Live player preview** before exporting
- **Project save/open** as JSON files

## Player branding

The authoring app includes a visual player designer with four starting presets:

- Dark
- Corporate Blue
- Academy Warm
- Minimal Light

Every preset can be customized manually. Branding settings are embedded in the exported SCORM package through a generated `theme.css` file and an optional logo asset.

Supported logo formats: PNG, JPG, JPEG, SVG, and WebP.

![Example of a branded exported SCORM player](docs/images/branded-player.png)

## Download and run

Download the latest macOS build from the [GitHub Releases](https://github.com/canardu1/scorm-random-question-studio/releases) page.

1. Download `SCORM-Random-Question-Studio-macOS-arm64.zip`.
2. Extract the archive.
3. Open `SCORM Random Question Studio.app`.

> **macOS security note:** the current build is unsigned and not notarized. Depending on your Gatekeeper settings, macOS may show a warning when opening the app. Right-click the app and choose **Open**, or allow it from **System Settings → Privacy & Security**. Builds are intended for macOS Apple Silicon (`arm64`).

## Usage

1. Enter the course title and description.
2. Configure the maximum and minimum distance between questions.
3. Add one or more video lessons.
4. For each lesson, choose either a local MP4 file or a Vimeo URL.
5. Add a pool of multiple-choice questions for each lesson.
6. Mark the correct answer for every question.
7. Customize the player branding in the **Design player** section.
8. Export either a SCORM 1.2 or SCORM 2004 package.
9. Upload the generated `.zip` file to your LMS.

### Timing rules

- The maximum distance between questions can be configured up to **15 minutes**.
- The minimum distance defaults to **10 minutes** and cannot be lower than **5 minutes**.
- The minimum distance must be lower than the maximum distance.
- The frequency constraint is tracked across lesson boundaries, not only inside one video.

### Quiz behavior

- Questions are selected randomly from the lesson-specific question pool.
- Answer order is randomized.
- The learner has 30 seconds to answer.
- A correct answer resumes the video.
- A wrong answer or timeout restarts only the current lesson.
- Checkpoints are randomized again after a restart.

## Development

### Requirements

- macOS on Apple Silicon for the provided build configuration
- Node.js 22 or newer recommended
- npm

### Install dependencies

```bash
npm ci
```

### Run the desktop app

```bash
npm start
```

The start script explicitly unsets `ELECTRON_RUN_AS_NODE` because that variable is present on some development machines and prevents Electron from starting normally.

### Run tests

```bash
npm test
```

The test suite uses the bundled MP4 fixture, exports both SCORM versions, verifies the manifests, validates embedded course data, checks branding assets, and regression-tests zip overwrite behavior.

### Build the macOS app

```bash
npm run pack
```

The unsigned app is written to:

```text
dist/SCORM Random Question Studio-darwin-arm64/SCORM Random Question Studio.app
```

### Create the distributable macOS zip

```bash
npm run release:macos
```

The release archive is written to:

```text
dist/release/SCORM-Random-Question-Studio-macOS-arm64.zip
```

## Release deployment

GitHub Releases are the distribution channel for this desktop application.

A GitHub Actions workflow is included at `.github/workflows/release.yml`. Pushing a version tag such as `v1.0.0` runs the export tests, builds the macOS app, creates the distributable zip, and publishes it as a release asset.

See [docs/RELEASING.md](docs/RELEASING.md) for the complete release process.

## Project structure

```text
renderer/                 Electron authoring interface
src/main.js               Electron main process and IPC handlers
src/preload.js            Secure renderer API bridge
src/scormBuilder.js       SCORM validation, packaging, manifests, and theme export
src/theme-presets.js      Shared player presets, font stacks, and radius tokens
src/scorm-runtime/        Runtime player embedded in every exported SCORM package
test/export.test.js       Automated SCORM export regression tests
scripts/                  Local build and release helpers
docs/                     Documentation and README images
```

## Data model and privacy

Projects are stored locally in the browser storage of the desktop app and can also be saved as JSON project files. Local MP4 files and logo images are copied into exported packages only when you export a course.

The exported `course-data.js` file never contains the original local filesystem path of a logo. The logo is packaged as `assets/brand-logo.<extension>` instead.

Vimeo videos remain external and require an internet connection while learners use the exported course.

## Known limitations

- The current build targets macOS Apple Silicon only.
- The app is not signed or notarized with an Apple Developer certificate.
- Player fonts are curated system font stacks; custom font file embedding is not implemented yet.
- Vimeo playback depends on Vimeo availability, network access, and the privacy settings of the linked videos.

## License

The authoring application is licensed under [GNU GPL v3](LICENSE).

Exported SCORM packages are covered by the [Output Exception](LICENSE-output-exception), also included in each package as `RUNTIME-LICENSE.txt`: course authors may distribute generated packages, including the embedded player runtime, under terms of their choice, including proprietary terms. This exception applies only to generated output; the authoring application and derivative works of the authoring application remain GPLv3.

Copyright (c) 2025 canardu1
