// The hero's drawing board: a small vector canvas. Every mark is an item in a list, so marks can be
// moved, filled, erased whole, undone and redone. Nothing drawn here leaves the visitor's browser.

type Pt = [number, number];
type Item =
  | { kind: 'line'; pts: Pt[]; color: string; width: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string; fill?: string }
  | { kind: 'text'; x: number; y: number; text: string; color: string; size: number };

const COLORS = ['#1c1c1c', '#dd5b12', '#3a2f9c', '#0b7a43', '#c2187f'];

export function initBoard(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const bar = root.querySelector<HTMLElement>('.board-bar')!;
  const ctx = canvas.getContext('2d')!;
  const rtl = document.documentElement.dir === 'rtl';
  const act = (name: string) => bar.querySelector<HTMLButtonElement>(`[data-act="${name}"]`)!;

  let items: Item[] = [];
  let past: Item[][] = [];
  let future: Item[][] = [];
  let tool = 'pencil';
  let ink = 0;
  let paper = '';
  let touched = false;
  let w = 0;
  let h = 0;

  const font = (size: number) => `700 ${size}px 'Caveat', 'El Messiri Variable', cursive`;

  const paint = () => {
    const r = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (paper) {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const it of items) {
      ctx.strokeStyle = ctx.fillStyle = it.color;
      if (it.kind === 'line') {
        ctx.lineWidth = it.width;
        ctx.beginPath();
        ctx.moveTo(...it.pts[0]);
        // Curves through midpoints, so quick strokes stay smooth.
        for (let i = 1; i < it.pts.length; i++) {
          const [ax, ay] = it.pts[i - 1];
          const [bx, by] = it.pts[i];
          ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
        }
        ctx.lineTo(...it.pts[it.pts.length - 1]);
        ctx.stroke();
      } else if (it.kind === 'rect') {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(it.x, it.y, it.w, it.h, 8);
        if (it.fill) {
          ctx.fillStyle = it.fill;
          ctx.fill();
        }
        ctx.stroke();
      } else {
        ctx.font = font(it.size);
        ctx.textAlign = 'left';
        ctx.direction = rtl ? 'rtl' : 'ltr';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.text, it.x, it.y);
      }
    }
  };

  const sync = () => {
    act('undo').disabled = !past.length;
    act('redo').disabled = !future.length;
    paint();
  };

  // Items are never changed in place once committed, so a shallow copy of the list is a full snapshot.
  const commit = (next: Item[]) => {
    past.push(items);
    future = [];
    items = next;
    touched = true;
    sync();
  };

  // First view: a greeting with an underline, as if someone had just been here.
  const greet = () => {
    const size = Math.min(56, w * 0.09);
    ctx.font = font(size);
    const text = root.dataset.hello!;
    const tw = ctx.measureText(text).width;
    const x = (w - tw) / 2;
    const y = h * 0.52;
    items = [
      { kind: 'text', x, y, text, color: '#4a4a4a', size },
      { kind: 'line', pts: [[x + tw * 0.04, y + size * 0.62], [x + tw * 0.4, y + size * 0.6], [x + tw * 0.86, y + size * 0.68]], color: '#f5a01d', width: 5 },
      { kind: 'line', pts: [[w * 0.06, h * 0.66], [w * 0.13, h * 0.5], [w * 0.19, h * 0.36], [w * 0.2, h * 0.36], [w * 0.21, h * 0.5], [w * 0.28, h * 0.51]], color: '#3a2f9c', width: 3 },
    ];
  };

  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const r = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
    if (!touched) greet();
    paint();
  };

  const box = (it: Item): [number, number, number, number] => {
    if (it.kind === 'rect') return [it.x, it.y, it.w, it.h];
    if (it.kind === 'text') {
      ctx.font = font(it.size);
      return [it.x, it.y - it.size / 2, ctx.measureText(it.text).width, it.size];
    }
    const xs = it.pts.map((p) => p[0]);
    const ys = it.pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  };

  const hit = (x: number, y: number) => {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.kind === 'line') {
        const near = it.pts.some(([px, py], n) => {
          const [qx, qy] = it.pts[Math.max(0, n - 1)];
          const len = (qx - px) ** 2 + (qy - py) ** 2;
          const k = len ? Math.max(0, Math.min(1, ((x - px) * (qx - px) + (y - py) * (qy - py)) / len)) : 0;
          return Math.hypot(x - px - k * (qx - px), y - py - k * (qy - py)) < 12;
        });
        if (near) return i;
      } else {
        const [bx, by, bw, bh] = box(it);
        if (x > bx - 8 && x < bx + bw + 8 && y > by - 8 && y < by + bh + 8) return i;
      }
    }
    return -1;
  };

  const moved = (it: Item, dx: number, dy: number): Item =>
    it.kind === 'line' ? { ...it, pts: it.pts.map(([x, y]): Pt => [x + dx, y + dy]) } : { ...it, x: it.x + dx, y: it.y + dy };

  const typeAt = (x: number, y: number) => {
    const input = document.createElement('input');
    input.className = 'board-input';
    input.placeholder = root.dataset.typeHere!;
    input.setAttribute('aria-label', root.dataset.typeHere!);
    input.maxLength = 40;
    input.style.left = `${Math.min(x, w - 140)}px`;
    input.style.top = `${y - 22}px`;
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      const text = input.value.trim();
      input.remove();
      if (keep && text) commit([...items, { kind: 'text', x: Math.min(x, w - 140), y, text, color: COLORS[ink], size: 36 }]);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') finish(e.key === 'Enter');
    });
    input.addEventListener('blur', () => finish(true));
    root.append(input);
    input.focus({ preventScroll: true });
  };

  let drag: { start: Pt; before: Item[]; index: number } | null = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // Touch scrolls the page until a drawing tool is picked on purpose.
    if (e.pointerType === 'touch' && !root.classList.contains('is-armed')) return;
    e.preventDefault();
    const x = e.offsetX;
    const y = e.offsetY;
    if (tool === 'text') return typeAt(x, y);
    if (tool === 'fill') {
      const i = hit(x, y);
      const it = items[i];
      if (!it) {
        paper = paper ? '' : `${COLORS[ink]}22`;
        return paint();
      }
      const next: Item = it.kind === 'rect' ? { ...it, fill: `${COLORS[ink]}55` } : { ...it, color: COLORS[ink] };
      return commit(items.map((o, n) => (n === i ? next : o)));
    }
    canvas.setPointerCapture(e.pointerId);
    drag = { start: [x, y], before: items, index: tool === 'select' ? hit(x, y) : -1 };
    if (tool === 'pencil') items = [...items, { kind: 'line', pts: [[x, y]], color: COLORS[ink], width: 3.5 }];
    if (tool === 'shape') items = [...items, { kind: 'rect', x, y, w: 0, h: 0, color: COLORS[ink] }];
    if (tool === 'eraser') {
      const i = hit(x, y);
      if (i >= 0) items = items.filter((_, n) => n !== i);
    }
    paint();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const x = e.offsetX;
    const y = e.offsetY;
    const last = items[items.length - 1];
    if (tool === 'pencil' && last?.kind === 'line') last.pts.push([x, y]);
    else if (tool === 'shape' && last?.kind === 'rect') {
      last.x = Math.min(x, drag.start[0]);
      last.y = Math.min(y, drag.start[1]);
      last.w = Math.abs(x - drag.start[0]);
      last.h = Math.abs(y - drag.start[1]);
    } else if (tool === 'eraser') {
      const i = hit(x, y);
      if (i >= 0) items = items.filter((_, n) => n !== i);
    } else if (tool === 'select' && drag.index >= 0) {
      const { index, before, start } = drag;
      items = before.map((it, n) => (n === index ? moved(it, x - start[0], y - start[1]) : it));
    }
    paint();
  });

  const release = () => {
    if (!drag) return;
    const { before } = drag;
    drag = null;
    const last = items[items.length - 1];
    if (tool === 'shape' && last?.kind === 'rect' && last.w < 4 && last.h < 4) items = before;
    if (items === before) return paint();
    const next = items;
    items = before;
    commit(next);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  bar.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('button');
    if (!btn) return;
    if (btn.dataset.tool) {
      tool = root.dataset.tool = btn.dataset.tool;
      root.classList.add('is-armed');
      bar.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      return;
    }
    const name = btn.dataset.act;
    if (name === 'color') {
      ink = (ink + 1) % COLORS.length;
      root.style.setProperty('--ink', COLORS[ink]);
    } else if (name === 'undo' && past.length) {
      future.push(items);
      items = past.pop()!;
      sync();
    } else if (name === 'redo' && future.length) {
      past.push(items);
      items = future.pop()!;
      sync();
    } else if (name === 'clear') {
      paper = '';
      if (items.length) commit([]);
      else paint();
    }
  });

  root.dataset.tool = tool;
  bar.hidden = false;
  new ResizeObserver(resize).observe(canvas);
  document.fonts.load(font(40)).then(() => { if (!touched) resize(); });
}
