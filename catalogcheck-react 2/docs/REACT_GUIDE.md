# CATALOGCHECK React.js — Setup and implementation guide

## 1. What this project does

CATALOGCHECK helps a seller check a list of products before using it in a marketplace. The seller supplies JSON text. The app reports unreadable JSON, checks each readable product, and exports only accepted products.

The frontend is built with React. The backend uses Node.js's built-in HTTP module. Validation rules are enforced on the backend, and the frontend displays the returned report. SQLite (`node:sqlite`) stores each original catalogue and validation report in `data/catalogcheck.sqlite`; the page shows recent saved validation runs.

## 2. Technology stack

| Technology | Role in this project |
| --- | --- |
| React.js and React DOM | Build and render the browser interface from components and state |
| JSX | Describe the interface inside JavaScript component files |
| CSS | Layout, typography, colour, responsive behaviour, and visible status styles |
| Vite and its React plugin | Process JSX, update the development page, and create production assets |
| Node.js `node:http` | Receive API requests and serve the application |
| SQLite (`node:sqlite`) | Persist validation history in `data/catalogcheck.sqlite` |
| Fetch API | Send catalogue text to the backend and receive a JSON report |
| JavaScript JSON APIs | Parse input and generate the clean download |
| Node.js test runner | Run validation and HTTP tests |
| npm | Install dependencies and run the project's scripts |

React is the UI library, while Vite is a development/build tool. The backend's `JSON.parse()` and product checks decide whether products pass.

## 3. First run on your MacBook

### Step 1: extract and open the project

Double-click the downloaded ZIP. In VS Code, choose **File → Open Folder** and select `catalogcheck-react`. You should see `package.json`, `server.js`, `src`, and `samples` in the Explorer.

### Step 2: open a terminal

Choose **Terminal → New Terminal** in VS Code. The terminal should be in the folder containing `package.json`.

Check the installed tools:

```bash
node --version
npm --version
```

