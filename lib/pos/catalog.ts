export type PosScannableProduct = {
  sku?: string | null;
  barcode?: string | null;
};

/**
 * Resolves a scanner input against a product SKU or barcode.
 * Ambiguous duplicate SKUs deliberately do not auto-add a product.
 */
export function findPosProductByScanCode<T extends PosScannableProduct>(
  products: readonly T[],
  rawCode: string,
): T | null {
  const code = rawCode.trim().toLocaleLowerCase();
  if (!code) return null;

  const matches = products.filter(
    (product) =>
      product.sku?.trim().toLocaleLowerCase() === code ||
      product.barcode?.trim().toLocaleLowerCase() === code,
  );

  return matches.length === 1 ? matches[0] : null;
}
