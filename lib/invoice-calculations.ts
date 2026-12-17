const scale = 10_000n;

function scaledDecimal(value: string) {
  const [integer, fraction = ""] = value.split(".");
  return BigInt(integer) * scale + BigInt(fraction.padEnd(4, "0"));
}

function roundDiv(value: bigint, divisor: bigint) {
  return (value + divisor / 2n) / divisor;
}

export function calculateLineTotal(unitPrice: bigint, quantity: string) {
  return roundDiv(unitPrice * scaledDecimal(quantity), scale);
}

export function calculateInvoiceAmounts(
  lines: { lineTotal: bigint; taxPct: string }[],
  flatDiscount: bigint,
  discountBasisPoints?: number,
) {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0n);
  const discount = discountBasisPoints === undefined
    ? flatDiscount : roundDiv(subtotal * BigInt(discountBasisPoints), scale);
  if (discount > subtotal) throw new RangeError("Discount cannot exceed the subtotal.");

  // Allocate the discount across lines before VAT, keeping every kobo accounted for.
  let cumulativeSubtotal = 0n;
  let discountAllocated = 0n;
  const vatAmount = lines.reduce((tax, line) => {
    cumulativeSubtotal += line.lineTotal;
    const cumulativeDiscount = subtotal === 0n ? 0n : discount * cumulativeSubtotal / subtotal;
    const taxable = line.lineTotal - (cumulativeDiscount - discountAllocated);
    discountAllocated = cumulativeDiscount;
    return tax + roundDiv(taxable * scaledDecimal(line.taxPct), 100n * scale);
  }, 0n);
  return { subtotal, discount, vatAmount, total: subtotal - discount + vatAmount };
}

export function splitInvoiceTotal(total: bigint, shares: number[]) {
  let cumulativeShare = 0n;
  let allocated = 0n;
  return shares.map((share) => {
    cumulativeShare += BigInt(share);
    const cumulativeAmount = total * cumulativeShare / scale;
    const amount = cumulativeAmount - allocated;
    allocated = cumulativeAmount;
    return amount;
  });
}
