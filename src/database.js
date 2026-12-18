import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Create the local SQLite database and its validation-history table. */
export function openCatalogueDatabase(databasePath) {
  mkdirSync(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS validation_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL,
      total_products INTEGER NOT NULL,
      valid_products INTEGER NOT NULL,
      invalid_products INTEGER NOT NULL,
      issues INTEGER NOT NULL,
      catalogue_json TEXT NOT NULL,
      report_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_validation_runs_created_at
      ON validation_runs(created_at DESC);
  `);
  return database;
}

export function saveValidationRun(database, catalogueText, report) {
  const result = database.prepare(`
    INSERT INTO validation_runs (
      created_at, status, total_products, valid_products, invalid_products,
      issues, catalogue_json, report_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    new Date().toISOString(),
    report.status,
    report.summary.total,
    report.summary.valid,
    report.summary.invalid,
    report.summary.issues,
    catalogueText,
    JSON.stringify(report),
  );
  return Number(result.lastInsertRowid);
}

export function listValidationRuns(database, limit = 20) {
  return database.prepare(`
    SELECT id, created_at AS createdAt, status,
      total_products AS total, valid_products AS valid,
      invalid_products AS invalid, issues
    FROM validation_runs ORDER BY id DESC LIMIT ?
  `).all(limit);
}

export function getValidationRun(database, id) {
  const row = database.prepare(`
    SELECT id, created_at AS createdAt, status,
      total_products AS total, valid_products AS valid,
      invalid_products AS invalid, issues,
      catalogue_json AS catalogue, report_json AS report
    FROM validation_runs WHERE id = ?
  `).get(id);
  if (!row) return null;
  return { ...row, report: JSON.parse(row.report) };
}
