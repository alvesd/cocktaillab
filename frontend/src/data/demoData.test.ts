import { describe, expect, it } from 'vitest';
import { formatAmount } from './demoData';

describe('formatAmount', () => {
  it('converts ml, oz, and cl into oz, ml, and cl across scale factors', () => {
    expect(formatAmount(60, 'ml', 'oz')).toBe('2 oz');
    expect(formatAmount(2, 'oz', 'ml')).toBe('60 ml');
    expect(formatAmount(3, 'cl', 'ml')).toBe('30 ml');
    expect(formatAmount(45, 'ml', 'cl')).toBe('4.5 cl');
    expect(formatAmount(1.5, 'oz', 'oz', 2)).toBe('3 oz');
    expect(formatAmount(0.75, 'oz', 'ml', 4)).toBe('90 ml');
  });

  it('handles non-volume units and pluralizes dash when scaled above 1', () => {
    expect(formatAmount(1, 'dash', 'oz', 1)).toBe('1 dash');
    expect(formatAmount(1, 'dash', 'oz', 2)).toBe('2 dashes');
    expect(formatAmount(3, 'drops', 'ml', 2)).toBe('6 drops');
    expect(formatAmount(1, 'sprig', 'cl', 2)).toBe('2 sprig');
  });
});
