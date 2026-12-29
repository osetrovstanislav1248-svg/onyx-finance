import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { currencyInfo, normalizeStatementRows, validateStatementWindow } from "./monobank.ts";

Deno.test("maps supported Monobank numeric currency codes and exponents", () => {
  assertEquals(currencyInfo(980), { currency: "UAH", exponent: 2 });
  assertEquals(currencyInfo(392), { currency: "JPY", exponent: 0 });
  assertEquals(currencyInfo(414), { currency: "KWD", exponent: 3 });
  assertEquals(currencyInfo(999), null);
});

Deno.test("normalizes booked and held statement entries with signed minor units", () => {
  const rows = normalizeStatementRows([
    { id: "tx-1", time: 1798459200, amount: -12550, currencyCode: 980, description: "Магазин", hold: false, counterName: "Store", receiptId: "r1" },
    { id: "tx-2", time: 1798459260, amount: -500, currencyCode: 980, description: "Кава", hold: true }
  ], { id: "account-1", currencyCode: 980 });
  assertEquals(rows[0].amountMinor, -12550);
  assertEquals(rows[0].currency, "UAH");
  assertEquals(rows[0].currencyExponent, 2);
  assertEquals(rows[0].status, "booked");
  assertEquals(rows[0].externalAccountId, "account-1");
  assertEquals(rows[0].counterpartyName, "Store");
  assertEquals(rows[1].status, "pending");
});

Deno.test("preserves zero-decimal and three-decimal source currency precision", () => {
  const jpy = normalizeStatementRows([{ id: "j", time: 1798459200, amount: -123, currencyCode: 392 }], { id: "jpy", currencyCode: 392 })[0];
  const kwd = normalizeStatementRows([{ id: "k", time: 1798459200, amount: -1234, currencyCode: 414 }], { id: "kwd", currencyCode: 414 })[0];
  assertEquals(jpy.currencyExponent, 0);
  assertEquals(kwd.currencyExponent, 3);
});

Deno.test("rejects malformed rows and cross-currency entries", () => {
  assertThrows(() => normalizeStatementRows([{ id: "x", time: 1, amount: 0 }], { id: "a", currencyCode: 980 }));
  assertThrows(() => normalizeStatementRows([{ id: "x", time: 1, amount: -10, currencyCode: 840 }], { id: "a", currencyCode: 980 }));
  assertThrows(() => normalizeStatementRows([{ id: "", time: 1, amount: -10 }], { id: "a", currencyCode: 980 }));
  assertThrows(() => normalizeStatementRows([], { id: "a", currencyCode: 999 }));
});

Deno.test("enforces the Monobank statement window maximum", () => {
  const from = 1798000000;
  assertEquals(validateStatementWindow(from, from + 31 * 86400 + 3600).to, from + 31 * 86400 + 3600);
  assertThrows(() => validateStatementWindow(from, from + 31 * 86400 + 3601));
  assertThrows(() => validateStatementWindow(0, from));
});
