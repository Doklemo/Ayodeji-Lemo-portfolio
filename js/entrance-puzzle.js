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
    // Trim the duplicated slider in an inert document before any images can load.
    const inertDocument = document.createElement('template').content.ownerDocument;
    const template = inertDocument.createElement('div');
    template.className = 'puzzle-page';
    template.style.width = `${width}px`;
    template.style.height = `${height}px`;
    template.append(inertDocument.importNode(navigationBar, true), inertDocument.importNode(hero, true));
    template.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    template.querySelectorAll('.animate-fade-up').forEach((node) => node.classList.remove('animate-fade-up'));
    template.querySelector('.scrolling-track + .scrolling-track')?.remove();
    [...template.querySelectorAll('.mockup-item')].slice(Math.ceil(width / 130) + 1)
      .forEach((item) => item.remove());

    const fragment = document.createDocumentFragment();
    const navBottom = navigationBar.getBoundingClientRect().bottom;
    const media = hero.querySelector('.hero-media');
    const mediaTop = media.offsetTop;
    const mediaBottom = mediaTop + media.offsetHeight;
    const mobile = width < 768;
    if (mobile) {
      template.querySelector('.nav-links')?.remove();
      template.querySelector('.hero-name-portrait')?.remove();
    }
    for (let row = 0; row < rows; row++) {
      const y = Math.round(row * height / rows);
      const h = Math.round((row + 1) * height / rows) - y;
      // Reuse a cropped template for each row, retaining space for the tabs.
      const rowTemplate = template.cloneNode(true);
      if (y > navBottom + 24) rowTemplate.querySelector('.site-nav').remove();
      if (y + h + 24 < mediaTop) rowTemplate.querySelector('.hero-media').remove();
      if (mobile && y > mediaBottom + 24) {
        rowTemplate.querySelector('.hero').remove();
      } else if (mobile && y > mediaTop + 24) {
        const reel = rowTemplate.querySelector('.hero-media');
        reel.style.position = 'absolute';
        reel.style.top = mediaTop + 'px';
        rowTemplate.querySelector('.hero').replaceWith(reel);
      }
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column;
        const x = Math.round(column * width / columns);
        const w = Math.round((column + 1) * width / columns) - x;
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
        const page = rowTemplate.cloneNode(true);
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
    pieces.length = 0;
    galleryMotion?.play();
  }

  function assemble() {
    const fade = 'cubic-bezier(.4, 0, .2, 1)';
    counter.animate({ opacity: [1, 0] }, { duration: 300, easing: fade, fill: 'forwards' });
    // Keep the assembly window steady while allowing each piece time to settle.
    const stagger = Math.min(135, 1780 / Math.max(1, pieces.length - 1));
    const arrivals = pieces.map(({ piece, spread }, index) => {
      piece.style.zIndex = String(index + 1);
      return piece.animate({
        transform: [spread, 'translate(0, 0) rotate(0deg) scale(1)'],
      }, {
        delay: index * stagger,
        duration: 540,
        easing: 'cubic-bezier(.24, .08, .16, 1)',
        fill: 'forwards',
      }).finished;
    });

    Promise.all(arrivals).then(() => {
      if (dismissed) return;
      entrance.animate({ opacity: [1, 0] }, { duration: 220, easing: fade, fill: 'forwards' }).finished.then(dismiss, dismiss);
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
  showIntroSkip(dismiss, listeners.signal);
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
    const progress = Math.min(100, Math.floor(100 * Math.max(0, now - start) / loadingDuration));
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
