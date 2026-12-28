// Only fetch the animated cursor artwork for devices that can use it.
const cursorMedia = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const cursorStyle = document.createElement('link');
cursorStyle.rel = 'stylesheet';
cursorStyle.href = new URL('../css/cursor.css', document.currentScript.src).href;
cursorStyle.media = cursorMedia.media;
function loadCursor() {
  if (cursorMedia.matches && !cursorStyle.isConnected) document.head.append(cursorStyle);
}
cursorMedia.addEventListener('change', loadCursor);
loadCursor();

// Only the selected project travels between pages. Related studies can link
// to one another, so matching every named image would animate both covers.
function selectSharedCover(transition, activation) {
  if (!transition || !activation?.from?.url || !activation.entry?.url) return;
  const project = entry => new URL(entry.url).pathname.match(/^\/work\/([\w-]+)(?:\.html)?\/?$/)?.[1];
  const from = project(activation.from);
  const to = project(activation.entry);
  if (!from && !to) return;
  const back = activation.entry.index < activation.from.index && activation.navigationType === 'traverse';
  const name = 'cover-' + (back ? from || to : to || from);
  const others = [...document.querySelectorAll('.card-image-wrapper, .cs-cover-image')]
    .filter(el => el.style.viewTransitionName !== name);
  others.forEach(el => el.classList.add('skip-cover-transition'));
  transition.finished.finally(() => others.forEach(el => el.classList.remove('skip-cover-transition')));
}
window.addEventListener('pageswap', event => selectSharedCover(event.viewTransition, event.activation));
window.addEventListener('pagereveal', event => selectSharedCover(event.viewTransition, window.navigation?.activation));

// Install before the puzzle creates its static copies of the header.
const themeButton = document.createElement('button');
themeButton.type = 'button';
themeButton.className = 'theme-button';
themeButton.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"/><g><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g></svg>';
document.querySelector('.nav-actions')?.prepend(themeButton);
const root = document.documentElement;
function labelTheme() {
  themeButton.ariaLabel = root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
}
labelTheme();
function changeTheme() {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  labelTheme();
  try { localStorage.setItem('portfolio-theme', root.dataset.theme); } catch {}
}
themeButton.addEventListener('click', changeTheme);

