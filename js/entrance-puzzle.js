(() => {
  if (document.documentElement.dataset.entrance !== 'puzzle') return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const entrance = document.querySelector('.puzzle-entrance');
  const board = entrance.querySelector('.puzzle-pieces');
  const counter = entrance.querySelector('.puzzle-progress');
  const navigationBar = document.querySelector('.site-nav');
  const hero = document.querySelector('.hero');
  const gallery = hero.querySelector('.hero-media-background');
  const galleryMotion = gallery.getAnimations().find(({ animationName }) => animationName === 'scroll-horizontal');
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };
  const loadingDuration = 2000;
  const pieces = [];
  let frame;
  let dismissed = false;

  // Reverse the tab direction on neighboring edges so their outlines interlock.
  function edge(length, tab) {
    if (!tab) return `l ${length[0]} ${length[1]}`;
    const [dx, dy] = length;
    const size = Math.hypot(dx, dy);
    const point = (along, normal = 0) => `${dx * along + dy / size * normal * tab} ${dy * along - dx / size * normal * tab}`;
    const peak = point(0.15, 13);
    return `l ${point(0.35)} c ${point(0.15)} ${point(0.03, 13)} ${peak}
      c ${point(0.12)} ${point(0, -13)} ${point(0.15, -13)} l ${point(0.35)}`;
  }

  function preparePieces(width, height) {
    const columns = width >= 900 ? 5 : width >= 600 ? 4 : 3;
    const rows = 4;
    const template = document.createElement('div');
    template.className = 'puzzle-page';
    template.style.width = `${width}px`;
    template.style.height = `${height}px`;
    template.append(navigationBar.cloneNode(true), hero.cloneNode(true));
    template.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    template.querySelectorAll('.animate-fade-up').forEach((node) => node.classList.remove('animate-fade-up'));
    template.querySelector('.scrolling-track + .scrolling-track')?.remove();
    [...template.querySelectorAll('.mockup-item')].slice(Math.ceil(width / 130) + 1)
      .forEach((item) => item.remove());

    const fragment = document.createDocumentFragment();
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column;
        const x = Math.round(column * width / columns);
        const y = Math.round(row * height / rows);
        const w = Math.round((column + 1) * width / columns) - x;
        const h = Math.round((row + 1) * height / rows) - y;
        const tab = (row + column) % 2 ? 1 : -1;
        const piece = document.createElement('div');
        piece.className = 'puzzle-piece';
        Object.assign(piece.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });

        const slice = document.createElement('div');
        slice.className = 'puzzle-slice';
        slice.style.clipPath = `path('M 0 0
          ${edge([w, 0], row ? tab : 0)}
          ${edge([0, h], column < columns - 1 ? tab : 0)}
          ${edge([-w, 0], row < rows - 1 ? tab : 0)}
          ${edge([0, -h], column ? tab : 0)} Z')`.replace(/\s+/g, ' ');
        const page = template.cloneNode(true);
        page.style.left = `${-x}px`;
        page.style.top = `${-y}px`;
        slice.append(page);
        piece.append(slice);
        fragment.append(piece);

        const slot = (index * 7 + 3) % (rows * columns);
        const scatterX = (slot % columns - column) * width / columns + (index * 29 % 41) - 20;
        const scatterY = (Math.floor(slot / columns) - row) * height / rows + (index * 17 % 37) - 18;
        const rotation = (index * 19 % 37) - 18;
        const scale = 0.72 + (index % 4) * 0.025;
        const spread = `translate(${scatterX}px, ${scatterY}px) rotate(${rotation}deg) scale(${scale})`;
        piece.style.transform = spread;
        pieces.push({ piece, spread });
      }
    }
    board.append(fragment);
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    listeners.abort();
    cancelAnimationFrame(frame);
    entrance.hidden = true;
    entrance.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    board.replaceChildren();
    galleryMotion?.play();
  }

  function assemble() {
    counter.animate({ opacity: [1, 0] }, { duration: 280, fill: 'forwards' });
    const stagger = Math.min(135, Math.round(1900 / (pieces.length - 1)));
    const arrivals = pieces.map(({ piece, spread }, index) => {
      piece.style.zIndex = String(index + 1);
      return piece.animate({
        transform: [spread, 'translate(0, 0) rotate(0deg) scale(1)'],
      }, {
        delay: index * stagger,
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }).finished;
    });

    Promise.all(arrivals).then(() => {
      if (dismissed) return;
      entrance.animate({ opacity: [1, 0] }, { duration: 180, fill: 'forwards' }).finished.then(dismiss, dismiss);
    }, dismiss);
  }

  if (document.hidden) return;
  if (galleryMotion) {
    galleryMotion.pause();
    galleryMotion.currentTime = 0;
  }
  entrance.hidden = false;
  preparePieces(entrance.clientWidth, entrance.clientHeight);

  window.addEventListener('resize', dismiss, listenerOptions);
  window.addEventListener('pagehide', dismiss, listenerOptions);
  window.addEventListener('pointerdown', dismiss, listenerOptions);
  document.addEventListener('focusin', dismiss, listenerOptions);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismiss();
  }, listenerOptions);
  reducedMotion.addEventListener('change', dismiss, listenerOptions);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dismiss();
  }, listenerOptions);

  const start = performance.now();
  let previousProgress = 0;
  function tick(now) {
    const progress = Math.min(100, Math.floor(100 * (now - start) / loadingDuration));
    if (progress !== previousProgress) {
      counter.textContent = `${progress}%`;
      previousProgress = progress;
    }
    if (progress === 100) {
      assemble();
    } else {
      frame = requestAnimationFrame(tick);
    }
  }
  frame = requestAnimationFrame(tick);
})();
