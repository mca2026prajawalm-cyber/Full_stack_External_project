# Case Study No. 44 – CATALOGCHECK – VALIDATING A JSON PRODUCT CATALOGUE UPLOADED BY SELLERS

## React.js edition

CATALOGCHECK checks a seller's product catalogue before its products are used by a handicrafts marketplace. Paste JSON, upload a file, or load a sample; validate it; read the problems; and download only the valid products.

**Outcome:** Faulty catalogues are reported precisely with meaningful error messages. Invalid JSON displays the parser's message. Readable catalogues display one row per product and a summary such as **1 valid, 2 invalid**.

## Technology stack

| Part | Technology and purpose |
| --- | --- |
| Frontend | React.js, JSX, functional components, and hooks |
| Appearance | CSS with a responsive layout |
| Development and build | Vite with the React plugin |
| Backend | Node.js and its built-in `node:http` module |
| Database | SQLite using Node.js `node:sqlite` (built-in) |
| Communication | Fetch API; the browser and API use the same origin |
| JSON and errors | `JSON.parse()`, `try...catch...finally`, and `ValidationError extends Error` |
| Clean export | `JSON.stringify(validProducts, null, 2)` and a browser `Blob` |
| Validation and HTTP testing | Node.js test runner and assertions |

The backend validates products and saves each validation run in a local SQLite database at `data/catalogcheck.sqlite`. The database stores the original catalogue text, validation report, status, product counts, and timestamp. The Saved validation history section in the React page lists recent runs. Use `GET /api/history` to list runs and `GET /api/history/:id` to retrieve a saved run. The database file is created automatically on first start; no separate database server or npm database package is required. Keep this local database file private because it contains the uploaded catalogue data.

## Run in VS Code

**Requirements:** Node.js **22.12 or newer**, npm, and a modern browser.

1. Extract the ZIP.
2. In VS Code, choose **File → Open Folder** and select `catalogcheck-react`, the folder containing `package.json`.
3. Choose **Terminal → New Terminal**.
4. Run:

   ```bash
   node --version
   npm --version
   npm ci
   npm run dev
   ```

