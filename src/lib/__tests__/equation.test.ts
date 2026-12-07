import { cleanTerms, equationText, resultOf, UNKNOWN } from '../equation';

describe('equation', () => {
  it('trims terms and turns an empty answer into "?"', () => {
    expect(cleanTerms('  Sara ', ' love ')).toEqual({ name: 'Sara', result: 'love' });
    expect(cleanTerms('Lina', '   ')).toEqual({ name: 'Lina', result: UNKNOWN });
    expect(cleanTerms('Lina', undefined)).toEqual({ name: 'Lina', result: UNKNOWN });
  });

  it('reads spaces made before the answer existed as "?"', () => {
    expect(resultOf({})).toBe(UNKNOWN);
    expect(equationText({ name: 'Omar' })).toBe('Me + Omar = ?');
    expect(equationText({ name: 'Sara', result: 'love' })).toBe('Me + Sara = love');
  });
});
