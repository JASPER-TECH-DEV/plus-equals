// The hero calculator. It really calculates; typing the demo code and = shows
// what the app does next, then scrolls on to the explanation.
(() => {
  const DEMO_CODE = '1234';
  const MAX_DIGITS = 12;
  const calc = document.getElementById('calc');
  const valueEl = document.getElementById('value');
  const exprEl = document.getElementById('expr');

  let current = '0';
  let stored = null;
  let op = null;
  let fresh = false;
  let typed = '';

  const apply = {
    '+': (a, b) => a + b,
    '−': (a, b) => a - b,
    '×': (a, b) => a * b,
    '÷': (a, b) => (b === 0 ? NaN : a / b),
  };

  function format(n) {
    if (!Number.isFinite(n)) return 'Error';
    const s = String(Number(n.toPrecision(12)));
    return s.length > MAX_DIGITS ? n.toExponential(6) : s;
  }

  function render() {
    valueEl.textContent = current;
    exprEl.textContent = op ? `${stored} ${op}` : '';
  }

  function press(k) {
    if (calc.classList.contains('opened') && k !== '=') close();
    if (/^\d$/.test(k)) {
      typed = (typed + k).slice(-8);
      if (fresh || current === '0' || current === 'Error') { current = k; fresh = false; }
      else if (current.replace(/[-.]/g, '').length < MAX_DIGITS) current += k;
    } else if (k === '.') {
      if (fresh) { current = '0.'; fresh = false; }
      else if (!current.includes('.')) current += '.';
    } else if (k === 'C') {
      current = '0'; stored = null; op = null; typed = '';
    } else if (k === '±') {
      if (current !== '0') current = current.startsWith('-') ? current.slice(1) : `-${current}`;
    } else if (k === '%') {
      current = format(parseFloat(current) / 100);
    } else if (k in apply) {
      if (op && !fresh) current = format(apply[op](parseFloat(stored), parseFloat(current)));
      stored = current; op = k; fresh = true; typed = '';
    } else if (k === '=') {
      if (!op && typed.endsWith(DEMO_CODE) && current === DEMO_CODE) return open();
      if (op) {
        exprEl.textContent = `${stored} ${op} ${current} =`;
        current = format(apply[op](parseFloat(stored), parseFloat(current)));
        stored = null; op = null; fresh = true;
        valueEl.textContent = current;
        return;
      }
    }
    render();
  }

  function open() {
    calc.classList.add('opened');
    valueEl.classList.add('open');
    exprEl.textContent = 'code accepted';
    valueEl.textContent = 'opening…';
    typed = '';
    setTimeout(() => {
      document.getElementById('inside').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 900);
    setTimeout(close, 2400);
  }

  function close() {
    calc.classList.remove('opened');
    valueEl.classList.remove('open');
    current = '0'; stored = null; op = null; fresh = false;
    render();
  }

  calc.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-k]');
    if (btn) press(btn.dataset.k);
  });

  const keyMap = { '+': '+', '-': '−', '*': '×', '/': '÷', Enter: '=', '=': '=', Escape: 'C', Backspace: 'C', '%': '%', '.': '.', ',': '.' };
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = /^\d$/.test(e.key) ? e.key : keyMap[e.key];
    if (!k) return;
    // Only take over the keyboard while the calculator is on screen.
    const box = calc.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) return;
    e.preventDefault();
    const btn = calc.querySelector(`button[data-k="${CSS.escape(k)}"]`);
    if (btn) { btn.classList.add('press'); setTimeout(() => btn.classList.remove('press'), 120); }
    press(k);
  });

  // "Me + You = …": the answer types itself, one word at a time.
  const answer = document.getElementById('answer');
  const words = ['us', 'ours', 'plans', 'a secret', 'business', 'home', 'us'];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (answer && !still) {
    let i = 0;
    const type = (word, n = 0) => {
      answer.textContent = word.slice(0, n);
      if (n < word.length) return setTimeout(() => type(word, n + 1), 90);
      setTimeout(erase, 1800);
    };
    const erase = () => {
      const t = answer.textContent;
      if (t.length) { answer.textContent = t.slice(0, -1); return setTimeout(erase, 45); }
      i = (i + 1) % words.length;
      setTimeout(() => type(words[i]), 250);
    };
    setTimeout(erase, 2200);
  }
})();

// Header: a hairline once the page has scrolled.
(() => {
  const top = document.querySelector('.top');
  const onScroll = () => top.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();

// The headline hesitates: "Mmmm…" becomes "Mostly." Skipped when motion is reduced.
(() => {
  const el = document.getElementById('mostly');
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // A little unevenness reads as a person typing rather than a machine.
  const human = (ms) => ms * (0.8 + Math.random() * 0.4);

  const letter = (ch) => {
    const span = document.createElement('span');
    span.className = 'ch';
    span.textContent = ch;
    el.append(span);
    return span;
  };

  const type = async (text, ms) => {
    el.classList.add('busy');
    for (const ch of text) {
      const span = letter(ch);
      await nextFrame();
      span.classList.add('in');
      await wait(human(ms));
    }
    el.classList.remove('busy');
  };

  const erase = async (spans, ms) => {
    el.classList.add('busy');
    for (const span of spans.reverse()) {
      span.classList.add('out');
      await wait(ms);
    }
    await wait(380);
    spans.forEach((span) => span.remove());
    el.classList.remove('busy');
  };

  (async () => {
    el.textContent = '';
    el.classList.add('caret');
    await wait(600);
    await type('M', 260);
    await type('mmm', 240);
    await type('…', 200);
    await wait(1000);
    await erase([...el.querySelectorAll('.ch')].slice(1), 70);
    await wait(120);
    await type('ostly.', 70);
    await wait(1800);
    el.classList.remove('caret');
    await wait(400);
    el.textContent = 'Mostly.';
  })();
})();