5. Open **[http://localhost:3000](http://localhost:3000)**. Keep the terminal running.

`npm ci` installs the versions recorded in the lockfile. Run it when first setting up the project. To start again later, open the same folder and run `npm run dev`. Stop the application with **Ctrl+C**.

The development command runs the Node.js API and Vite together. You do not need a second server terminal. Open the HTTP address, rather than opening `index.html` directly.

Vite refreshes the React interface when frontend files change. If you edit `server.js` or `src/validator.js`, stop with Ctrl+C and run `npm run dev` again to load the backend changes.

### Other commands

| Command | Purpose |
| --- | --- |
| `npm test` | Run the automated Node.js tests |
| `npm run build` | Build the React frontend into `dist/` |
| `npm start` | Serve the built frontend and the API |
| `PORT=3001 npm run dev` | Use port 3001 on macOS/Linux if port 3000 is busy |

For the production build, run `npm run build` followed by `npm start`, then open `http://localhost:3000`.

`npm run check` runs the automated Node.js tests and production build.

See the [verification record](docs/TEST_RESULTS.md) for the recorded Node.js test and build results. Browser automation tooling is not included in this version.

## Use the website

1. Select **Valid catalogue**, or paste/upload your own JSON.
2. Click **Validate catalogue**. **Cmd+Enter** on macOS or **Ctrl+Enter** also validates from the editor.
3. Read the counts and the results table. Each invalid product lists its problems.
4. Correct the input and validate again. Editing clears the previous report and disables its download.
5. Click **Download clean JSON** to save `catalogue-clean.json`. Only products that pass every rule are included.

The maximum input size is **1 MiB of UTF-8 data**. Every successfully processed validation request, including malformed JSON reports, is saved in SQLite. Download is enabled only when the current report contains at least one valid product.

## Expected format and rules

```json
[
  {
    "sku": "POT-001",
    "name": "Terracotta Planter",
    "price": 450,
    "stock": 12,
    "category": "pottery"
  }
]
```

| Field | Rule |
| --- | --- |
| `sku` | Non-empty string, unique within the catalogue |
| `name` | String containing at least one non-whitespace character |
| `price` | Finite number greater than zero; `"450"` is a string and fails |
| `stock` | Non-negative safe integer; zero is allowed |
| `category` | Exactly `"pottery"`, `"textile"`, `"woodwork"`, or `"metal"` |

All occurrences of a duplicate SKU are invalid. Comparison is case-sensitive, and values are not automatically trimmed or converted. The SKU type and safe-integer stock check are explicit implementation decisions. Extra product properties are permitted; ordinary values pass through normal JavaScript JSON serialization. Arbitrary-precision numeric metadata is not guaranteed to round-trip unchanged.

An empty array `[]` is accepted with **0 valid, 0 invalid**, but has nothing to download. A top-level object produces a structure error. Non-object array items produce invalid product rows.

## Task 1: required sample inputs

| Input | Expected result |
| --- | --- |
| [samples/valid.json](samples/valid.json) | **4 valid, 0 invalid; 0 problems** |
| [samples/syntax-error.json](samples/syntax-error.json) | Missing-comma `SyntaxError`; original parser message and no product rows |
| [samples/five-violations.json](samples/five-violations.json) | **1 valid, 2 invalid; 5 problems** |

The faulty sample contains an empty name, a string price, negative stock, an unsupported category, and a zero price. Four problems belong to `TEX-002`; one belongs to `WOD-003`. Only `POT-001` is exported.

## Screenshots of the React application

### Valid catalogue

![React validator showing four valid products](docs/screenshots/valid-catalogue.png)

### Faulty catalogue

![React validator showing one valid product, two invalid products, and five problems](docs/screenshots/faulty-catalogue.png)

### JSON syntax error

![React validator displaying the original JSON parser error](docs/screenshots/syntax-error.png)

Parser wording can vary by Node.js version. The application preserves the backend runtime's message.

## Tasks 2 and 3: validation and error reporting

React sends the editor's text to `POST /api/validate`. In [src/validator.js](src/validator.js), `validateCatalog()` parses it inside `try`, verifies the array structure, counts SKUs, and checks every product.

`validateProduct()` collects a product's field problems and throws a **`ValidationError`** containing them. A per-product `catch` records those problems and continues. The outer `finally` calculates the report totals.

The outer handler uses `instanceof SyntaxError` for unreadable JSON and `instanceof ValidationError` for catalogue-structure failures. Unexpected exceptions are handled separately. React uses state to display the report and renders seller values as text through JSX.

## Task 4: clean download

The frontend serializes the accepted products using `JSON.stringify(validProducts, null, 2)`, adds a final newline, and downloads a JSON `Blob`. The `2` specifies two-space indentation. Serialization formats the already-filtered products; it does not validate them.

## Analytical answers

**Q1. Three differences between an object literal and JSON text:** JavaScript object literals may use unquoted identifier keys and single-quoted strings; JSON requires double quotes. JavaScript literals can contain expressions, methods, and values such as `undefined`; JSON supports only its data types. JavaScript allows comments and trailing commas; JSON forbids them.

**Q2. Why wrap `JSON.parse()` in `try...catch`?** User input may be malformed. Parsing then throws a `SyntaxError`. Catching it lets the application show the parser's message and keep the interface usable. Successful parsing still requires separate product-rule checks.

**Q3. When collect every error?** Collect independent problems in bulk uploads so the seller can fix several mistakes together. Stop when a prerequisite fails, such as unreadable JSON, because no reliable product array is available to inspect.

## Project files and further documentation

| Path | Responsibility |
| --- | --- |
| `index.html`, `src/main.jsx` | Browser entry and React mounting |
| `src/App.jsx`, `src/components/` | React page and interface components |
| `src/hooks/useCatalogue.js` | Input, request lifecycle, report state, and export |
| `src/client/catalogue-api.js` | Frontend API and export helpers |
| `src/styles.css` | Responsive styling |
| `src/validator.js` | Backend parsing, rules, custom error, and report |
| `src/database.js` | SQLite setup and validation-history queries |
| `data/catalogcheck.sqlite` | Locally persisted validation history (created at runtime) |
| `src/components/ValidationHistory.jsx` | Displays saved validation runs |
| `server.js` | HTTP API, Vite development integration, and production assets |
| `samples/`, `tests/` | Required inputs and automated tests |

- [React guide and setup troubleshooting](docs/REACT_GUIDE.md)
- [Simple explanations and viva questions](docs/EXPLANATION_AND_VIVA.md)
- [Verification record and testing scope](docs/TEST_RESULTS.md)

## Submission

Create a **public GitHub repository**, upload the source files, lockfile, root README, samples, tests, and `docs/` screenshots, and check that the images render. Exclude `node_modules`. Add the public repository URL to **LISA against Case Study No. 44**. Publication and LISA submission are separate account actions; this project does not perform them automatically.
