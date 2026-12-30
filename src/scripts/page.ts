// Progressive behaviours: without JS every plate is visible, every video keeps the browser's
// native controls (no autoplay), tool tiles still lift on hover, and images keep the normal cursor.

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function reveals() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-words]')) {
    const words = el.textContent!.trim().split(/\s+/);
    el.replaceChildren(
      ...words.flatMap((word, i) => {
        const s = document.createElement('span');
        s.className = 'w';
        s.style.setProperty('--w', String(i));
        s.textContent = word;
        return i ? [' ', s] : [s];
      }),
    );
  }
  // Things start hidden only once this script is running, so a failed load never hides content.
  document.documentElement.classList.add('js');
  const plates = document.querySelectorAll<HTMLElement>('[data-reveal], [data-words]');
  if (reduceMotion() || !('IntersectionObserver' in window)) {
    plates.forEach((p) => p.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  plates.forEach((p) => io.observe(p));
}

function reels() {
  const videos = [...document.querySelectorAll<HTMLVideoElement>('video[data-reel]')];
  if (!videos.length) return;
  document.documentElement.classList.add('has-reels');

  // Posters are attached shortly before a clip scrolls into view, so they never compete with the hero.
  const attachPoster = (v: HTMLVideoElement) => {
    if (v.dataset.poster && !v.poster) v.poster = v.dataset.poster;
  };
  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          attachPoster(e.target as HTMLVideoElement);
          near.unobserve(e.target);
        }
      },
      { rootMargin: '900px 0px' },
    );
    videos.forEach((v) => near.observe(v));
  } else {
    videos.forEach(attachPoster);
  }

  // Visitor's explicit pause wins over autoplay-in-view.
  const pausedByUser = new WeakSet<HTMLVideoElement>();

  const sync = (v: HTMLVideoElement) => {
    const fig = v.closest('.reel')!;
    const playBtn = fig.querySelector<HTMLButtonElement>('[data-reel-play]')!;
    const soundBtn = fig.querySelector<HTMLButtonElement>('[data-reel-sound]')!;
    const playing = !v.paused;
    fig.classList.toggle('is-playing', playing);
    playBtn.setAttribute('aria-label', playing ? playBtn.dataset.labelPause! : playBtn.dataset.labelPlay!);
    soundBtn.setAttribute('aria-pressed', String(!v.muted));
    soundBtn.setAttribute('aria-label', v.muted ? soundBtn.dataset.labelOn! : soundBtn.dataset.labelOff!);
    fig.classList.toggle('has-sound', !v.muted);
  };

  const play = (v: HTMLVideoElement) => {
    attachPoster(v);
    if (v.preload === 'none') v.preload = 'auto';
    v.play().catch(() => {});
  };

  for (const v of videos) {
    const fig = v.closest('.reel')!;
    v.controls = false;
    v.addEventListener('play', () => sync(v));
    v.addEventListener('pause', () => sync(v));
    v.addEventListener('volumechange', () => sync(v));

    fig.querySelector('[data-reel-play]')!.addEventListener('click', () => {
      if (v.paused) {
        pausedByUser.delete(v);
        play(v);
      } else {
        pausedByUser.add(v);
        v.pause();
      }
    });

    fig.querySelector('[data-reel-sound]')!.addEventListener('click', () => {
      const unmute = v.muted;
      // Only one clip speaks at a time.
      if (unmute) videos.forEach((o) => { if (o !== v) o.muted = true; });
      v.muted = !unmute;
      if (unmute && v.paused) { pausedByUser.delete(v); play(v); }
    });
    sync(v);
  }

  // Muted loops run only while on screen, and never on their own under reduced motion.
  if (reduceMotion() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target as HTMLVideoElement;
        if (e.isIntersecting && e.intersectionRatio >= 0.5) {
          if (!pausedByUser.has(v)) play(v);
        } else if (!v.paused) {
          v.pause();
        }
      }
    },
    { threshold: [0, 0.5] },
  );
  videos.forEach((v) => io.observe(v));
}

// Mouse and trackpad only: touch screens and reduced motion get static tiles and the normal cursor.
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches && !reduceMotion();

