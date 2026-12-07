import { CalcState, formatDisplay, initialCalc, Key, pendingCode, press } from './logic';

function run(keys: string): { state: CalcState; codes: string[] } {
  let state = initialCalc;
  const codes: string[] = [];
  for (const k of keys.split(' ')) {
    const r = press(state, k as Key);
    state = r.state;
    if (r.code) codes.push(r.code);
  }
  return { state, codes };
}

describe('calculator', () => {
  it('does arithmetic', () => {
    expect(run('1 2 + 3 =').state.cur).toBe('15');
    expect(run('7 × 6 =').state.cur).toBe('42');
    expect(run('1 ÷ 3 =').state.cur).toBe('0.3333333333');
    expect(run('2 + 3 × 4 =').state.cur).toBe('20'); // phone-style, left to right
    expect(run('5 0 %').state.cur).toBe('0.5');
    expect(run('9 ±').state.cur).toBe('-9');
    expect(run('0 . 1 + 0 . 2 =').state.cur).toBe('0.3');
  });

  it('shows Error on divide by zero and recovers', () => {
    const { state } = run('5 ÷ 0 =');
    expect(state.cur).toBe('Error');
    expect(press(state, '4').state.cur).toBe('4');
  });

  it('caps input at 9 digits', () => {
    expect(run('1 2 3 4 5 6 7 8 9 0 1').state.cur).toBe('123456789');
  });

  it('reports a code only for 4–12 plain digits then =', () => {
    expect(run('1 2 3 4 =').codes).toEqual(['1234']);
    expect(run('0 0 0 0 =').codes).toEqual(['0000']); // leading zeros kept, display shows 0
    expect(run('0 0 0 0').state.cur).toBe('0');
    expect(run('1 2 3 =').codes).toEqual([]);
    expect(run('1 2 + 3 4 5 6 =').codes).toEqual([]);
    expect(run('1 2 . 3 4 =').codes).toEqual([]);
    expect(run('5 + 3 = 1 2 3 4 =').codes).toEqual(['1234']);
    expect(run('1 2 3 4 AC 5 6 7 8 =').codes).toEqual(['5678']);
  });

  it('pendingCode mirrors what = would submit', () => {
    expect(pendingCode(run('4 8 2 1').state)).toBe('4821');
    expect(pendingCode(run('4 8 2 1 +').state)).toBeNull();
  });

  it('formats with grouping', () => {
    expect(formatDisplay('1234567.25')).toBe('1,234,567.25');
    expect(formatDisplay('-1000')).toBe('-1,000');
    expect(formatDisplay('Error')).toBe('Error');
  });
});