document.addEventListener('DOMContentLoaded', () => {

  /* -------------------------------------------------------
     1. MOBILE NAV TOGGLE
     ------------------------------------------------------- */
  const toggle = document.querySelector('body > .site-nav .btn-menu');
  const navLinks = document.querySelector('body > .site-nav .nav-links');

  if (toggle && navLinks) {
    const siteNav = document.querySelector('body > .site-nav');
    const desktop = matchMedia('(min-width: 768px)');
    navLinks.id ||= 'primary-links';
    toggle.setAttribute('aria-controls', navLinks.id);
    function setMenu(open) {
      if (open) siteNav.classList.remove('nav-away');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      navLinks.inert = !open && !desktop.matches;
      navLinks.classList.toggle('is-open', open);
      siteNav.classList.toggle('menu-open', open);
    }
    toggle.addEventListener('click', () => setMenu(!navLinks.classList.contains('is-open')));
    navLinks.addEventListener('click', event => {
      if (event.target.closest('a')) setMenu(false);
    });
    siteNav.addEventListener('keydown', event => {
      if (event.key === 'Escape' && navLinks.classList.contains('is-open')) {
        setMenu(false);
        toggle.focus();
      }
    });
    siteNav.addEventListener('focusout', event => {
      if (event.relatedTarget && !siteNav.contains(event.relatedTarget)) setMenu(false);
    });
    document.addEventListener('pointerdown', event => {
      if (navLinks.classList.contains('is-open') && !siteNav.contains(event.target)) setMenu(false);
    });
    desktop.addEventListener('change', () => setMenu(false));
    setMenu(false);
  }

  /* -------------------------------------------------------
     2. ACTIVE NAV LINK
     ------------------------------------------------------- */
  const page = location.pathname.replace(/\.html$/, '').split('/')[1];
  const nav = document.querySelector('body > .site-nav');
  if (nav && navLinks) {
    const home = nav.querySelector('.nav-profile');
    home.ariaLabel = 'Ayodeji Lemo, home, open to work';
    home.title = 'Ayodeji Lemo · Open to work';
    const links = [...navLinks.querySelectorAll('a')];
    const current = links.find(link => link.pathname.replace(/\.html$/, '') === '/' + page) || home;
    current.setAttribute('aria-current', 'page');

    const indicate = link => {
      const rect = link.getBoundingClientRect();
      nav.style.setProperty('--marker', (rect.left + rect.width / 2 - nav.getBoundingClientRect().left) + 'px');
    };
    const restore = () => indicate(nav.querySelector('a:focus-visible') || current);
    nav.querySelectorAll('a').forEach(link => {
      link.addEventListener('pointerenter', () => indicate(link));
      link.addEventListener('focus', () => indicate(link));
    });
    nav.addEventListener('pointerleave', restore);
    nav.addEventListener('focusout', () => requestAnimationFrame(restore));
    new ResizeObserver(restore).observe(nav);
    document.fonts.ready.then(restore);

    // Measure travel from the latest turning point, ignoring overscroll at both edges.
    const footer = document.querySelector('.site-footer');
    let anchor = scrollY;
    let pending = false;
    function updateHeader() {
      pending = false;
      const y = Math.max(0, Math.min(scrollY, root.scrollHeight - innerHeight));
      const overFooter = footer && footer.getBoundingClientRect().top <= 48;
      const hidden = nav.classList.contains('nav-away');
      const pinned = nav.matches('.menu-open, :has(:focus-visible)') ||
        (cursorMedia.matches && nav.matches(':hover'));
      anchor = hidden ? Math.max(anchor, y) : Math.min(anchor, y);
      if (pinned || y <= 100 || (hidden ? anchor - y >= 28 : y - anchor >= 56)) {
        nav.classList.toggle('nav-away', !pinned && y > 100 && !hidden);
        anchor = y;
      }
      nav.classList.toggle('nav--on-dark', Boolean(overFooter));
    }
    function queueHeader() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(updateHeader);
    }
    window.addEventListener('scroll', queueHeader, { passive: true });
    window.addEventListener('resize', queueHeader);
    window.addEventListener('pageshow', queueHeader);
    nav.addEventListener('focusin', queueHeader);
    queueHeader();
  }

  /* -------------------------------------------------------
     3. CONTACT FORM VALIDATION & SUBMISSION
     ------------------------------------------------------- */
  const form = document.getElementById('contact-form');
  const success = document.getElementById('contact-success');

  const clock = document.querySelector('.footer-clock');
  if (clock) {
    const lagos = new Intl.DateTimeFormat('en-GB', {
      timeZone:'Africa/Lagos', hour:'2-digit', minute:'2-digit'
    });
    const updateClock = () => {
      clock.textContent = lagos.format(new Date());
      setTimeout(updateClock, 60000 - Date.now() % 60000);
    };
    updateClock();
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const copyEmail = document.querySelector('.footer-email button');
  if (copyEmail && navigator.clipboard?.writeText) {
    copyEmail.hidden = false;
    let resetLabel;
    copyEmail.addEventListener('click', async () => {
      clearTimeout(resetLabel);
      try {
        await navigator.clipboard.writeText(copyEmail.previousElementSibling.textContent);
        copyEmail.textContent = 'Copied ✓';
      } catch {
        copyEmail.textContent = 'Copy failed';
      }
      if (!reduceMotion.matches) {
        copyEmail.animate([{opacity:.5, translate:'0 3px'}, {opacity:1, translate:'0 0'}],
          {duration:240, easing:'cubic-bezier(.2,.75,.25,1)'});
      }
      resetLabel = setTimeout(() => copyEmail.textContent = 'Copy email', 2200);
    });
  }

  if (form) {
    const topic = form.elements.namedItem('type');
    const message = form.elements.namedItem('message');
    const requested = new URLSearchParams(location.search).get('type');
    const heading = document.querySelector('.contact-title');
    const intro = document.querySelector('.contact-sub');
    const label = form.querySelector('label[for="message"]');
    const defaults = [heading.textContent, intro.textContent, label.textContent, message.placeholder];
    const prompts = new Map([
      ['fulltime', ['Tell me about your team.', 'I’m looking for a senior product design role where I can work closely with engineers and take ideas from research to launch.', 'About the role', 'What would I work on, and who would I work with?']],
      ['freelance', ['What are you building?', 'I help teams test ideas with working prototypes and improve products people already use.', 'Project brief', 'Who is it for, and where would you like my help?']],
      ['collab', ['What could we make together?', 'I enjoy teaming up with designers and developers on experiments, plugins and tools for everyday work.', 'Your idea', 'What do you have in mind, and how could I contribute?']],
      ['other', ['Say hello.', 'Have a question about a case study or something I built? Send me a note.', 'Message', 'What’s on your mind?']]
    ]);
    const errorNote = document.getElementById('contact-error');
    function updatePrompt() {
      [heading.textContent, intro.textContent, label.textContent, message.placeholder] = prompts.get(topic.value) || defaults;
      form.querySelectorAll('[data-topic]').forEach(group => {
        group.hidden = group.dataset.topic !== topic.value;
        group.querySelector('input').disabled = group.hidden;
      });
    }
    if (prompts.has(requested)) topic.value = requested;
    updatePrompt();
    const extra = form.querySelector('.contact-extra');
    let resizeExtra;
    topic.addEventListener('change', () => {
      const from = extra.offsetHeight;
      resizeExtra?.cancel();
      updatePrompt();
      if (!reduceMotion.matches) {
        const next = form.querySelector('[data-topic]:not([hidden])');
        const timing = {duration:300, easing:'cubic-bezier(.22,.8,.2,1)'};
        for (const node of [heading, intro, label, next].filter(Boolean)) {
          node.getAnimations().filter(a => a.id === 'prompt').forEach(a => a.cancel());
          node.animate([{opacity:.25, translate:'0 5px'}, {opacity:1, translate:'0 0'}],
            {...timing, id:'prompt'});
        }
        const to = extra.offsetHeight;
        if (to !== from) {
          resizeExtra = extra.animate([
            {height:from+'px', overflow:'clip'}, {height:to+'px', overflow:'clip'}
          ], timing);
        }
      }
      const url = new URL(location.href);
      url.searchParams.set('type', topic.value);
      history.replaceState(history.state, '', url);
    });
    form.addEventListener('reset', () => queueMicrotask(() => {
      topic.value = new URLSearchParams(location.search).get('type') || '';
      updatePrompt();
    }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      // Native validation
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const formData = new FormData(form);
      formData.append("access_key", "9bf20111-7a7e-475c-b8fa-126dadeb7d3f");

      const submitBtn = form.querySelector('[type="submit"]');
      errorNote.hidden = true;
      form.setAttribute('aria-busy','true');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';
      }

      try {
        const response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          body: formData
        });
        const result = await response.json();

        if (response.ok && result.success) {
          if (success) {
            form.hidden = true;
            success.hidden = false;
            success.focus();
            
            // Hide success message and reset form after 5 seconds
            setTimeout(() => {
              const returnFocus = document.activeElement === success;
              success.hidden = true;
              form.hidden = false;
              form.reset();
              if (returnFocus) form.elements.namedItem('name').focus();
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Send message';
              }
            }, 5000);
          }
        } else throw new Error('Message rejected');
      } catch {
        errorNote.hidden = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send message';
        }
      } finally {
        form.removeAttribute('aria-busy');
      }
    });

    // Handle Back-Forward Cache (bfcache) so the form correctly resets if the user leaves and returns
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) {
        success.hidden = true;
        form.hidden = false;
        form.reset();
        const submitBtn = form.querySelector('[type="submit"]');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send message';
        }
      }
    });
  }

  /* -------------------------------------------------------
     4. LAZY IMAGE LOADING FALLBACK
     ------------------------------------------------------- */
  if (!('loading' in HTMLImageElement.prototype)) {
    const lazyImages = document.querySelectorAll('img[loading="lazy"]');

    if (lazyImages.length && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const img = entry.target;
              if (img.dataset.src) {
                img.src = img.dataset.src;
              }
              obs.unobserve(img);
            }
          });
        },
        { rootMargin: '200px 0px' }
      );

      lazyImages.forEach((img) => observer.observe(img));
    }
  }

  /* -------------------------------------------------------
     5. Decorative footer clips stay static until playback succeeds.
     ------------------------------------------------------- */
  const mobilePreview = matchMedia('(hover: none), (max-width: 767px)');
  document.querySelectorAll('.footer-card video.card-gif').forEach(clip => {
    const card = clip.closest('.footer-card');
    let inView = false;
    clip.muted = true;
    clip.playsInline = true;
    const stop = () => {
      clip.pause();
      card.classList.remove('is-playing');
    };
    function syncClip() {
      if (inView && !reduceMotion.matches && !document.hidden &&
          (mobilePreview.matches || card.matches(':hover'))) {
        clip.play().catch(() => {});
      } else stop();
    }
    new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= .25;
      syncClip();
    }, {threshold: .25}).observe(card);
    clip.addEventListener('playing', () => {
      if (!clip.paused) card.classList.add('is-playing');
    });
    card.addEventListener('mouseenter', syncClip);
    card.addEventListener('mouseleave', syncClip);
    // Retry from a user gesture if the browser blocked muted autoplay.
    card.addEventListener('click', syncClip);
    document.addEventListener('visibilitychange', syncClip);
    mobilePreview.addEventListener('change', syncClip);
    reduceMotion.addEventListener('change', syncClip);
  });


  /* -------------------------------------------------------
     7. Homepage tabs
     ------------------------------------------------------- */
  document.querySelectorAll('.tab-list, .cs-carousel-dots').forEach(list => {
    const tabs = [...list.querySelectorAll('.tab-btn, .cs-dot')];
    function positionMarker(tab, animate) {
      if (!tab || !tab.offsetWidth) return;
      list.classList.toggle('moving', animate && !reduceMotion.matches);
      list.style.setProperty('--tab-left', tab.offsetLeft + 'px');
      list.style.setProperty('--tab-width', tab.offsetWidth + 'px');
      list.classList.add('has-marker');
    }
    if (list.classList.contains('tab-list')) {
      const resize = new ResizeObserver(() => positionMarker(list.querySelector('.active'), false));
      tabs.forEach(tab => resize.observe(tab));
    }
    function selectTab(selected, animate = false) {
      positionMarker(selected, animate);
      tabs.forEach(tab => {
        const active = tab === selected;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute('aria-controls'));
        if (!panel) return;
        if (active && !panel.classList.contains('active')) panel.classList.toggle('tab-enter', animate);
        panel.classList.toggle('active', active);
      });
    }

    tabs.forEach((tab, index) => {
      tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
      tab.addEventListener('keydown', event => {
        const next = {
          ArrowLeft: (index + tabs.length - 1) % tabs.length,
          ArrowRight: (index + 1) % tabs.length,
          Home: 0, End: tabs.length - 1
        }[event.key];
        if (!Number.isInteger(next)) return;
        event.preventDefault();
        tabs[next].focus();
        tabs[next].click();
      });
      tab.addEventListener('click', () => {
        if (list.classList.contains('cs-carousel-dots')) {
          // Each case study controls its own slide track.
          tabs.forEach(dot => dot.tabIndex = dot === tab ? 0 : -1);
          return;
        }
        selectTab(tab, true);
        if (!tab.dataset.builds) return;

        // Keep the viewport steady when switching, but anchor shared links to the heading.
        const url = new URL(location.href);
        url.searchParams.set('builds', tab.dataset.builds);
        url.hash = 'builds-title';
        if (url.href !== location.href) history.pushState(history.state, '', url);
      });
    });

    if (tabs[0]?.dataset.builds) {
      function restoreTab() {
        const key = new URLSearchParams(location.search).get('builds');
        selectTab(tabs.find(tab => tab.dataset.builds === key) || tabs[0]);
      }
      restoreTab();
      window.addEventListener('popstate', restoreTab);
    }
  });
});
