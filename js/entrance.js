(() => {
  if (document.documentElement.dataset.entrance !== 'rain') return;

  const entrance = document.querySelector('.entrance');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const canvas = entrance.querySelector('canvas');
  const scene = entrance.querySelector('.entrance-scene');
  const counter = entrance.querySelector('.entrance-progress');
  const gallery = document.querySelector('.hero-media-background');
  const context = canvas.getContext('2d');
  if (!context) return;
  const backgroundColor = getComputedStyle(scene).backgroundColor;

  const sources = [
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13].map((number) => `img/mockup_${number}.webp`),
    'img/UI visuals/Fintech.png',
    'img/UI visuals/TaskAPP2.png',
    'img/UI visuals/Iteration 5.png',
    'img/UI visuals/Pet App.png',
  ];
  const loadingDuration = 3000;
  const rainSettleDuration = 320;
  const tiles = [];
  let columnCount;
  let columnWidth;
  let tileWidth;
  let tileHeight;
  let width;
  let height;
  let frame;
  let previousProgress = 0;
  let finished = false;
  const revealTiles = [];
  let galleryMotion;
  const destinationAnimations = [];
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };

  function resize() {
    if (previousProgress === 100) {
      dismiss();
      return;
    }
    ({ width, height } = canvas.getBoundingClientRect());
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    columnCount = Math.max(3, Math.min(12, Math.round(width / 118)));
    columnWidth = width / columnCount;
    tileWidth = columnWidth * 0.76;
    tileHeight = tileWidth * 0.78;
  }

  function drawRain(elapsed, freeze = false) {
    context.clearRect(0, 0, width, height);
    const step = tileHeight + columnWidth * 0.16;
    const rowCount = Math.ceil(height / step) + 1;
    const candidates = [];
    const destinations = new Map();
    if (freeze) {
      const animation = gallery?.getAnimations().find(({ animationName }) => animationName === 'scroll-horizontal');
      if (animation?.playState === 'running') {
        galleryMotion = animation;
        galleryMotion.pause();
      }
      for (const image of gallery?.querySelectorAll('.mockup-img') ?? []) {
        const rect = image.getBoundingClientRect();
        const visibleWidth = Math.min(rect.right, width) - Math.max(rect.left, 0);
        const visibleHeight = Math.min(rect.bottom, height) - Math.max(rect.top, 0);
        if (visibleWidth < 16 || visibleHeight < 24 || !image.naturalWidth) continue;
        const matches = destinations.get(image.src) ?? [];
        matches.push({ image, rect });
        destinations.set(image.src, matches);
      }
    }

    for (let column = 0; column < columnCount; column++) {
      const direction = column % 2 === 0 ? 1 : -1;
      const speed = 145 + (column * 31) % 70;
      const distance = direction * elapsed * speed / 1000 + column * 23;
      const rowsPassed = Math.floor(distance / step);
      const offset = distance - rowsPassed * step;
      const x = columnWidth * column + (columnWidth - tileWidth) / 2;

      for (let row = -1; row < rowCount; row++) {
        const y = row * step + offset;
        const tileRow = row - rowsPassed;
        const tileIndex = ((tileRow + column * 7) % tiles.length + tiles.length) % tiles.length;
        context.drawImage(tiles[tileIndex], x, y, tileWidth, tileHeight);

        const targets = destinations.get(tiles[tileIndex].dataset.source);
        if (targets && y >= 0 && y + tileHeight <= height) {
          const cell = { image: tiles[tileIndex], x, y };
          for (const target of targets) {
            const targetX = (Math.max(0, target.rect.left) + Math.min(width, target.rect.right)) / 2;
            const targetY = (Math.max(0, target.rect.top) + Math.min(height, target.rect.bottom)) / 2;
            const score = Math.hypot(x + tileWidth / 2 - targetX, y + tileHeight / 2 - targetY);
            candidates.push({ cell, target, score });
          }
        }

      }
    }

    if (freeze) {
      const usedCells = new Set();
      const usedTargets = new Set();
      for (const { cell, target } of candidates.sort((a, b) => a.score - b.score)) {
        if (usedCells.has(cell) || usedTargets.has(target)) continue;
        usedCells.add(cell);
        usedTargets.add(target);
        revealTiles.push({ ...cell, target });
      }
    }
  }

  function dismiss() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    entrance.hidden = true;
    entrance.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    destinationAnimations.forEach((animation) => animation.cancel());
    galleryMotion?.play();
    entrance.querySelectorAll('.entrance-reveal-tile').forEach((tile) => tile.remove());
    canvas.width = canvas.height = 0;
    tiles.length = 0;
    revealTiles.length = 0;
  }

  function animateTile({ image, x, y, target }, timeline) {
    const { left, top, width: targetWidth, height: targetHeight } = target.rect;
    const tile = document.createElement('div');
    tile.className = 'entrance-reveal-tile';
    Object.assign(tile.style, {
      left: `${left}px`, top: `${top}px`,
      width: `${targetWidth}px`, height: `${targetHeight}px`,
      borderRadius: getComputedStyle(target.image.parentElement).borderRadius,
    });
    const tileImage = document.createElement('canvas');
    tileImage.width = image.width;
    tileImage.height = image.height;
    // Match the frozen tile before the homepage starts to show through it.
    const tileContext = tileImage.getContext('2d');
    tileContext.fillStyle = backgroundColor;
    tileContext.fillRect(0, 0, tileImage.width, tileImage.height);
    tileContext.drawImage(image, 0, 0);
    const fullImage = new Image();
    fullImage.src = target.image.src;
    fullImage.alt = '';
    tile.append(fullImage, tileImage);
    entrance.append(tile);
    context.clearRect(x, y, tileWidth, tileHeight);

    const handoff = tile.animate({
      transform: [
        `translate(${x - left}px, ${y - top}px) scale(${tileWidth / targetWidth}, ${tileHeight / targetHeight})`,
        'translate(0px, 0px) scale(1, 1)',
      ],
    }, { ...timeline, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    tileImage.animate([
      { opacity: 1 },
      { opacity: 1, offset: 0.24 },
      { opacity: 0, offset: 0.75 },
      { opacity: 0 },
    ], timeline);
    tile.animate([{ opacity: 1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], timeline);
    destinationAnimations.push(
      target.image.animate([{ opacity: 0 }, { opacity: 0, offset: 0.82 }, { opacity: 1 }], timeline)
    );
    return handoff.finished;
  }

  function revealHomepage() {
    const timeline = { duration: 560, fill: 'both' };
    const rainFade = scene.animate({ opacity: [1, 0] }, {
      ...timeline,
      easing: 'cubic-bezier(0.4, 0, 0.4, 1)',
    });

    if (!revealTiles.length) {
      rainFade.finished.then(dismiss, dismiss);
      return;
    }

    counter.animate([
      { opacity: 1 },
      { opacity: 1, offset: 0.12 },
      { opacity: 0, offset: 0.48 },
      { opacity: 0 },
    ], timeline);
    Promise.all([rainFade.finished, ...revealTiles.map((tile) => animateTile(tile, timeline))])
      .then(dismiss, dismiss);
  }

  function tick(now) {
    const elapsed = Math.min(now - start, loadingDuration);
    const progress = Math.min(100, Math.floor(100 * elapsed / loadingDuration));
    const settling = Math.max(0, elapsed - (loadingDuration - rainSettleDuration));
    const rainElapsed = elapsed - settling ** 2 / (2 * rainSettleDuration);
    if (tiles.length) drawRain(rainElapsed, progress === 100);

    if (progress !== previousProgress) {
      counter.textContent = `${progress}%`;
      previousProgress = progress;

      if (progress === 100) {
        revealHomepage();
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  }

  for (const source of sources) {
    const image = new Image();
    image.src = source;
    image.decode().then(() => {
      if (finished) return;
      const tile = document.createElement('canvas');
      tile.dataset.source = image.src;
      tile.width = 192;
      tile.height = 134;
      const scale = Math.max(tile.width / image.naturalWidth, tile.height / image.naturalHeight);
      const imageWidth = image.naturalWidth * scale;
      const imageHeight = image.naturalHeight * scale;
      const tileContext = tile.getContext('2d');
      tileContext.fillStyle = backgroundColor;
      tileContext.fillRect(0, 0, tile.width, tile.height);
      tileContext.drawImage(image, (tile.width - imageWidth) / 2, (tile.height - imageHeight) / 2, imageWidth, imageHeight);
      tiles.push(tile);
    }).catch(() => {
      // A missing thumbnail should never hold up the entrance.
    });
  }

  window.addEventListener('resize', resize, listenerOptions);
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

  if (document.hidden) {
    dismiss();
    return;
  }
  entrance.hidden = false;
  resize();
  const start = performance.now();
  frame = requestAnimationFrame(tick);
})();
