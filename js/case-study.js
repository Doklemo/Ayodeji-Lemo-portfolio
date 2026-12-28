const caseMotion = matchMedia('(prefers-reduced-motion: reduce)');
const softEase = getComputedStyle(document.documentElement).getPropertyValue('--ease-soft').trim();

// Use the original Work history entry when available so the exact scroll position survives.
document.querySelectorAll('.cs-back-link, .cs-next-btn').forEach(link => {
  link.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const nav = window.navigation;
    const last = nav?.entries()[nav.currentEntry.index - 1];
    if (!last?.url || !/^\/work(?:\.html)?\/?$/.test(new URL(last.url).pathname)) return;
    event.preventDefault();
    history.back();
  });
});

// Keep each project screen visible until the reader chooses another one.
document.querySelectorAll('.cs-carousel').forEach(gallery => {
  const track = gallery.querySelector('.cs-carousel-track');
  const viewport = gallery.querySelector('.cs-carousel-viewport');
  const tabs = [...gallery.querySelectorAll('.cs-dot')];
  const slides = [...track.children];
  const copy = document.getElementById(gallery.id + '-copy');
  const captions = copy && JSON.parse(copy.textContent);
  const description = document.getElementById(gallery.id.replace('-carousel', '-caption'));
  let index = 0;

  function show(next, updateLink = true) {
    const previous = index;
    index = Math.max(0, Math.min(next, slides.length - 1));
    track.style.transform = 'translateX(-' + index * 100 + '%)';
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.classList.toggle('cs-dot--active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      slides[i].inert = !active;
    });
    if (description && captions) description.textContent = captions[index];
    if (updateLink && previous !== index) {
      if (description && !caseMotion.matches) {
        description.getAnimations().forEach(animation => animation.cancel());
        description.animate([{opacity:.25, translate:'0 4px'}, {opacity:1, translate:'0 0'}],
          {duration:320, easing:softEase});
      }
      const url = new URL(location.href);
      url.searchParams.set(gallery.id, String(index + 1));
      url.hash = gallery.id;
      history.replaceState(history.state, '', url);
    }
  }

  tabs.forEach((tab, i) => {
    const slide = slides[i];
    tab.id = gallery.id + '-tab-' + i;
    slide.id = gallery.id + '-slide-' + i;
    tab.setAttribute('aria-controls', slide.id);
    slide.setAttribute('role', 'tabpanel');
    slide.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => show(i));
  });
  const initial = Number(new URLSearchParams(location.search).get(gallery.id));
  show(Number.isInteger(initial) && initial > 0 && initial <= slides.length ? initial - 1 : 0, false);

  // Keep vertical scrolling native. Only capture a deliberate horizontal drag.
  let start;
  let suppressClick = false;
  let tapFallback;
  viewport.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    clearTimeout(tapFallback);
    suppressClick = false;
    start = { id:event.pointerId, x:event.clientX, y:event.clientY,
      time:event.timeStamp, width:viewport.clientWidth, dragging:false };
  });
  viewport.addEventListener('pointermove', event => {
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!start.dragging) {
      if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(event.clientY - start.y)) return;
      start.dragging = true;
      viewport.setPointerCapture(event.pointerId);
      track.classList.add('dragging');
    }
    if (caseMotion.matches) return;
    const edge = (index === 0 && dx > 0) || (index === slides.length - 1 && dx < 0);
    const delta = Math.max(-start.width, Math.min(start.width, dx)) * (edge ? .16 : 1);
    track.style.transform = 'translateX(calc(' + (-index * 100) + '% + ' + delta + 'px))';
  });
  function release(event) {
    if (start?.id !== event.pointerId) return;
    // Touch starts with implicit capture on the image. Its lost-capture event
    // bubbles when the viewport takes over; the gesture is still in progress.
    if (event.type === 'lostpointercapture' && event.target !== viewport) return;
    const gesture = start;
    start = null;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    const canceled = event.type !== 'pointerup';
    track.classList.remove('dragging');
    if (gesture.dragging || (!canceled && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy))) {
      suppressClick = true;
      const velocity = Math.abs(dx) / Math.max(1, event.timeStamp - gesture.time);
      const commit = !canceled && (Math.abs(dx) > Math.min(90, gesture.width * .2) ||
        (Math.abs(dx) > 22 && velocity > .45));
      show(commit ? index - Math.sign(dx) : index);
    } else if (!canceled && event.pointerType !== 'mouse' && Math.hypot(dx,dy) < 10) {
      // Let the native click run first. Some touch browsers omit it after a swipe.
      const button = event.target.closest('.cs-expand');
      tapFallback = setTimeout(() => {
        if (button && !viewer.open && !button.closest('[inert]')) button.click();
      }, 90);
    }
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(type,release);
  viewport.addEventListener('click', event => {
    clearTimeout(tapFallback);
    if (suppressClick && event.detail) event.stopPropagation();
  }, true);
});