Use Node.js **22.12 or newer**. If `node` is unavailable or too old, install a supported version from [nodejs.org](https://nodejs.org/en/download), close and reopen VS Code, then check again.

### Step 3: install dependencies

```bash
npm ci
```

This installs the versions recorded in `package-lock.json`. The project now uses React and Vite, so this installation step is required. Wait until the command finishes successfully.

### Step 4: start development mode

```bash
npm run dev
```

Open **http://localhost:3000**. The terminal stays busy because the server is running. Keep it open while using the app.

The command starts the Node.js server with Vite integrated into it. The page and validation API share the same address, so you do not need separate frontend and backend terminals.

### Step 5: stop or restart

Press **Ctrl+C** inside the server terminal to stop it. After restarting your laptop, open the project folder in VS Code and run:

```bash
npm run dev
```

You normally do not need to reinstall packages after every restart. Run `npm ci` again if dependencies have been removed or you are setting up a fresh copy.

During development, Vite automatically refreshes changes to the React interface. Backend changes in `server.js` or `src/validator.js` require stopping and restarting `npm run dev`.

## 4. Production build

Development mode helps while changing code. To create and run the built application:

```bash
npm run build
npm start
```

`npm run build` creates the `dist` folder. `npm start` serves that frontend and the validation API at **http://localhost:3000**. Rebuild after changing frontend files if you want the production page to include those changes.

This project uses a custom JSON API. It does not include Swagger; use the website or the `curl` example below to try the API.

## 5. Commands and common problems

| Situation | Action |
| --- | --- |
| Run the app while developing | `npm run dev` |
| Run automated Node.js tests | `npm test` |
| Run tests and build together | `npm run check` |
| Build React assets | `npm run build` |
| Run the built app | `npm start` |
| Stop the running server | Press **Ctrl+C** in its terminal |
| Port 3000 is already used | Stop the previous server, or use `PORT=3001 npm run dev` on macOS/Linux and open `http://localhost:3001` |
| `package.json` cannot be found | Open the correct project folder or `cd` into the directory containing that file |
| A dependency cannot be found | Stop the server, run `npm ci`, then start it again |
| Node.js version is unsupported | Install Node.js 22.12 or newer and reopen the terminal |
| Production frontend is missing | Run `npm run build` before `npm start` |
| The page is blank after opening a file directly | Start the server and use the HTTP address; do not open `index.html` with `file://` |
| Production changes are not visible | Stop the server, run `npm run build`, start it, and refresh |
| Validation cannot reach the server | Confirm the server terminal is still running and use its displayed HTTP address |

In Windows PowerShell, set `$env:PORT=3001` before running the desired start command if you need another port.

Browser automation tooling is not included. The `npm run check` command runs the Node.js tests and production build.

## 6. Website walkthrough

1. Start the app and open its browser address. The editor initially contains the valid sample; it has not yet been checked.
2. Click **Validate catalogue**. The report should show **4 valid, 0 invalid** and four product rows.
3. Click **Download clean JSON**. Open the downloaded `catalogue-clean.json` in VS Code and inspect its indentation and four products.
4. Click **Syntax error**, then validate. A missing comma prevents parsing, so the report shows the parser's message and does not show product rows.
5. Click **Five rule violations**, then validate. Read **1 valid, 2 invalid**, with five individual problems.
6. Download again. Only `POT-001` should be present because it is the only accepted product in that input.
7. Edit a value. The previous report is cleared and download is disabled until you validate again.
8. Use **Upload JSON** to choose your own file, or replace the text by pasting it. Loading a file does not itself validate it.
9. Use **Clear** to start a fresh input. Empty text is not valid JSON; an intentionally empty catalogue is written as `[]`.

The editor supports **Cmd+Enter** on macOS or **Ctrl+Enter** to validate. Input size is measured as UTF-8 bytes, with a maximum of 1 MiB. File reading, request failures, and parser errors should produce a visible message instead of leaving controls permanently busy.

## 7. Architecture and data flow

| Stage | What happens |
| --- | --- |
| Input | React stores the editor's current JSON text in state |
| Request | The frontend sends raw text to `POST /api/validate` |
| Parsing | The backend calls `JSON.parse()` inside `try` |
| Structure | The parsed value must be an array |
| Rules | A first pass counts SKUs; each product is then checked |
| Report | All rows, problems, accepted products, and totals are returned as JSON |
| Display | React renders the report using the new state |
| Download | The frontend serializes accepted products and creates a file |

Syntax failure ends the attempt before product checks, because there is no reliable parsed array. A top-level shape error also prevents product checks. Individual product failures are collected so the remaining products can still be checked.

## 8. How React is used

### Components

`src/main.jsx` mounts the application with React DOM. `src/App.jsx` composes smaller interface components from `src/components`. The editor, rule checklist, and validation report have separate responsibilities, which makes them easier to understand and change.

### State and events

`useState` holds values that affect what the user sees, such as the input text, report, and busy state. Event handlers respond to typing, button clicks, and file selection. Updating state causes React to render the matching interface.

The textarea is controlled: its displayed value comes from state and its change handler updates that state. The results are derived from the current report rather than manually appended to a table using DOM commands.

### Props

Props pass data and event handlers from a parent component to a child. For example, the report receives the validation result, while the editor receives the text and a handler for changes. Children display their inputs or call the provided handlers.

### Refs and cleanup

`useRef` is useful for values that should persist without triggering a render, including request tracking and DOM references. `useEffect` can install cleanup so an active request is cancelled when the relevant component is unmounted. These techniques help stop an older asynchronous result from replacing newer input.

### The custom hook

`src/hooks/useCatalogue.js` groups catalogue-related state and actions: source selection, file loading, validation, clearing a stale report, and export. `src/client/catalogue-api.js` holds frontend helpers. This keeps request-handling details separate from most presentation markup.

### Safe text rendering

Seller-provided values are rendered as JSX text. They are not passed to `dangerouslySetInnerHTML` or evaluated as code. A product name that resembles an HTML tag should appear as text.

## 9. Backend error handling

The assignment's custom error is defined in `src/validator.js`:

```javascript
export class ValidationError extends Error {
  constructor(message, errors = [], code = "VALIDATION_FAILED") {
    super(message);
    this.name = "ValidationError";
    this.code = code;
    this.errors = errors;
  }
}
```

`validateProduct()` throws this error after collecting all failed fields. The per-product handler saves its `errors` array in that product's row. The outer handler distinguishes errors using `instanceof`:

```javascript
if (error instanceof SyntaxError) {
  // The JSON text could not be parsed.
} else if (error instanceof ValidationError) {
  // The catalogue structure breaks the application rules.
} else {
  throw error;
}
```

The validator's `finally` calculates totals after the attempted operation. The frontend uses cleanup logic to restore its busy state after requests finish or fail. Returning from `finally` is avoided because it can hide an error or another return value.

## 10. API reference

| Endpoint | Request | Response |
| --- | --- | --- |
| `GET /api/health` | No body | Backend health information |
| `POST /api/validate` | Raw catalogue text with `text/plain` or `application/json` | Validation report |

Send the catalogue itself, not an extra object such as `{"catalogue": [...]}`.

```bash
curl -X POST http://localhost:3000/api/validate \
  -H "Content-Type: text/plain" \
  --data-binary @samples/valid.json
```

| Status | Meaning |
| --- | --- |
| `200` | Array was read and checked; individual products may still be invalid |
| `400` | JSON syntax or top-level structure failed |
| `413` | Request exceeds 1 MiB |
| `415` | Unsupported content type |
| `500` | Unexpected server failure |

The report includes `status`, `rows`, `summary`, `validProducts`, and `error`. Each row carries its one-based index, original parsed product, validity, and field errors. Syntax/structure failures have no product rows; the UI shows the catalogue-level error instead of treating zero counts as successful validation.

## 11. Scope and submission

This case study validates and exports a catalogue. It does not create marketplace listings, accept payments, authenticate sellers, or save an upload history. Potential future additions include accounts, a database, an approval workflow, and business-specific SKU formats.

For submission, use the root README, source files, samples, tests, and new React screenshots in a public GitHub repository. Check the README image links and add that repository URL to LISA. Read `TEST_RESULTS.md` for the exact verified scope of this build.

## Official learning references

- [React: Describing the UI](https://react.dev/learn/describing-the-ui)
- [React: Adding interactivity](https://react.dev/learn/adding-interactivity)
- [React: Managing state](https://react.dev/learn/managing-state)
- [Vite guide](https://vite.dev/guide/)
- [MDN: JSON.parse()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse)
- [MDN: JSON.stringify()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify)
- [Node.js HTTP API](https://nodejs.org/api/http.html)
