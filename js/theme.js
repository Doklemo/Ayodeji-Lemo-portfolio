// Restore the choice before the first paint, including on case study pages.
document.documentElement.dataset.theme = 'dark';
try {
  if (localStorage.getItem('portfolio-theme') === 'light') {
    document.documentElement.dataset.theme = 'light';
  }
} catch { /* Keep dark mode when storage is unavailable. */ }