// A single native dialog handles focus restoration and Escape for every screen.
const viewer = document.createElement('dialog');
viewer.className = 'cs-viewer';
viewer.setAttribute('aria-label', 'Project screenshot');
viewer.innerHTML = '<div class="cs-tools"><button type="button" aria-pressed="false">Zoom in</button><button type="button" autofocus>Close</button></div><div class="cs-pan" tabindex="0" role="region" aria-label="Screenshot"><img alt=""></div>';
document.body.append(viewer);
const [zoom, closeViewer] = viewer.querySelectorAll('button');
const pan = viewer.querySelector('.cs-pan');
const preview = pan.querySelector('img');
const toolsBar = viewer.querySelector('.cs-tools');
let source;
let closing = false;

// Map the fitted preview back to its exact location in the article.
function movePreview(from, to, duration) {
  if (caseMotion.matches || !from.width || !to.width) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  const mapping = 'translate(' + x + 'px,' + y + 'px) scale(' + from.width / to.width + ')';
  return preview.animate([{transform:mapping}, {transform:'none'}], {duration,easing:softEase});
}

function dismissViewer() {
  if (!viewer.open || closing) return;
  if (caseMotion.matches) return viewer.close();
  closing = true;
  const initialTransform = getComputedStyle(preview).transform;
  const shade = getComputedStyle(viewer).backgroundColor;
  const toolsOpacity = getComputedStyle(toolsBar).opacity;
  const target = source.getBoundingClientRect();
  viewer.getAnimations({subtree:true}).forEach(a => a.cancel());
  const from = preview.getBoundingClientRect();
  const options = {duration:240, easing:'cubic-bezier(.35,0,.25,1)', fill:'forwards'};
  if (pan.classList.contains('is-zoomed') || !from.width || target.bottom < 0 || target.top > innerHeight) {
    viewer.animate([{opacity:1},{opacity:0}],options).onfinish = () => viewer.close();
    return;
  }
  viewer.classList.add('is-moving');
  viewer.animate([{backgroundColor:shade},{backgroundColor:'transparent'}], options);
  toolsBar.animate([{opacity:toolsOpacity},{opacity:0}], options);
  const x = target.left + target.width / 2 - from.left - from.width / 2;
  const y = target.top + target.height / 2 - from.top - from.height / 2;
  preview.animate([{transform:initialTransform}, {
    transform:'translate(' + x + 'px,' + y + 'px) scale(' + target.width/from.width + ')'
  }],options).onfinish = () => viewer.close();
}

function setZoom(on, animate = true) {
  if (closing) return;
  const from = preview.getBoundingClientRect();
  preview.getAnimations().forEach(a => a.cancel());
  viewer.classList.remove('is-moving');
  pan.classList.toggle('is-zoomed', on);
  zoom.textContent = on ? 'Fit screen' : 'Zoom in';
  zoom.setAttribute('aria-pressed', String(on));
  pan.scrollTo(0, 0);
  if (animate) movePreview(from, preview.getBoundingClientRect(), 340);
}
zoom.addEventListener('click', () => setZoom(!pan.classList.contains('is-zoomed')));
preview.addEventListener('click', () => zoom.click());
closeViewer.addEventListener('click', dismissViewer);
viewer.addEventListener('cancel', event => {
  event.preventDefault();
  dismissViewer();
});
pan.addEventListener('click', event => {
  if (event.target === pan) dismissViewer();
});
viewer.addEventListener('close', () => {
  viewer.getAnimations({subtree:true}).forEach(a => a.cancel());
  viewer.classList.remove('is-moving');
  preview.removeAttribute('src');
  closing = false;
});

document.querySelectorAll('.cs-cover-image > img, .cs-full-image > img, .cs-carousel-slide > img').forEach(image => {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-expand';
  trigger.setAttribute('aria-label', 'Enlarge ' + (image.alt || 'project screenshot'));
  trigger.setAttribute('aria-haspopup', 'dialog');
  image.draggable = false;
  image.replaceWith(trigger);
  trigger.append(image);
  trigger.addEventListener('click', () => {
    if (viewer.open) return;
    trigger.focus({ preventScroll: true });
    source = image;
    preview.alt = image.alt;
    preview.src = image.currentSrc || image.src;
    viewer.showModal();
    setZoom(false, false);
    if (caseMotion.matches) return;
    viewer.classList.add('is-moving');
    viewer.animate([{backgroundColor:'transparent'},{backgroundColor:'#151516'}], {duration:300});
    toolsBar.animate([{opacity:0},{opacity:1}], {duration:220, delay:90, fill:'backwards'});
    const enter = movePreview(image.getBoundingClientRect(), preview.getBoundingClientRect(), 420);
    if (enter) enter.onfinish = () => viewer.classList.remove('is-moving');
    else viewer.classList.remove('is-moving');
  });
});
