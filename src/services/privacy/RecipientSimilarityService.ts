/** Advisory only: compare against trusted recipients on the same network.
 * Never substitute a recipient or treat absence of a warning as validation.
 */
export class RecipientSimilarityService {
  static suspicious(candidate: string, trusted: readonly string[], evm: boolean): boolean {
    const normalize = (value: string) => evm ? value.toLowerCase() : value;
    const address = normalize(candidate.trim());
    if (address.length < 16) return false;
    const known = trusted.map(normalize);
    if (known.includes(address)) return false;
    return known.some(other => other.length === address.length &&
      other.slice(0, 6) === address.slice(0, 6) &&
      other.slice(-6) === address.slice(-6));
  }
}
