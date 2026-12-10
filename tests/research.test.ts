import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMetrics, toCsv, type CsvRow, type LogValues } from "../lib/research";

const llm: LogValues = {
  seller: "Rimi",
  date: "2026-12-01",
  products: [
    { name: "T-särk", price: "12.00", extra: false },
    { name: "Sokid", price: "3.00", extra: false },
    { name: "Kilekott", price: "0.15", extra: true },
  ],
};
const confirmed = {
  seller: " rimi ",
  date: "2026-12-01",
  products: [
    { index: 0, name: "t-särk", price: "12,0" },
    { index: 1, name: "Sokid", price: "3.00" },
  ],
};

test("unchanged values (ignoring case, spaces, number format) count as correct", () => {
  assert.deepEqual(computeMetrics(llm, confirmed), {
    correctedFieldsCount: 0,
    productsLlmCount: 3,
    productsPreselectedCount: 2,
    productsSavedCount: 2,
    productsRenamedCount: 0,
    productsPriceChangedCount: 0,
  });
});

test("not saving a line is a choice, not a correction", () => {
  const m = computeMetrics(llm, { ...confirmed, products: [confirmed.products[0]] });
  assert.equal(m.correctedFieldsCount, 0);
  assert.equal(m.productsSavedCount, 1);
});

test("renames and price changes are counted separately; products count as one field", () => {
  const m = computeMetrics(llm, {
    ...confirmed,
    products: [
      { index: 0, name: "Särk", price: "12.00" },
      { index: 1, name: "Sokid", price: "4.00" },
    ],
  });
  assert.equal(m.productsRenamedCount, 1);
  assert.equal(m.productsPriceChangedCount, 1);
  assert.equal(m.correctedFieldsCount, 1);
});

test("seller, date and a hand-typed product give three corrected fields", () => {
  const m = computeMetrics(
    { seller: "", date: "", products: [] },
    { seller: "Rimi", date: "2026-12-01", products: [{ name: "Sokid", price: "" }] },
  );
  assert.equal(m.correctedFieldsCount, 3);
});

test("failed reading gives null, not 0", () => {
  const m = computeMetrics(null, confirmed);
  assert.equal(m.correctedFieldsCount, null);
  assert.equal(m.productsLlmCount, null);
  assert.equal(m.productsPriceChangedCount, null);
  assert.equal(m.productsSavedCount, 2);
});

test("CSV has a BOM, escapes JSON and formulas, computes duration and has no totals", () => {
  const row: CsvRow = {
    id: "1",
    userId: "u",
    participantCode: "P03",
    captureId: "c",
    receiptImageId: null,
    uploadAt: new Date("2026-12-10T10:00:00Z"),
    savedAt: new Date("2026-12-10T10:00:42.500Z"),
    extractSource: "llm",
    extractModel: "m",
    extractMs: 900,
    failReason: null,
    llmValues: { seller: '=1+1 "x", y', date: "", products: [] },
    confirmedValues: null,
    correctedFieldsCount: null,
    productsLlmCount: 0,
    productsPreselectedCount: 0,
    productsSavedCount: null,
    productsRenamedCount: null,
    productsPriceChangedCount: null,
  };
  const csv = toCsv([row, { ...row, savedAt: null }]);
  const [header, first, second] = csv.split("\r\n");
  assert.ok(header.startsWith("﻿id,userId"));
  assert.ok(!header.includes("total"));
  assert.ok(first.includes(",42.5,"));
  assert.ok(first.includes(`"'=1+1 ""x"", y"`));
  assert.ok(first.includes('"{""seller""'));
  assert.ok(second.includes("2026-12-10T10:00:00.000Z,,,llm"));
});
