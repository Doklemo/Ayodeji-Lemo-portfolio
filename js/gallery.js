(() => {
  const media = document.querySelector('.hero-media');
  const reel = media.querySelector('.hero-media-background');
  const track = reel.firstElementChild;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = document.querySelector('.hero-name-highlight');
  portrait.addEventListener('pointermove', event => {
    const rect = portrait.getBoundingClientRect();
    portrait.style.setProperty('--tilt', ((event.clientX - rect.left) / rect.width - .5) * 24 + 'deg');
  });

  // Puzzle pieces already contain the final headline. Only stagger the rain handoff.
  document.addEventListener('rainreveal', () => {
    if (motion.matches) return;
    document.querySelectorAll('#main .hero-strong > span').forEach((line, index) => {
      line.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }],
        { duration: 440, delay: index * 75, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards' });
    });
  });

  reel.querySelectorAll('img').forEach(image => {
    image.draggable = false;
  });
  const animation = reel.getAnimations().find(a => a.animationName === 'scroll-horizontal');
  if (!animation) {
    media.style.overflowX = 'auto';
    return;
  }

  // Seek the original CSS animation so the entrance and drag share one position.
  const duration = animation.effect.getTiming().duration;
  // Keep the reel's position while it is off screen.
  new IntersectionObserver(([entry]) => {
    media.classList.toggle('offscreen', !entry.isIntersecting);
  }).observe(media);
  function seek(time, distance) {
    const offset = time + distance / track.getBoundingClientRect().width * duration;
    animation.currentTime = ((offset % duration) + duration) % duration;
  }
  // Apply drag distance on top of the running animation.
  let previousX;
  media.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    previousX = event.clientX;
    media.setPointerCapture(event.pointerId);
  });
  media.addEventListener('pointermove', event => {
    if (!event.isPrimary || !media.hasPointerCapture(event.pointerId)) return;
    seek(animation.currentTime, previousX - event.clientX);
    previousX = event.clientX;
  });
  media.tabIndex = 0;
  media.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();

    seek(animation.currentTime, Math.min(media.clientWidth * .65, 320) * (event.key === 'ArrowLeft' ? -1 : 1));
  });
})();
