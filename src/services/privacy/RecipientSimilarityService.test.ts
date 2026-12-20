import { describe, expect, it } from 'vitest';
import { RecipientSimilarityService } from './RecipientSimilarityService';

const trusted = '0x1234' + 'a'.repeat(30) + 'abcdef';
const lookalike = '0x1234' + 'b'.repeat(30) + 'abcdef';

describe('RecipientSimilarityService', () => {
  it('warns about matching prefix and suffix with different interior', () => {
    expect(RecipientSimilarityService.suspicious(lookalike, [trusted], true)).toBe(true);
  });
  it('does not warn for an exact trusted recipient', () => {
    expect(RecipientSimilarityService.suspicious(trusted, [trusted], true)).toBe(false);
  });
  it('compares EVM addresses without case sensitivity', () => {
    expect(RecipientSimilarityService.suspicious(trusted.toUpperCase(), [trusted], true)).toBe(false);
    expect(RecipientSimilarityService.suspicious(lookalike.toUpperCase(), [trusted], true)).toBe(true);
  });
  it('preserves case sensitivity on other networks', () => {
    expect(RecipientSimilarityService.suspicious(lookalike.toUpperCase(), [trusted], false)).toBe(false);
  });
  it('ignores short inputs and different lengths', () => {
    expect(RecipientSimilarityService.suspicious('1234', [trusted], true)).toBe(false);
    expect(RecipientSimilarityService.suspicious(lookalike + 'a', [trusted], true)).toBe(false);
  });
  it('handles an empty trusted inventory', () => {
    expect(RecipientSimilarityService.suspicious(lookalike, [], true)).toBe(false);
  });
  it('does not warn for an unrelated destination', () => {
    expect(RecipientSimilarityService.suspicious('0x' + 'c'.repeat(40), [trusted], true)).toBe(false);
  });
});