// Galleries: a small VIEW label replaces the cursor over images and eases after the pointer.
function viewCursor() {
  const el = document.querySelector<HTMLElement>('.view-cursor');
  if (!el || !finePointer()) return;
  document.documentElement.classList.add('has-view');

  let x = 0, y = 0, tx = 0, ty = 0;
  let on = false;
  let raf = 0;

  const loop = () => {
    x += (tx - x) * 0.2;
    y += (ty - y) * 0.2;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    raf = on || Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(loop) : 0;
  };

  const update = (target: Element | null) => {
    const over = !!target?.closest('[data-view] .plate-frame, [data-cursor]');
    if (over && !on) {
      // Appear where the pointer is, then follow it.
      x = tx;
      y = ty;
    }
    if (over !== on) {
      on = over;
      el.classList.toggle('is-on', on);
    }
    if (on && !raf) raf = requestAnimationFrame(loop);
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX;
      ty = e.clientY;
      update(e.target as Element);
    },
    { passive: true },
  );
  // Scrolling moves images under a still pointer.
  let scrollFrame = 0;
  window.addEventListener(
    'scroll',
    () => {
      if (scrollFrame || (!on && !tx)) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        update(document.elementFromPoint(tx, ty));
      });
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => update(null));
}

// Galleries: each image opens larger in a native <dialog> (Esc, click anywhere, or Close to leave).
function lightbox() {
  const dlg = document.querySelector<HTMLDialogElement>('dialog.lightbox');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  const stage = dlg.querySelector('.lightbox-stage')!;
  let opener: HTMLButtonElement | null = null;

  const open = (frame: Element, btn: HTMLButtonElement) => {
    // Same sources as the plate, re-picked for the full viewport.
    const pic = frame.querySelector('picture')!.cloneNode(true) as HTMLPictureElement;
    pic.querySelectorAll('source, img').forEach((el) => el.setAttribute('sizes', '100vw'));
    const img = pic.querySelector('img')!;
    img.loading = 'eager';
    img.removeAttribute('fetchpriority');
    stage.replaceChildren(pic);
    opener = btn;
    dlg.showModal();
  };

  for (const frame of document.querySelectorAll('[data-view] .plate-frame')) {
    const img = frame.querySelector('img');
    if (!img) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'plate-open';
    btn.setAttribute('aria-label', `${dlg.dataset.openLabel}: ${img.alt}`);
    btn.addEventListener('click', () => open(frame, btn));
    frame.append(btn);
  }

  dlg.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => {
    stage.replaceChildren();
    opener?.focus({ preventScroll: true });
    opener = null;
  });
}

// The intro's code (and its photos) is fetched only once its stage enters the viewport, so nothing of it
// competes with the hero; until then the markup's final frame is the poster. Under reduced motion it is
// never fetched and that frame simply stays.
function intro() {
  const section = document.querySelector<HTMLElement>('[data-intro]');
  if (!section || reduceMotion() || !('IntersectionObserver' in window) || !('animate' in Element.prototype)) return;
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      import('./intro').then((m) => m.initIntro(section));
    },
    { threshold: 0 },
  );
  near.observe(section.querySelector('.intro-stage')!);
}

// Everything that moves by itself listens to one switch (WCAG 2.2.2).
let still = false;
function motionSwitch() {
  const btn = document.querySelector<HTMLButtonElement>('[data-motion]');
  if (!btn || reduceMotion()) return;
  btn.hidden = false;
  btn.addEventListener('click', () => {
    still = !still;
    document.documentElement.classList.toggle('is-still', still);
    const label = still ? btn.dataset.play! : btn.dataset.pause!;
    btn.setAttribute('aria-label', label);
    btn.title = label;
  });
}

// Runs `step` every `ms` while `el` is on screen, the tab is visible and motion is on.
function every(el: Element, ms: number, step: () => void) {
  if (reduceMotion()) return;
  let seen = false;
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; }).observe(el);
  setInterval(() => { if (seen && !still && !document.hidden) step(); }, ms);
}

// Hero: the sticker changes word and colour; its width follows the word.
function sticker() {
  const box = document.querySelector<HTMLElement>('[data-sticker]');
  if (!box) return;
  const words = [...box.children] as HTMLElement[];
  let at = 0;
  const fit = () => { box.style.width = `${words[at].offsetWidth}px`; };
  document.fonts.ready.then(fit);
  window.addEventListener('resize', fit, { passive: true });
  every(box, 2400, () => {
    words[at].classList.remove('is-on');
    at = (at + 1) % words.length;
    words[at].classList.add('is-on');
    fit();
  });
}

