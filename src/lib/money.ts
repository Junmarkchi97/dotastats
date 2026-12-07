// Client-safe money helpers. Prices are kept in USD cents and converted for display.

export type DisplayCurrency = {
  /** ISO 4217 code, e.g. "PHP". */
  code: string;
  /** Units of `code` per 1 USD. */
  rate: number;
};

export const USD: DisplayCurrency = { code: "USD", rate: 1 };

/** Formats a USD-cent amount in the display currency. */
export function formatMoney(usdCents: number, currency: DisplayCurrency): string {
  const amount = (usdCents / 100) * currency.rate;
  const fmt = (digits?: number) =>
    amount.toLocaleString("en-US", {
      style: "currency",
      currency: currency.code,
      ...(digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    });
  // Drop the cents once amounts are large: "₱58,210" reads better than "₱58,210.43".
  return amount >= 1000 ? fmt(0) : fmt();
}
