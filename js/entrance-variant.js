function showIntroSkip(dismiss, signal) {
  const button = document.querySelector('.intro-skip');
  const options = { signal };
  button.hidden = false;

  // Coalesce high-frequency pointer input into one layout read per frame.
  let pendingFrame = 0;
  let pointer;
  function positionSkip() {
    pendingFrame = 0;
    const event = pointer;
    if (event.pointerType !== 'mouse') {
      button.classList.remove('is-following');
      return;
    }
    if (button.matches(':focus-visible')) return;

    const width = button.offsetWidth;
    const height = button.offsetHeight;
    const x = event.clientX + width + 24 < innerWidth
      ? event.clientX + 18 : Math.max(6, event.clientX - width - 12);
    const y = event.clientY + height + 20 < innerHeight
      ? event.clientY + 14 : Math.max(6, event.clientY - height - 10);
    button.style.setProperty('--intro-skip-position', `translate(${x}px, ${y}px)`);
    button.classList.add('is-following');
  }
  window.addEventListener('pointermove', event => {
    pointer = event;
    if (!pendingFrame) pendingFrame = requestAnimationFrame(positionSkip);
  }, options);
  window.addEventListener('pointerdown', (event) => {
    if (!button.contains(event.target)) dismiss();
  }, options);
  document.addEventListener('focusin', (event) => {
    if (event.target !== button) dismiss();
  }, options);
  button.addEventListener('click', (event) => {
    dismiss();
    if (event.detail === 0) document.querySelector('#main').focus({ preventScroll: true });
  }, options);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(pendingFrame);
    button.hidden = true;
    document.dispatchEvent(new Event('introend'));
  }, { once: true });
}

(() => {
  const navigation = performance.getEntriesByType('navigation')[0];
  if (document.hidden || location.hash || navigation?.type === 'back_forward' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const preview = new URLSearchParams(location.search).get('entrance');
  if (preview === 'rain' || preview === 'puzzle') {
    document.documentElement.dataset.entrance = preview;
    return;
  }

  const storageKey = 'portfolio-last-entrance';
  let variant;
  try {
    variant = localStorage.getItem(storageKey) === 'rain' ? 'puzzle' : 'rain';
    localStorage.setItem(storageKey, variant);
  } catch {
    // The entrance still works when browser storage is unavailable.
    variant = Math.random() < 0.5 ? 'rain' : 'puzzle';
  }
  document.documentElement.dataset.entrance = variant;
})();
