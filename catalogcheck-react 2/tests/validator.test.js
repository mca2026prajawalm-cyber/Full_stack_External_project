import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ALLOWED_CATEGORIES,
  ValidationError,
  validateCatalog,
  validateProduct,
} from "../src/validator.js";

const sample = (name) => readFileSync(new URL(`../samples/${name}`, import.meta.url), "utf8");
const product = (changes = {}) => ({
  sku: "POT-001",
  name: "Terracotta Planter",
  price: 450,
  stock: 12,
  category: "pottery",
  ...changes,
});
const reportFor = (products) => validateCatalog(JSON.stringify(products));

test("valid fixture returns four valid products and a finalized summary", () => {
  const report = validateCatalog(sample("valid.json"));
  assert.equal(report.status, "valid");
  assert.equal(report.error, null);
  assert.deepEqual(report.summary, { total: 4, valid: 4, invalid: 0, issues: 0 });
  assert.deepEqual(report.validProducts, JSON.parse(sample("valid.json")));
  assert.deepEqual(report.rows.map((row) => row.index), [1, 2, 3, 4]);
});

test("syntax fixture reports the parser's exact message without product rows", () => {
  const raw = sample("syntax-error.json");
  let parserMessage;
  try {
    JSON.parse(raw);
  } catch (error) {
    parserMessage = error.message;
  }
  const report = validateCatalog(raw);
  assert.equal(report.status, "syntax-error");
  assert.deepEqual(report.error, {
    name: "SyntaxError", message: parserMessage, code: "INVALID_JSON",
  });
  assert.deepEqual(report.rows, []);
  assert.deepEqual(report.validProducts, []);
  assert.deepEqual(report.summary, { total: 0, valid: 0, invalid: 0, issues: 0 });
});

test("rule fixture contains exactly five problems across two invalid products", () => {
  const report = validateCatalog(sample("five-violations.json"));
  assert.equal(report.status, "invalid");
  assert.deepEqual(report.summary, { total: 3, valid: 1, invalid: 2, issues: 5 });
  assert.deepEqual(report.rows[1].errors.map((error) => error.field), [
    "name", "price", "stock", "category",
  ]);
  assert.deepEqual(report.rows[2].errors.map((error) => error.field), ["price"]);
  assert.equal(report.validProducts[0].sku, "POT-001");
});

test("ValidationError extends Error and carries every product problem", () => {
  assert.throws(() => validateProduct(product({ name: " ", price: 0 })), (error) => {
    assert.ok(error instanceof Error);
    assert.ok(error instanceof ValidationError);
    assert.equal(error instanceof SyntaxError, false);
    assert.equal(error.name, "ValidationError");
    assert.equal(error.errors.length, 2);
    return true;
  });
});

test("every occurrence of a duplicate SKU is invalid and excluded from export", () => {
  const report = reportFor([
    product(),
    product({ name: "Different product with same SKU" }),
    product({ sku: "POT-002" }),
  ]);
  assert.deepEqual(report.summary, { total: 3, valid: 1, invalid: 2, issues: 2 });
  assert.equal(report.rows[0].errors[0].code, "DUPLICATE_SKU");
  assert.equal(report.rows[1].errors[0].code, "DUPLICATE_SKU");
  assert.deepEqual(report.validProducts.map((item) => item.sku), ["POT-002"]);
});

test("an otherwise invalid row still makes its shared SKU a duplicate", () => {
  const report = reportFor([product(), product({ price: 0 })]);
  assert.equal(report.summary.invalid, 2);
  assert.equal(report.summary.issues, 3);
  assert.deepEqual(report.validProducts, []);
});

test("SKU uniqueness is exact and case-sensitive", () => {
  const report = reportFor([
    product({ sku: "craft-1" }),
    product({ sku: "CRAFT-1" }),
    product({ sku: " craft-1 " }),
  ]);
  assert.equal(report.summary.valid, 3);
});

test("prototype-like SKU values are handled safely by Map", () => {
  const report = reportFor([
    product({ sku: "__proto__" }),
    product({ sku: "constructor" }),
    product({ sku: "toString" }),
    product({ sku: "__proto__" }),
  ]);
  assert.deepEqual(report.summary, { total: 4, valid: 2, invalid: 2, issues: 2 });
});

test("empty arrays are valid with zero products", () => {
  const report = validateCatalog("[]");
  assert.equal(report.status, "valid");
  assert.deepEqual(report.summary, { total: 0, valid: 0, invalid: 0, issues: 0 });
  assert.deepEqual(report.validProducts, []);
});

test("valid JSON of the wrong top-level shape is a ValidationError", () => {
  for (const raw of ["{}", "null", "42", '"text"', "true"]) {
    const report = validateCatalog(raw);
    assert.equal(report.status, "structure-error", raw);
    assert.equal(report.error.name, "ValidationError", raw);
    assert.equal(report.error.code, "CATALOGUE_NOT_ARRAY", raw);
    assert.equal(report.summary.total, 0, raw);
    assert.deepEqual(report.validProducts, [], raw);
  }
});

