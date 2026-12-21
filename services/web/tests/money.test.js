import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatCents, toCents } from "../public/js/money.js";

describe("toCents", () => {
  it("reads prices sent as strings by catalog-api", () => {
    assert.equal(toCents("12.50"), 1250);
    assert.equal(toCents("0.10"), 10);
  });

  it("reads prices sent as numbers by orders-api", () => {
    assert.equal(toCents(25.1), 2510);
    assert.equal(toCents(20), 2000);
  });

  it("keeps sums exact where floating point would not", () => {
    assert.notEqual(0.1 + 0.2, 0.3);
    assert.equal(toCents("0.10") + toCents("0.20"), toCents("0.30"));
  });

  it("handles negative amounts", () => {
    assert.equal(toCents("-1.05"), -105);
  });
});

describe("formatCents", () => {
  it("formats euros with two decimals", () => {
    assert.equal(formatCents(2500), "€25.00");
    assert.equal(formatCents(990), "€9.90");
  });
});
