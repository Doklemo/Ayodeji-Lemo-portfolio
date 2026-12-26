(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.22,.75,.24,1)';

  const pane = document.querySelector('#ui-visuals-pane');
  const cards = [...pane.querySelectorAll('.visual-card')];
  const dialog = document.getElementById('visuals-lightbox');
  const image = dialog.querySelector('img');
  const video = dialog.querySelector('video');
  const counter = dialog.querySelector('#visual-count');
  let index = 0;

  const clips = [...pane.querySelectorAll('video')];
  const inView = new Set();
  function syncVideos() {
    clips.forEach(clip => {
      if (inView.has(clip) && !dialog.open && !reduced.matches && !document.hidden) {
        clip.play().catch(() => {});
      } else clip.pause();
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        inView.add(target);
        if (target.preload === 'none') target.preload = 'metadata';
      } else inView.delete(target);
    }
    syncVideos();
  });
  clips.forEach(clip => observer.observe(clip));
  reduced.addEventListener('change', syncVideos);
  document.addEventListener('visibilitychange', syncVideos);

  function display(next, opening = false) {
    index = (next + cards.length) % cards.length;
    const card = cards[index];
    const caption = card.getAttribute('aria-label');
    const isVideo = card.dataset.category === 'Motion';
    video.pause();
    video.hidden = !isVideo;
    image.hidden = isVideo;
    const media = isVideo ? video : image;
    media.src = card.dataset.src;
    if (isVideo) {
      video.setAttribute('aria-label', caption);
      if (!reduced.matches) video.play().catch(() => {});
    } else image.alt = caption;
    counter.textContent = (index + 1) + ' / ' + cards.length;
    if (opening) {
      dialog.showModal();
      syncVideos();
    }
    if (reduced.matches) return;
    const from = card.querySelector('.visual-img').getBoundingClientRect();
    const to = media.getBoundingClientRect();
    const dx = from.left + from.width/2 - to.left - to.width/2;
    const dy = from.top + from.height/2 - to.top - to.height/2;
    const start = opening ? 'translate(' + dx + 'px,' + dy + 'px) scale(' + Math.min(from.width/to.width,from.height/to.height) + ')' : 'scale(.985)';
    media.animate([{ transform:start, opacity:opening ? .85 : .35 },{transform:'none',opacity:1}],
      {duration:opening ? 350 : 180,easing:ease});
  }
  cards.forEach((card, i) => card.addEventListener('click', () => display(i, true)));
  const [prev,next] = dialog.querySelectorAll('.viewer-footer button');
  prev.addEventListener('click', () => display(index-1));
  next.addEventListener('click', () => display(index+1));
  dialog.querySelector('.lightbox-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', e => {
    if (e.target === video || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    display(index + (e.key === 'ArrowRight' ? 1 : -1));
  });
  let touch;
  dialog.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? e.touches[0] : null; });
  dialog.addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.clientX;
    const dy = e.changedTouches[0].clientY - touch.clientY;
    if (Math.abs(dx) > Math.max(48,Math.abs(dy)*1.5)) display(index + (dx < 0 ? 1 : -1));
    touch = null;
  });
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    image.removeAttribute('src');
    syncVideos();
  });
})();
