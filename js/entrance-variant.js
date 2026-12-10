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
