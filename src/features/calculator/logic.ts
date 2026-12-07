// `typed` collects the digits entered since the last clear, operator or "=".
// Pressing "=" with no pending operator and 4-12 typed digits yields a code;
// the calculator itself still behaves normally.
export type Op = '+' | '−' | '×' | '÷';
export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'AC' | '±' | '%' | Op | '=';

export type CalcState = {
  cur: string;
  prev: number | null;
  op: Op | null;
  fresh: boolean;
  typed: string;
};

export const initialCalc: CalcState = { cur: '0', prev: null, op: null, fresh: false, typed: '' };

const MAX_DIGITS = 9;
export const CODE_RE = /^\d{4,12}$/;

const OPS: readonly string[] = ['+', '−', '×', '÷'];

export function toDisplayNumber(n: number): string {
  if (!Number.isFinite(n)) return 'Error';
  return String(parseFloat(n.toPrecision(10)));
}

function apply(a: number, b: number, op: Op): number {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return a / b;
  }
}

export function press(s: CalcState, key: Key): { state: CalcState; code: string | null } {
  let st: CalcState = s.cur === 'Error' && key !== 'AC' ? { ...initialCalc } : { ...s };

  if (/^\d$/.test(key)) {
    if (st.fresh || st.cur === '0') {
      st.cur = key;
      st.fresh = false;
    } else if (st.cur.replace(/[-.]/g, '').length < MAX_DIGITS) {
      st.cur += key;
    }
    st.typed = (st.typed + key).slice(0, 13);
    return { state: st, code: null };
  }

  switch (key) {
    case '.':
      if (st.fresh) { st.cur = '0.'; st.fresh = false; }
      else if (!st.cur.includes('.')) st.cur += '.';
      st.typed += '.';
      break;
    case 'AC':
      st = { ...initialCalc };
      break;
    case '±':
      st.cur = st.cur === '0' ? '0' : st.cur.startsWith('-') ? st.cur.slice(1) : '-' + st.cur;
      st.typed = 'x';
      break;
    case '%':
      st.cur = toDisplayNumber(Number(st.cur) / 100);
      st.typed = 'x';
      break;
    case '=': {
      const code = !st.op && CODE_RE.test(st.typed) ? st.typed : null;
      if (st.op && st.prev !== null) {
        st.cur = toDisplayNumber(apply(st.prev, Number(st.cur), st.op));
        st.op = null;
        st.prev = null;
      }
      st.fresh = true;
      st.typed = '';
      return { state: st, code };
    }
    default:
      if (OPS.includes(key)) {
        if (st.op && !st.fresh && st.prev !== null) st.cur = toDisplayNumber(apply(st.prev, Number(st.cur), st.op));
        st.prev = Number(st.cur);
        st.op = key as Op;
        st.fresh = true;
        st.typed = 'x';
      }
  }
  return { state: st, code: null };
}

export function pendingCode(s: CalcState): string | null {
  return !s.op && CODE_RE.test(s.typed) ? s.typed : null;
}

export function formatDisplay(raw: string): string {
  if (raw === 'Error' || /e/i.test(raw)) return raw;
  const neg = raw.startsWith('-');
  const [int, dec] = (neg ? raw.slice(1) : raw).split('.');
  return (neg ? '-' : '') + int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec !== undefined ? '.' + dec : '');
}
