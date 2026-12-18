# CATALOGCHECK React.js — Simple explanation and viva preparation

## 1. A short explanation to say in your viva

> CATALOGCHECK is a full stack application that checks a seller's product catalogue. I used React for the frontend and Node.js for the backend. A seller can paste or upload JSON. The backend safely parses the text, checks every product against five rules, and returns a detailed report. The seller can then download only the valid products as formatted JSON.

## 2. Technology stack in simple words

| Technology | Simple explanation |
| --- | --- |
| React.js | Builds the page from reusable UI components |
| React DOM | Renders those components in the browser |
| JSX | Lets component code describe the interface using markup-like syntax |
| JavaScript | Handles events, state, requests, validation, and JSON |
| CSS | Controls the page's appearance and responsive layout |
| Vite | Runs the frontend development tools and builds browser assets |
| Node.js `node:http` | Runs the backend server and receives requests |
| SQLite (`node:sqlite`) | Saves validation runs in a local database file |
| Fetch API | Sends input from the browser to the backend |
| `JSON.parse()` | Converts JSON text into a JavaScript value |
| `JSON.stringify()` | Converts accepted product data back into JSON text |
| Node.js tests | Check validation logic and API responses |

The current validation request is processed in memory, and each completed report plus its original catalogue text is saved persistently in SQLite (`data/catalogcheck.sqlite`). The React page displays recent saved runs.

## 3. Start the project in VS Code

1. Extract the ZIP and open `catalogcheck-react` in VS Code.
2. Open **Terminal → New Terminal** in the folder containing `package.json`.
3. On the first run, execute:

   ```bash
   node --version
   npm ci
   npm run dev
   ```

4. Use Node.js **22.12 or newer**.
5. Open **http://localhost:3000** and keep the terminal running.
6. Stop with **Ctrl+C**. To start after restarting your laptop, open the same folder and run `npm run dev` again.

Useful commands:

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies |
| `npm run dev` | Start the React development app and backend together |
| `npm test` | Run Node.js automated tests |
| `npm run build` | Create the production React build |
| `npm start` | Serve the production build and backend |
| `npm run check` | Run Node.js tests and build |

For a production demonstration, run `npm run build` before `npm start`. If port 3000 is busy on macOS, use `PORT=3001 npm run dev` and open `http://localhost:3001`. The project has a custom API and does not include Swagger.

## 4. Workflow to remember

1. The seller enters catalogue text in the React editor.
2. The frontend sends the text to `POST /api/validate`.
3. The backend calls `JSON.parse()` inside `try`.
4. If parsing fails, the handler returns the original `SyntaxError` message.
5. If parsing succeeds, the backend verifies that the value is an array.
6. It counts SKUs and checks each product's five fields.
7. It collects all product problems, accepted products, and summary counts.
8. React receives the report, updates state, and renders the results.
9. The clean download serializes only the accepted products.

## 5. Five product rules

| Field | Rule | Example of an invalid value |
| --- | --- | --- |
| `sku` | Non-empty unique string | A second product with the same SKU |
| `name` | Non-empty string | `""` or whitespace-only text |
| `price` | Finite number greater than zero | `"450"`, `0`, or `-1` |
| `stock` | Non-negative safe integer | `-2`, `1.5`, or `"12"` |
| `category` | One of four exact allowed strings | `"plastic"` or `"Pottery"` |

Allowed categories: **pottery, textile, woodwork, metal**.

SKU comparisons are case-sensitive. Every occurrence of a duplicated SKU is invalid. The validator checks the supplied values without automatically correcting their types or trimming their stored text.

## 6. The three required samples

| Sample | Expected result | Explanation |
| --- | --- | --- |
| Valid catalogue | 4 valid, 0 invalid | All four products pass, including one with zero stock |
| Syntax error | Parser message; no product rows | A missing comma makes the JSON unreadable |
| Five rule violations | 1 valid, 2 invalid, 5 problems | Two products contain five field problems in total |

The five problems are an empty name, a price written as a string, negative stock, an unsupported category, and a price of zero. Four occur on product 2 and one on product 3. The clean download includes only product 1, `POT-001`.

Fixing all five problems in that sample produces three valid products. The separate valid sample has four products, so the two files do not have the same total.

## 7. React questions and answers

### 1. Why did you use React?

React lets me divide the interface into components and describe the page using state. The editor, rule checklist, and report each have a clear responsibility. When a report changes, React updates the displayed result.

### 2. What is a component?