// The board lies back at the top of the page and straightens as it scrolls into view.
function boardTilt(board: HTMLElement) {
  if (reduceMotion()) return;
  let frame = 0;
  const set = () => {
    frame = 0;
    board.style.setProperty('--tilt', Math.max(0, 1 - window.scrollY / 380).toFixed(3));
  };
  set();
  window.addEventListener('scroll', () => { frame ||= requestAnimationFrame(set); }, { passive: true });
}

function board() {
  const el = document.querySelector<HTMLElement>('[data-board]');
  if (!el) return;
  boardTilt(el);
  import('./board').then((m) => m.initBoard(el));
}

// The ground behind the projects takes the tint of the card on top.
function tints() {
  const section = document.querySelector<HTMLElement>('.works');
  if (!section || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) section.style.setProperty('--tint', (e.target as HTMLElement).dataset.tint!);
    },
    { rootMargin: '-45% 0px -45% 0px' },
  );
  section.querySelectorAll('[data-tint]').forEach((el) => io.observe(el));
}

// Nav: mark the section being read; the phone menu closes when one of its links is followed.
function nav() {
  const mark = (key: string) => {
    for (const a of document.querySelectorAll('[data-nav]')) {
      if (a.getAttribute('data-nav') === key) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  if (document.body.dataset.page === 'case') mark('work');
  else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => { for (const e of entries) if (e.isIntersecting) mark((e.target as HTMLElement).dataset.section!); },
      { rootMargin: '-40% 0px -55% 0px' },
    );
    document.querySelectorAll('[data-section]').forEach((el) => io.observe(el));
  }
  const menu = document.getElementById('menu');
  menu?.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) menu.hidePopover?.();
  });
}

function steps() {
  const list = document.querySelector('[data-steps]');
  if (!list) return;
  let at = 0;
  every(list, 1500, () => {
    list.children[at].classList.remove('is-on');
    at = (at + 1) % list.children.length;
    list.children[at].classList.add('is-on');
  });
}

// Footer: the line types one verb after another.
function typing() {
  const el = document.querySelector<HTMLElement>('[data-words-list]');
  if (!el) return;
  const words = el.dataset.wordsList!.split('|');
  let word = 0;
  let n = words[0].length;
  let dir = -1;
  let hold = 14;
  every(el, 90, () => {
    if (hold-- > 0) return;
    hold = 0;
    n += dir;
    if (n <= 0) {
      n = 0;
      dir = 1;
      word = (word + 1) % words.length;
    } else if (n >= words[word].length) {
      dir = -1;
      hold = 18;
    }
    // A no-break space keeps the line's height while the word is empty.
    el.textContent = words[word].slice(0, n) || '\u00a0';
  });
}

// The form writes the message; the visitor's own mail app or WhatsApp sends it.
function contactForm() {
  const form = document.querySelector<HTMLFormElement>('.card-form');
  if (!form) return;
  form.hidden = false;
  const message = form.elements.namedItem('message') as HTMLTextAreaElement;
  const error = form.querySelector<HTMLElement>('.form-error')!;
  message.addEventListener('input', () => {
    error.textContent = '';
    message.removeAttribute('aria-invalid');
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const get = (k: string) => (form.elements.namedItem(k) as HTMLInputElement).value.trim();
    if (!get('message')) {
      error.textContent = form.dataset.required!;
      message.setAttribute('aria-invalid', 'true');
      message.focus();
      return;
    }
    const subject = get('subject') || form.dataset.greeting!;
    const body = [get('message'), get('name')].filter(Boolean).join('\n\n');
    const via = (e.submitter as HTMLButtonElement | null)?.value;
    if (via === 'wa') window.open(`${form.dataset.wa}?text=${encodeURIComponent(`${subject}\n\n${body}`)}`, '_blank', 'noopener');
    else location.href = `${form.dataset.mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
}

// Jumps need real heights: lay out every skipped chapter before the browser scrolls to an anchor.
function anchors() {
  const root = document.documentElement;
  const layOut = () => root.classList.add('is-laid-out');
  if (location.hash.length > 1) {
    layOut();
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }
  addEventListener('hashchange', layOut);
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a');
    if (a?.hash && a.pathname === location.pathname) layOut();
  }, { capture: true });
}

export function initPage() {
  anchors();
  intro();
  reveals();
  reels();
  viewCursor();
  lightbox();
  motionSwitch();
  sticker();
  board();
  tints();
  nav();
  steps();
  typing();
  contactForm();
}
