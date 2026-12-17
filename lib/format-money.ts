export function formatMinorUnits(value: string, currency = "NGN") {
  const amount = BigInt(value);
  return `${currency} ${(amount / 100n).toLocaleString("en-NG")}.${(amount % 100n).toString().padStart(2, "0")}`;
}
