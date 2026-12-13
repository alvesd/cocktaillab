import { formatAmount } from './types';

describe('mobile formatAmount', () => {
  it('converts between oz, ml, and cl with scaling', () => {
    expect(formatAmount(60, 'ml', 'oz')).toBe('2 oz');
    expect(formatAmount(2, 'oz', 'ml')).toBe('60 ml');
    expect(formatAmount(3, 'cl', 'ml')).toBe('30 ml');
    expect(formatAmount(45, 'ml', 'cl')).toBe('4.5 cl');
    expect(formatAmount(1.5, 'oz', 'oz', 2)).toBe('3 oz');
  });

  it('preserves non-volume units when scaled', () => {
    expect(formatAmount(2, 'dash', 'oz', 2)).toBe('4 dash');
    expect(formatAmount(1, 'sprig', 'ml', 3)).toBe('3 sprig');
  });
});
