# CATALOGCHECK SQLite database

## Why SQLite?

SQLite is a lightweight relational database included with supported Node.js versions through `node:sqlite`. It stores the database in a local file, so this case-study app does not need a separately installed database server or an extra npm dependency.

## Database file

The application creates `data/catalogcheck.sqlite` automatically when the Node.js server starts. The `data/` directory and database file do not need to be created manually. The generated database, write-ahead log, and shared-memory files are excluded from Git.

## Table: `validation_runs`

| Column | Purpose |
| --- | --- |
| `id` | Auto-incremented primary key |
| `created_at` | UTC timestamp of the validation |
| `status` | `valid`, `invalid`, `syntax-error`, or `structure-error` |
| `total_products` | Number of product rows checked |
| `valid_products` | Number of accepted products |
| `invalid_products` | Number of rejected products |
| `issues` | Total product validation issues |
| `catalogue_json` | Original submitted catalogue text |
| `report_json` | Complete validation report as JSON text |

## API endpoints

- `GET /api/history` — list the latest 20 validation runs.
- `GET /api/history/:id` — retrieve a saved run, including its original catalogue and full report.
- `POST /api/validate` — validate submitted text and save the result to SQLite.

## Data flow

1. React sends catalogue text to `POST /api/validate`.
2. Node.js runs the existing validation rules.
3. The backend inserts the original text and report into `validation_runs`.
4. The API returns the report with its database `historyId`.
5. React refreshes the Saved validation history table using `GET /api/history`.

The database contains uploaded catalogue data. Do not expose this local demo server to untrusted users or commit the generated database file to a public repository.
