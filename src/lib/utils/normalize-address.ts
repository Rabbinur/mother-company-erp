export type AddressInput =
  | string
  | {
      street?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      country?: string;
    };

/**
 * Normalizes string or structured address objects into a single trimmed string.
 */
export function normalizeAddressInput(address?: AddressInput): string | undefined {
  if (typeof address === "string") {
    return address.trim() || undefined;
  }
  if (address && typeof address === "object") {
    const parts = [
      address.street,
      address.city,
      address.state,
      address.postalCode,
      address.country,
    ]
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter(Boolean);
    return parts.join(", ") || undefined;
  }
  return undefined;
}
