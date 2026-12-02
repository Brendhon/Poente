export function formatBudgetAmount(amount: string, currency: string): string {
  const [whole, fraction = ''] = amount.split('.');
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
    minimumFractionDigits: fraction.length,
    maximumFractionDigits: fraction.length,
  })
    .formatToParts(BigInt(whole))
    .map((part) =>
      part.type === 'fraction' ? fraction.padEnd(part.value.length, '0') : part.value,
    )
    .join('');
}
