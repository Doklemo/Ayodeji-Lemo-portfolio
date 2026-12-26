// Restore the choice before the first paint, including on case study pages.
try {
  if (localStorage.getItem('portfolio-theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
  }
} catch { /* Private browsing may block storage. */ }
