export function editGuard(recQty: number, newQty: number): string | null {
  if (recQty <= 0) return null;
  if (newQty > 2 * recQty) return `${newQty} is more than 2× the recommended ${recQty}.`;
  if (newQty < 0.5 * recQty) return `${newQty} is less than half of the recommended ${recQty}.`;
  return null;
}