A component is a reusable function that returns part of the interface. It can receive data through props and respond to events. This project separates the editor, checklist, and report into components.

### 3. What is JSX?

JSX is syntax used to describe UI elements inside JavaScript. It resembles HTML but is transformed by the build tools. For example, a component may return a button containing a JavaScript value.

### 4. What is state?

State is data a component remembers that can affect its display. This project uses state for the editor text, validation report, notices, and loading status. Updating state asks React to render the updated UI.

### 5. What does `useState` do?

It gives a component a state value and a function for updating that value. The editor's current text is an example of information that belongs in state.

### 6. What is a controlled textarea?

Its `value` comes from React state, and its change handler updates that state. This keeps the visible editor text and the value submitted for validation in sync.

### 7. What are props?

Props are inputs passed from a parent component to a child. They can contain data, such as a report, or callbacks, such as the function to call when a user presses Validate.

### 8. What does `useRef` do?

It remembers a value between renders without causing another render when that value changes. It can store a DOM reference or track the current request so an older response is not mistaken for the latest one.

### 9. Why use effect cleanup?

Cleanup can cancel work or remove listeners when a component is unmounted or an effect is replaced. Cancelling a request helps avoid processing a response that is no longer needed.

### 10. What is a custom hook?

A custom hook is a function that combines reusable React state and related logic. `useCatalogue()` groups the catalogue input, validation request lifecycle, report, and export actions.

### 11. How is this different from the earlier plain JavaScript version?

The earlier frontend manually selected and updated DOM elements. The React version stores UI data in state and uses components to describe the matching page. The backend catalogue rules still belong in the validator.

### 12. Why do rendered lists need keys?

Keys help React identify list items between renders. The report has a position-based row index from the backend. A submitted SKU should not be assumed unique for rendering because detecting duplicates is part of this application.

### 13. What is Vite's role?

Vite processes the React frontend during development and produces optimized browser files during a build. It does not decide whether a catalogue is valid.

### 14. Where does validation run?

The product rules run on the Node.js backend. React sends text to that backend and displays its report. This also allows other clients to call the same validation API.

## 8. JSON and validation questions and answers

### 15. What is JSON?

JSON stands for JavaScript Object Notation. It is a text format for exchanging structured data. It supports objects, arrays, strings, numbers, booleans, and `null`.

### 16. Why is the catalogue an array?

An array represents the product list. Each array item should be a product object, allowing the validator to produce one result row per item.

### 17. What does `JSON.parse()` return?

It returns the JavaScript value represented by the input text. That could be an array, object, string, number, boolean, or `null`. The project therefore checks `Array.isArray()` after parsing.

### 18. How do `SyntaxError` and `ValidationError` differ?

`SyntaxError` means JSON text could not be read, such as when a comma is missing. `ValidationError` means readable data breaks the catalogue's structure or product rules. The backend distinguishes them using `instanceof`.

### 19. Why define `ValidationError extends Error`?

It gives expected rule failures a recognizable type and lets one error carry a list of field problems. The handler does not have to guess the error type from its message wording.

### 20. What does `super(message)` do?

It calls the parent `Error` constructor and initializes the message. A derived constructor must call `super()` before using `this`.

### 21. Where is `ValidationError` thrown?

`validateProduct()` throws it when a product is not an object or one or more field rules fail. `validateCatalog()` also throws it when the parsed top-level value is not an array.

### 22. How can validation continue after an invalid product?

Each product check has its own `try...catch`. The handler stores that product's problems in the row, then the loop moves to the next product.

### 23. Why is `finally` used?

It runs after the attempted operation, whether it succeeds or fails. The validator uses it to calculate totals. The frontend restores its busy controls after request completion. Returning from `finally` is avoided because it can override another return or hide an exception.

### 24. Why is `"450"` rejected as a price?

Quotation marks make it a string. The rule requires a finite number greater than zero. The project checks the actual type instead of silently converting it.

### 25. Why allow stock zero but reject price zero?

The rules permit non-negative stock, so an out-of-stock product can still be a valid record. The price must be strictly greater than zero.

### 26. How are duplicate SKUs found?

A `Map` counts each non-empty string SKU before product validation. A count above one means every product with that SKU is invalid. No occurrence automatically wins.

### 27. What happens for `[]` and `{}`?

`[]` is a valid empty catalogue, with zero valid and zero invalid products; download remains disabled. `{}` is valid JSON but the wrong catalogue structure, so it produces a structure error.