test("null, arrays and primitive product entries get one clear row error each", () => {
  const report = reportFor([null, [], 42, "text", true]);
  assert.deepEqual(report.summary, { total: 5, valid: 0, invalid: 5, issues: 5 });
  for (const row of report.rows) {
    assert.equal(row.errors[0].code, "INVALID_PRODUCT");
  }
});

test("an empty product reports all five missing fields", () => {
  const report = reportFor([{}]);
  assert.equal(report.summary.issues, 5);
  assert.deepEqual(report.rows[0].errors.map((error) => error.field), [
    "sku", "name", "price", "stock", "category",
  ]);
});

test("SKU must be a non-empty string", () => {
  for (const sku of ["", "  ", 123, null, false]) {
    const report = reportFor([product({ sku })]);
    assert.equal(report.rows[0].errors[0].code, "INVALID_SKU");
    assert.equal(report.summary.issues, 1);
  }
});

test("name rejects whitespace, numbers, booleans and null", () => {
  for (const name of ["", " \n\t ", 123, false, null]) {
    const report = reportFor([product({ name })]);
    assert.equal(report.rows[0].errors[0].code, "INVALID_NAME");
    assert.equal(report.summary.issues, 1);
  }
});

test("price requires a positive number without coercing strings or booleans", () => {
  for (const price of [0, -1, "450", true, false, null]) {
    const report = reportFor([product({ price })]);
    assert.equal(report.rows[0].errors[0].code, "INVALID_PRICE");
    assert.equal(report.summary.issues, 1);
  }
  assert.equal(reportFor([product({ price: 0.01 })]).summary.valid, 1);
});

test("a syntactically valid overflowing number is a price rule violation", () => {
  const raw = JSON.stringify([product()]).replace('"price":450', '"price":1e400');
  const report = validateCatalog(raw);
  assert.equal(report.status, "invalid");
  assert.equal(report.rows[0].errors[0].code, "INVALID_PRICE");
});

test("stock accepts zero but rejects negatives, fractions, strings and unsafe integers", () => {
  for (const stock of [-1, 1.5, "12", true, null, Number.MAX_SAFE_INTEGER + 1]) {
    const report = reportFor([product({ stock })]);
    assert.equal(report.rows[0].errors[0].code, "INVALID_STOCK");
    assert.equal(report.summary.issues, 1);
  }
  for (const stock of [0, 12, Number.MAX_SAFE_INTEGER]) {
    assert.equal(reportFor([product({ stock })]).summary.valid, 1);
  }
});

test("category accepts only the four exact lowercase values", () => {
  for (const category of ALLOWED_CATEGORIES) {
    assert.equal(reportFor([product({ category })]).summary.valid, 1);
  }
  for (const category of ["plastic", "Pottery", "pottery ", "", null, 1]) {
    assert.equal(reportFor([product({ category })]).rows[0].errors[0].code, "INVALID_CATEGORY");
  }
});

test("clean products retain extra fields, order, Unicode and original whitespace", () => {
  const source = [
    product({ sku: "X", name: "  हस्तनिर्मित पात्र  ", description: "Handmade", tags: ["gift"] }),
    product({ sku: "BAD", price: 0 }),
    product({ sku: "Y", category: "metal" }),
  ];
  const before = structuredClone(source);
  const report = reportFor(source);
  assert.deepEqual(source, before);
  assert.deepEqual(report.validProducts, [source[0], source[2]]);
  const cleanText = JSON.stringify(report.validProducts, null, 2);
  assert.ok(cleanText.includes('\n  {\n    "sku": "X"'));
  assert.deepEqual(JSON.parse(cleanText), [source[0], source[2]]);
});

test("validateProduct does not mutate its caller's object", () => {
  const original = Object.freeze(product({ name: "  Planter  " }));
  assert.equal(validateProduct(original), original);
  assert.equal(original.name, "  Planter  ");
});

test("JSON object keys such as __proto__ remain ordinary input data", () => {
  const raw = JSON.stringify([product()]).replace('"sku":', '"__proto__":{"polluted":true},"sku":');
  const report = validateCatalog(raw);
  assert.equal(report.summary.valid, 1);
  assert.equal(Object.hasOwn(report.validProducts[0], "__proto__"), true);
  assert.equal({}.polluted, undefined);
});

test("empty text, trailing commas, comments and single quotes are syntax errors", () => {
  for (const raw of ["", "   ", "[1,]", "[/* comment */]", "[{'sku':'X'}]"]) {
    assert.equal(validateCatalog(raw).status, "syntax-error", raw);
  }
});

test("non-string programming input is rejected rather than silently coerced", () => {
  for (const input of [null, 1, {}, [], undefined]) {
    assert.throws(() => validateCatalog(input), TypeError);
  }
});

test("unexpected programming errors are rethrown instead of disguised as bad JSON", () => {
  const parse = JSON.parse;
  JSON.parse = () => { throw new RangeError("simulated unexpected failure"); };
  try {
    assert.throws(() => validateCatalog("[]"), RangeError);
  } finally {
    JSON.parse = parse;
  }
});
