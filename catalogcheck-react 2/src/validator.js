/**
 * Shared catalogue rules: plain JavaScript with no framework or dependencies.
 * The server calls validateCatalog(); unit tests exercise these same functions.
 */

export const ALLOWED_CATEGORIES = Object.freeze([
  "pottery",
  "textile",
  "woodwork",
  "metal",
]);

/** A business-rule failure, separate from JSON.parse()'s built-in SyntaxError. */
export class ValidationError extends Error {
  constructor(message, errors = [], code = "VALIDATION_FAILED") {
    super(message);
    this.name = "ValidationError";
    this.code = code;
    this.errors = errors;
  }
}

function isProductObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Check every field, then throw ONE ValidationError holding ALL this row's
 * problems. A Map of SKU counts makes every occurrence of a duplicate invalid.
 * Values are checked as supplied: no trimming, coercion or repair is performed.
 */
export function validateProduct(product, skuCounts = new Map()) {
  if (!isProductObject(product)) {
    throw new ValidationError("Each product must be a JSON object.", [
      {
        field: "product",
        code: "INVALID_PRODUCT",
        message: "Product must be an object, not null, an array, or a primitive value.",
      },
    ]);
  }

  const errors = [];

  // The brief implies an SKU identifier; this project requires a non-empty string.
  if (!isNonEmptyString(product.sku)) {
    errors.push({
      field: "sku",
      code: "INVALID_SKU",
      message: "SKU must be a non-empty string.",
    });
  } else if ((skuCounts.get(product.sku) ?? 0) > 1) {
    errors.push({
      field: "sku",
      code: "DUPLICATE_SKU",
      message: `SKU "${product.sku}" is duplicated; every occurrence must be unique.`,
    });
  }

  if (!isNonEmptyString(product.name)) {
    errors.push({
      field: "name",
      code: "INVALID_NAME",
      message: "Name must be a non-empty string.",
    });
  }

  // Number.isFinite rejects strings, null, booleans, NaN and numeric overflow.
  if (!Number.isFinite(product.price) || product.price <= 0) {
    errors.push({
      field: "price",
      code: "INVALID_PRICE",
      message: "Price must be a finite number greater than 0; numeric strings are not accepted.",
    });
  }

  // Safe integers prevent silent loss of precision in JavaScript stock counts.
  if (!Number.isSafeInteger(product.stock) || product.stock < 0) {
    errors.push({
      field: "stock",
      code: "INVALID_STOCK",
      message: "Stock must be a non-negative safe integer (0 to 9007199254740991).",
    });
  }

  if (!ALLOWED_CATEGORIES.includes(product.category)) {
    errors.push({
      field: "category",
      code: "INVALID_CATEGORY",
      message: 'Category must be one of: "pottery", "textile", "woodwork", "metal".',
    });
  }

  if (errors.length > 0) {
    throw new ValidationError(
      `Product has ${errors.length} validation problem${errors.length === 1 ? "" : "s"}.`,
      errors,
    );
  }

  return product;
}

/**
 * Parse once, validate every row, and return a report safe for the UI to inspect.
 * SyntaxError means malformed JSON. ValidationError means readable JSON that
 * breaks the expected shape or business rules. Unexpected errors are rethrown.
 */
export function validateCatalog(rawText) {
  if (typeof rawText !== "string") {
    throw new TypeError("validateCatalog expects JSON text as a string.");
  }

  const report = {
    status: "valid",
    rows: [],
    summary: { total: 0, valid: 0, invalid: 0, issues: 0 },
    validProducts: [],
    error: null,
  };

  try {
    const products = JSON.parse(rawText);

    if (!Array.isArray(products)) {
      throw new ValidationError(
        "Catalogue must be a JSON array of product objects.",
        [],
        "CATALOGUE_NOT_ARRAY",
      );
    }

    // Count first so no duplicate wins merely by appearing earlier in the file.
    // Map also handles identifiers such as "__proto__" without special cases.
    const skuCounts = new Map();
    for (const product of products) {
      if (isProductObject(product) && isNonEmptyString(product.sku)) {
        skuCounts.set(product.sku, (skuCounts.get(product.sku) ?? 0) + 1);
      }
    }

    products.forEach((product, offset) => {
      const row = { index: offset + 1, product, valid: false, errors: [] };

      try {
        validateProduct(product, skuCounts);
        row.valid = true;
        report.validProducts.push(product);
      } catch (error) {
        if (error instanceof ValidationError) {
          row.errors = error.errors;
        } else {
          throw error;
        }
      }

      report.rows.push(row);
    });

    report.status = report.rows.every((row) => row.valid) ? "valid" : "invalid";
  } catch (error) {
    if (error instanceof SyntaxError) {
      report.status = "syntax-error";
      report.error = {
        name: error.name,
        message: error.message, // Preserve the runtime parser's exact explanation.
        code: "INVALID_JSON",
      };
    } else if (error instanceof ValidationError) {
      report.status = "structure-error";
      report.error = { name: error.name, message: error.message, code: error.code };
    } else {
      throw error;
    }
  } finally {
    // This runs whether parsing succeeds or throws. Never return from finally:
    // doing so could accidentally hide an unexpected error.
    const valid = report.rows.filter((row) => row.valid).length;
    report.summary = {
      total: report.rows.length,
      valid,
      invalid: report.rows.length - valid,
      issues: report.rows.reduce((total, row) => total + row.errors.length, 0),
    };
  }

  return report;
}
