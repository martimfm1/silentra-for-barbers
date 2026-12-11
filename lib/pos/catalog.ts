export type PosScannableProduct = {
  sku?: string | null;
};

/**
 * Resolves a scanner input against a product SKU.
 * Ambiguous duplicate SKUs deliberately do not auto-add a product.
 */
export function findPosProductByScanCode<T extends PosScannableProduct>(
  products: readonly T[],
  rawCode: string,
): T | null {
  const code = rawCode.trim().toLocaleLowerCase();
  if (!code) return null;

  const matches = products.filter(
    (product) => product.sku?.trim().toLocaleLowerCase() === code,
  );

  return matches.length === 1 ? matches[0] : null;
}
