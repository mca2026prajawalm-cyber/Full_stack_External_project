# CATALOGCHECK — Verification record

This document records the Node.js test and production-build checks for the current project. Playwright and browser automation tests have been removed from this version.

## Run the checks

From the folder containing `package.json`, run:

```bash
npm ci
npm test
npm run build
```

Or run both checks together:

```bash
npm run check
```

The Node.js test suite covers catalogue validation and the HTTP API, including SQLite persistence and history retrieval.

## Browser testing scope

No Playwright configuration, Playwright dependency, or Playwright browser test files are included. The application can still be opened and tested manually in Chrome, Safari, Firefox, or another modern browser.
