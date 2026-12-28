(() => {
  const media = document.querySelector('.hero-media');
  const reel = media.querySelector('.hero-media-background');
  const track = reel.firstElementChild;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = document.querySelector('.hero-name-highlight');
  portrait.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType !== 'mouse') return;
    const rect = portrait.getBoundingClientRect();
    portrait.style.setProperty('--tilt', ((event.clientX - rect.left) / rect.width - .5) * 14 + 'deg');
  });

  portrait.addEventListener('pointerleave', () => portrait.style.removeProperty('--tilt'));

  // Puzzle pieces already contain the final headline. Only stagger the rain handoff.
  document.addEventListener('rainreveal', () => {
    if (motion.matches) return;
    document.querySelectorAll('#main .hero-headline, #main .hero-sub, #main .hero-actions').forEach((line, index) => {
      line.animate([{ opacity: 0, translate: '0 9px' }, { opacity: 1, translate: '0 0' }],
        { duration: 470, delay: 70 + index * 60, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards' });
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

  // Keep one looping animation as the source of truth for both intros and dragging.
  const duration = animation.effect.getTiming().duration;
  let trackWidth = track.getBoundingClientRect().width;
  new ResizeObserver(([entry]) => {
    trackWidth = entry.borderBoxSize?.[0]?.inlineSize || track.getBoundingClientRect().width;
  }).observe(track);
  let frame = 0;
  let drag = null;
  function stopGlide() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (animation.playbackRate !== 1) animation.playbackRate = 1;
  }
  // Explicit play() during the intro handoff overrides CSS animation-play-state.
  // Respect visibility and motion preferences even after that handoff.
  function syncPlayback() {
    if (motion.matches || document.hidden || media.classList.contains('offscreen')) {
      stopGlide();
      animation.pause();
    } else if (!document.querySelector('.puzzle-entrance:not([hidden]), .entrance:not([hidden])')) {
      animation.play();
    }
  }
  new IntersectionObserver(([entry]) => {
    media.classList.toggle('offscreen', !entry.isIntersecting);
    syncPlayback();
  }).observe(media);
  motion.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);

  // Only ramp up after a full handoff. Skipping the intro stays instantaneous.
  document.addEventListener('introend', () => {
    queueMicrotask(syncPlayback);
    if (motion.matches || document.hidden || drag || animation.playState !== 'paused' ||
        ![...document.querySelectorAll('.entrance-progress')].some(el => el.textContent === '100%')) return;
    const start = performance.now();
    animation.playbackRate = 0;
    function resume(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 420));
      animation.playbackRate = t * t * (3 - 2 * t);
      if (t < 1) frame = requestAnimationFrame(resume);
    }
    frame = requestAnimationFrame(resume);
  }, {once:true});

  function shift(distance) {
    if (!trackWidth) return;
    const offset = animation.currentTime + distance / trackWidth * duration;
    animation.currentTime = ((offset % duration) + duration) % duration;
  }

  // Integrate exponential friction by elapsed time, independent of display refresh rate.
  function glide(speed) {
    if (motion.matches || Math.abs(speed) < .05) return;
    const start = performance.now();
    const distance = Math.max(-360, Math.min(360, speed * 170));
    let moved = 0;
    function step(now) {
      const progress = 1 - Math.exp(-Math.max(0, now - start) / 170);
      const next = distance * progress;
      shift(next - moved);
      moved = next;
      if (Math.abs(distance - moved) > .5) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }

  media.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    stopGlide();
    drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp, speed: 0 };
    media.setPointerCapture(event.pointerId);
  });
  media.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = drag.x - event.clientX;
    const dt = Math.max(1, event.timeStamp - drag.time);
    const weight = 1 - Math.exp(-dt / 36);
    drag.speed += (dx / dt - drag.speed) * weight;
    drag.time = event.timeStamp;
    drag.x = event.clientX;
    shift(dx);
  });
  media.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const speed = drag.speed * Math.exp(-(event.timeStamp - drag.time) / 55);
    drag = null;
    glide(speed);
  });
  media.addEventListener('lostpointercapture', () => { drag = null; });
  media.tabIndex = 0;
  media.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    stopGlide();
    const distance = Math.min(media.clientWidth * .65, 320) * (event.key === 'ArrowLeft' ? -1 : 1);
    if (motion.matches) shift(distance);
    else glide(distance / 170);
  });
})();
