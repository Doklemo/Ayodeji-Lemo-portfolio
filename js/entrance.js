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
    'img/mockup_kairos.webp',
    'img/previews/rain-0.webp',
    'img/previews/rain-1.webp',
    'img/previews/rain-2.webp',
    'img/previews/rain-3.webp',
  ];
  const loadingDuration = 3000;
  const rainSettleDuration = 480;
  const tiles = [];
  const strips = [];
  let decoded = 0;
  function clearStrips() {
    for (const strip of strips) strip.remove();
    strips.length = 0;
    canvas.style.visibility = '';
  }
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
    clearStrips();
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

  // Rasterise only the rows that can cross the phone screen during the intro.
  // The final frame still uses the original canvas for the matching-card reveal.
  function prepareStrips() {
    const step = tileHeight + columnWidth * .16;
    const scale = canvas.width / width;
    const sliceWidth = Math.ceil(tileWidth * scale);
    const travel = Math.ceil((loadingDuration / 1000 * 215 + columnCount * 23) / step) + 1;
    const rows = Math.ceil(height / step) + travel + 2;
    for (let col = 0; col < columnCount; col++) {
      const strip = document.createElement('canvas');
      strip.width = sliceWidth;
      strip.height = Math.ceil(rows * step * scale);
      const ctx = strip.getContext('2d');
      if (!ctx) { clearStrips(); return; }
      ctx.scale(scale, scale);
      const first = col % 2 ? -2 : -travel;
      for (let row = 0; row < rows; row++) {
        const index = ((row + first + col * 7) % tiles.length + tiles.length) % tiles.length;
        ctx.drawImage(tiles[index], 0, row * step, tileWidth, tileHeight);
      }
      Object.assign(strip.style, {
        position:'absolute', top:first * step + 'px',
        left:columnWidth * col + (columnWidth - tileWidth) / 2 + 'px',
        width:strip.width / scale + 'px', height:strip.height / scale + 'px',
        willChange:'transform'
      });
      strips.push(strip);
      canvas.after(strip);
    }
    canvas.style.visibility = 'hidden';
  }

  function drawRain(elapsed, freeze = false) {
    if (freeze) clearStrips();
    else if (width <= 767 && height <= 1400 && decoded === sources.length) {
      if (!strips.length) prepareStrips();
      if (strips.length) {
        strips.forEach((strip, col) => {
          strip.style.transform = 'translateY(' + columnOffset(col, elapsed) + 'px)';
        });
        return;
      }
    }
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
      const distance = columnOffset(column, elapsed);
      const rowsPassed = Math.floor(distance / step);
      const offset = distance - rowsPassed * step;
      const x = columnWidth * column + (columnWidth - tileWidth) / 2;

      for (let row = -1; row < rowCount; row++) {
        const y = row * step + offset;
        const tileRow = row - rowsPassed;
        const tileIndex = ((tileRow + column * 7) % tiles.length + tiles.length) % tiles.length;
        context.drawImage(tiles[tileIndex], x, y, tileWidth, tileHeight);

        if (!freeze) continue;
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

  function columnOffset(column, elapsed) {
    const speed = 145 + (column * 31) % 70;
    return (column % 2 ? -1 : 1) * elapsed * speed / 1000 + column * 23;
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
    clearStrips();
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
    }, { ...timeline, easing: 'cubic-bezier(.26, .04, .12, 1)' });
    tileImage.animate([
      { opacity: 1 },
      { opacity: 1, offset: 0.24 },
      { opacity: 0, offset: 0.75 },
      { opacity: 0 },
    ], timeline);
    // Bring the real card fully into view before the matching overlay dissolves.
    tile.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], timeline);
    destinationAnimations.push(
      target.image.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 },
        { opacity: 1, offset: 0.8 }, { opacity: 1 }], timeline)
    );
    return handoff.finished;
  }

  function revealHomepage() {
    document.dispatchEvent(new Event("rainreveal"));
    const timeline = { duration: 720, fill: 'both' };
    const rainFade = scene.animate({ opacity: [1, 0] }, {
      ...timeline,
      easing: 'cubic-bezier(.42, 0, .32, 1)',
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
    const elapsed = Math.min(Math.max(0, now - start), loadingDuration);
    const progress = Math.min(100, Math.floor(100 * elapsed / loadingDuration));
    const settling = Math.max(0, elapsed - (loadingDuration - rainSettleDuration));
    // Integrate a smoothstep slowdown so both acceleration and speed end at zero.
    const u = settling / rainSettleDuration;
    const rainElapsed = elapsed - rainSettleDuration * u ** 3 * (1 - u / 2);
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
    }).finally(() => { decoded++; });
  }

  window.addEventListener('resize', resize, listenerOptions);
  window.addEventListener('pagehide', dismiss, listenerOptions);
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
  showIntroSkip(dismiss, listeners.signal);
  resize();
  const start = performance.now();
  frame = requestAnimationFrame(tick);
})();
