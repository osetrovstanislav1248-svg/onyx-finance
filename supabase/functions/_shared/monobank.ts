const CURRENCIES: Record<number, { currency: string; exponent: number }> = {
  980: { currency: "UAH", exponent: 2 },
  840: { currency: "USD", exponent: 2 },
  978: { currency: "EUR", exponent: 2 },
  985: { currency: "PLN", exponent: 2 },
  826: { currency: "GBP", exponent: 2 },
  392: { currency: "JPY", exponent: 0 },
  414: { currency: "KWD", exponent: 3 }
};

export function currencyInfo(currencyCode: number) {
  return CURRENCIES[currencyCode] || null;
}

export function validateStatementWindow(from: number, to: number) {
  const maxSeconds = 31 * 24 * 60 * 60 + 60 * 60;
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from <= 0 || to <= from) {
    throw new TypeError("Invalid statement date range");
  }
  if (to - from > maxSeconds) throw new RangeError("Statement range exceeds the Monobank API limit");
  return { from, to };
}

export function normalizeStatementRows(items: unknown[], account: { id: string; currencyCode: number }) {
  if (!Array.isArray(items) || !account || typeof account.id !== "string" || !account.id) {
    throw new TypeError("Invalid statement response or account");
  }
  const info = currencyInfo(Number(account.currencyCode));
  if (!info) throw new TypeError("Unsupported Monobank account currency");
  return items.map((item: any, index) => {
    if (!item || typeof item.id !== "string" || !item.id || !Number.isSafeInteger(Number(item.time))) {
      throw new TypeError("Invalid transaction identifier or date at row " + (index + 1));
    }
    const amountMinor = Number(item.amount);
    if (!Number.isSafeInteger(amountMinor) || amountMinor === 0) {
      throw new TypeError("Invalid transaction amount at row " + (index + 1));
    }
    if (item.currencyCode != null && Number(item.currencyCode) !== Number(account.currencyCode)) {
      throw new TypeError("Transaction currency differs from the selected account");
    }
    const bookingDate = new Date(Number(item.time) * 1000);
    if (!Number.isFinite(bookingDate.getTime())) throw new TypeError("Invalid transaction date");
    const description = String(item.description || item.comment || item.counterName || "Операція Monobank").trim().slice(0, 500);
    return {
      externalAccountId: account.id,
      externalTransactionId: item.id,
      status: item.hold === true ? "pending" : "booked",
      bookingDate: bookingDate.toISOString(),
      valueDate: bookingDate.toISOString(),
      amountMinor,
      currency: info.currency,
      currencyExponent: info.exponent,
      description,
      counterpartyName: String(item.counterName || "").trim().slice(0, 200),
      reference: String(item.receiptId || "").trim().slice(0, 200),
      mcc: item.mcc != null && Number.isInteger(Number(item.mcc)) ? Number(item.mcc) : null,
      originalMcc: item.originalMcc != null && Number.isInteger(Number(item.originalMcc)) ? Number(item.originalMcc) : null,
      counterIban: String(item.counterIban || "").trim().slice(0, 34),
      counterEdrpou: String(item.counterEdrpou || "").trim().slice(0, 20),
      operationAmount: item.operationAmount != null && Number.isSafeInteger(Number(item.operationAmount)) ? Number(item.operationAmount) : null,
      commissionRate: item.commissionRate != null && Number.isFinite(Number(item.commissionRate)) ? Number(item.commissionRate) : null
    };
  });
}