### 28. Why can two invalid products have five problems?

The invalid-product count counts records. The problem count counts failed rules. One record can fail several rules at once.

### 29. What does `JSON.stringify(validProducts, null, 2)` mean?

The first argument selects the already-accepted products. `null` means there is no custom replacer. `2` requests two-space indentation. This converts the selected data into readable JSON text; it does not perform the validation.

### 30. How does the file download work?

The frontend creates JSON text, adds a final newline, puts it in a `Blob`, and uses an object URL to trigger the browser's file download. It releases the temporary URL afterward.

### 31. Why clear results after the input changes?

An old report describes the previous text. Clearing it and disabling its download prevents exporting an old catalogue as though it had been generated from the new input.

### 32. How is seller HTML displayed safely?

React renders seller values as JSX text. The application does not use `dangerouslySetInnerHTML` for those values, so a name resembling an HTML tag is displayed as text.

## 9. Backend, testing, and scope questions

### 33. What makes this a full stack application?

It has a React browser frontend and a Node.js server backend. They communicate through HTTP. The frontend gathers input and displays results; the backend validates the input.

### 34. Why may the API return HTTP 200 for invalid products?

The server successfully read the array and completed the product checks. Its report describes which products failed. A syntax or top-level structure failure returns HTTP 400.

### 35. Why impose an upload limit?

The maximum of 1 MiB bounds the input held and processed by the application. The server checks it independently of the browser, including uploads sent without `Content-Length`.

### 36. What do the tests check?

The Node.js tests check rule logic and HTTP behaviour. The Node.js tests check validation logic and HTTP behaviour. Consult `TEST_RESULTS.md` for the recorded test results; run the tests again before presenting.

### 37. What should happen if the server is unreachable?

The frontend should display a request error, clear any stale export, and restore its controls. A network problem is different from a product-rule failure.

### 38. Which database is used and why?

The project uses SQLite through Node.js built-in `node:sqlite`. SQLite is lightweight and stores data in a local file, so a separate database server is not needed. Every validation run saves the original catalogue, its report, status, product counts, issue count, and timestamp. The history is available through the Saved validation history section and the `/api/history` endpoint.

### 39. What are the limitations?

The app does not include seller accounts, listing publication, or payment processing. The local SQLite database is intended for this single-instance case-study demo, not concurrent multi-user production hosting. JavaScript number precision also applies to numeric data; required price and stock fields use finite-number and safe-integer checks.

### 40. What would you add next?

Possible improvements include seller login, searching and deleting saved validation runs, business-specific SKU formats, and an approval workflow before products are published.

## 10. Required analytical answers

### Q1. Three differences between a JavaScript object literal and JSON text

| Difference | JavaScript object literal | JSON text |
| --- | --- | --- |
| Quotes | May use unquoted identifier keys and single-quoted strings | Requires double-quoted property names and strings |
| Values | Can include expressions, methods, functions, and `undefined` | Restricted to JSON data types |
| Syntax extras | Allows comments and trailing commas | Forbids comments and trailing commas |

### Q2. Why wrap `JSON.parse()` in `try...catch` for user input?

User input can be incomplete or malformed. `JSON.parse()` throws `SyntaxError` in that case. Catching it lets the application show a useful message and continue accepting corrections rather than letting an unhandled exception interrupt the operation.

### Q3. When should all errors be collected?

When independent checks can proceed and the user benefits from fixing multiple problems together, such as a bulk product upload. Stop when a prerequisite fails: malformed JSON cannot be checked as a reliable array until its syntax is repaired.

## 11. Five-minute demonstration plan

1. Start with `npm run dev` and open the browser address.
2. Explain the React frontend and Node.js backend in one sentence.
3. Validate the valid sample and show four accepted products.
4. Validate the syntax-error sample and explain the parser message.
5. Validate the five-violations sample and explain the difference between products and problems.
6. Download clean JSON and show that only `POT-001` remains.
7. Edit the input and show that the old download is disabled.
8. Open `App.jsx`, `useCatalogue.js`, and `validator.js` to explain components, state, and validation.
9. Run `npm test` in another terminal and explain the observed results.
10. Show the GitHub README, screenshots, and source when the repository has been published.

## Official revision references

- [React Learn](https://react.dev/learn)
- [Vite guide](https://vite.dev/guide/)
- [MDN JSON](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON)
- [MDN try...catch](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/try...catch)
- [MDN Error](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error)
- [Node.js test runner](https://nodejs.org/api/test.html)
