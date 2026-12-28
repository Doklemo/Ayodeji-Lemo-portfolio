(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const soft = getComputedStyle(document.documentElement).getPropertyValue('--ease-soft').trim() || 'ease-out';
  const one = (root, selector) => root.querySelector(selector);
  function choose(group, index) {
    group.querySelectorAll('button').forEach((button,i) => button.setAttribute('aria-pressed', String(index === i)));
  }
  function switches(group, action) {
    group.querySelectorAll('button').forEach((button,i) => button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      choose(group,i);
      action(i);
    }));
  }
  function settle(node, delay = 0) {
    if (reduced.matches) return;
    node.getAnimations().find(a => a.id === 'settle')?.cancel();
    node.animate([{opacity:.25,translate:'0 7px'}, {opacity:1,translate:'0 0'}],
      {id:'settle',duration:340,delay,easing:soft,fill:'backwards'});
  }

  function autoAdvance(scene,copy,advance) {
    const stopped = new Set(['outside']);
    let timer;
    function playback() {
      const running = !reduced.matches && !document.hidden && !stopped.size;
      if (running) timer.play();
      else timer.pause();
      copy.setAttribute('aria-live',running ? 'off' : 'polite');
    }
    function holdStage(reason,hold) {
      if (hold) stopped.add(reason);
      else stopped.delete(reason);
      playback();
    }
    new IntersectionObserver(([entry])=>holdStage('outside',entry.intersectionRatio<.35),
      {threshold:[0,.35]}).observe(scene);
    document.addEventListener('visibilitychange',playback);
    reduced.addEventListener('change',playback);
    scene.addEventListener('pointerenter',e=>{
      if (e.pointerType==='mouse') holdStage('hover',true);
    });
    scene.addEventListener('pointerleave',e=>{
      if (e.pointerType==='mouse') holdStage('hover',false);
    });
    scene.addEventListener('pointerdown',e=>{
      if (!e.isPrimary) return;
      stopped.delete('keyboard');
      holdStage('interaction',true);
      const release = event => {
        if (event.pointerId !== e.pointerId) return;
        window.removeEventListener('pointerup',release);
        window.removeEventListener('pointercancel',release);
        holdStage('interaction',false);
      };
      window.addEventListener('pointerup',release);
      window.addEventListener('pointercancel',release);
    });
    scene.addEventListener('focusin',e=>{
      holdStage('keyboard',!stopped.has('interaction') && e.target.matches(':focus-visible'));
    });
    scene.addEventListener('keydown',()=>holdStage('keyboard',true));
    scene.addEventListener('focusout',e=>{
      if (!scene.contains(e.relatedTarget)) holdStage('keyboard',false);
    });
    return (progress,duration=8500)=>{
      if (timer) { timer.onfinish=null; timer.cancel(); }
      timer = progress.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
        {duration,fill:'both'});
      timer.onfinish = ()=>{
        if (!reduced.matches && !stopped.size && !document.hidden) advance();
      };
      playback();
    };
  }

  // On phones the intro and the first gallery take priority. Initialise distant
  // widgets well before they enter view, or immediately for a direct section link.
  const mobileIntro = document.documentElement.dataset.entrance && matchMedia('(max-width:767px)').matches;
  function whenApproaching(section, init) {
    if (!section) return;
    if (!mobileIntro || location.hash || !('IntersectionObserver' in window)) {
      init(section);
      return;
    }
    let ready = false;
    function start() {
      if (ready) return;
      ready = true;
      document.removeEventListener('introend', schedule);
      observer.disconnect();
      init(section);
    }
    function schedule() {
      if (window.requestIdleCallback) requestIdleCallback(start, {timeout:1000});
      else setTimeout(start, 50);
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) start();
    }, {rootMargin:'1600px 0px'});
    document.addEventListener('introend', schedule, {once:true});
    observer.observe(section);
  }

  whenApproaching(document.querySelector('.feedback-board'), board => {
    const messages = [...board.querySelectorAll('figure')];
    const inbox = document.createElement('div');
    inbox.className = 'feedback-list';
    inbox.setAttribute('role','group');
    inbox.setAttribute('aria-label','Recommendations');
    inbox.innerHTML = '<strong>Recommendations</strong>';

    messages.forEach((message,i)=>{
      const name = one(message,'strong').textContent;
      const button = document.createElement('button');
      button.type = 'button';
      const initials = one(message,'span').cloneNode(true);
      button.append(initials,one(message,'strong').cloneNode(true));
      const preview = document.createElement('small');
      preview.textContent = one(message,'figcaption').lastChild.textContent.trim();
      button.setAttribute('aria-label', initials.textContent + ' ' + name + ' ' + preview.textContent);
      button.append(preview);
      inbox.append(button);

      const reply = document.createElement('p');
      reply.textContent = message.dataset.note;
      const receipt = document.createElement('div');
      receipt.className = 'feedback-receipt';
      receipt.innerHTML = 'Read <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m1 6 4 4 7-8M7 7l3 3 7-8"/></svg>';
      const typing = document.createElement('div');
      typing.className = 'feedback-typing';
      typing.setAttribute('aria-hidden','true');
      typing.innerHTML = '<i></i><i></i><i></i>';
      message.append(typing,reply,receipt);
    });
    board.before(inbox);
    const shell = document.createElement('div');
    shell.className = 'feedback-inbox';
    inbox.before(shell);
    shell.append(inbox,board);
    new IntersectionObserver(([entry],observer)=>{
      if (entry.intersectionRatio < .35) return;
      board.classList.add('chat-ready');
      observer.disconnect();
    },{threshold:.35}).observe(shell);
    const senders = [...inbox.querySelectorAll('button')];
    const progress = document.createElement('i');
    progress.setAttribute('aria-hidden','true');
    let current = 0;
    const restart = autoAdvance(shell,board,()=>{
      const next = (current+1)%messages.length;
      choose(inbox,next);
      openMessage(next);
    });
    const mobileChat = matchMedia('(max-width:850px)');
    let resizeChat;
    const cancelResize = () => resizeChat?.cancel();
    mobileChat.addEventListener('change',cancelResize);
    reduced.addEventListener('change',cancelResize);
    function openMessage(i) {
      // Start from the displayed height, even mid-transition.
      const from = mobileChat.matches && !reduced.matches && current !== i
        ? board.getBoundingClientRect().height : 0;
      cancelResize();
      current = i;
      const sender = senders[i];
      sender.append(progress);
      const words = one(messages[i],'blockquote').textContent.trim().split(/\s+/).length;
      restart(progress, Math.max(8500, words * 260 + 2500));
      if (inbox.scrollWidth > inbox.clientWidth) {
        inbox.scrollTo({left:sender.offsetLeft-(inbox.clientWidth-sender.offsetWidth)/2,
          behavior:reduced.matches?'instant':'smooth'});
      }
      messages.forEach((message,j)=>message.hidden = j!==i);
      if (from) {
        const to = board.getBoundingClientRect().height;
        if (Math.abs(to-from)>1) {
          resizeChat = board.animate([{height:from+'px'},{height:to+'px'}],
            {duration:460,easing:'cubic-bezier(.4,0,.18,1)'});
        }
      }
    }
    choose(inbox,0);
    openMessage(0);
    switches(inbox,openMessage);
    inbox.addEventListener('keydown',event=>{
      const direction = {ArrowDown:1,ArrowRight:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
      if (!direction) return;
      event.preventDefault();
      const buttons = [...inbox.querySelectorAll('button')];
      const next = buttons[(buttons.indexOf(event.target)+direction+buttons.length)%buttons.length];
      next.focus();
      next.click();
    });
  });

  whenApproaching(document.querySelector('.market-scene'), scene => {
    const copy = document.getElementById('stage-copy');
    const talent = ['Workskuad Talent','workskuad-talent'];
    const payroll = ['Workskuad Payroll','workskuad-payroll'];
    const stages = [
      [talent,'Research questions',copy.textContent],
      [talent,'Release scope','I work with product and engineering to decide what has to ship first. On Talent, I pushed to defer scheduling and reference checks so we could test the core hiring flow. We launched six weeks earlier.'],
      [['Reliance Health','reliance'],'Before and after','I sketch the structure first, then refine the hierarchy and reusable components in Figma. For Reliance Health, I brought the benefit to employers into the headline and gave visitors one clear next step.'],
      [payroll,'Interactive example','I prototype the riskiest interaction first. When a design depends on live data or calculations, I build a small version in code. Try adjusting the bonus to see how a payroll admin can check the total before paying.'],
      [talent,'Candidate portal','I watch people try the work without coaching them. Three job seekers testing Talent struggled with labels that made sense to recruiters. I rewrote the statuses in plain language and added email updates.'],
      [payroll,'Simplified setup','I bring early designs to product and engineering reviews. When our PM pointed out that most employers used the defaults, I halved the payroll setup steps and kept the extra controls under Advanced settings.'],
      [['KeraShopper','kerashopper'],'Interactive example','I build working interfaces and check how they behave when conditions change. KeraShopper had to work in busy markets with unreliable reception, so I built it to work offline. Try checking items off the sample list.'],
      [payroll,'Savings calculator','I compare the same task before and after a redesign. For payroll teams, a small change can add up over repeated runs. Adjust the slider to see how much time a team saves.']
    ];
    const panels = [...scene.querySelectorAll('.process-panel')];
    // Measure all descriptions together only when wrapping can change. This keeps
    // the interactive preview still during autoplay, even at larger text sizes.
    let measuredWidth;
    function sizeStageCopy() {
      const width = copy.clientWidth;
      if (!width) return;
      measuredWidth = width;
      const probe = copy.cloneNode(false);
      probe.removeAttribute('id');
      probe.removeAttribute('aria-live');
      probe.setAttribute('aria-hidden', 'true');
      Object.assign(probe.style, {
        position:'absolute', visibility:'hidden', pointerEvents:'none',
        width:width+'px', minHeight:'0', display:'grid'
      });
      for (const [, , description] of stages) {
        const line = document.createElement('span');
        line.textContent = description;
        line.style.gridArea = '1 / 1';
        probe.append(line);
      }
      copy.after(probe);
      copy.style.minHeight = Math.ceil(probe.getBoundingClientRect().height)+'px';
      probe.remove();
    }
    new ResizeObserver(() => {
      if (copy.clientWidth !== measuredWidth) sizeStageCopy();
    }).observe(copy);
    document.fonts.ready.then(sizeStageCopy);
    const link = one(scene.parentElement,'.studio-link');
    const bonus = one(panels[3],'input');
    // Sample a damped spring from rest for the smaller, tactile responses.
    function respond(node) {
      if (reduced.matches) return;
      node.getAnimations().filter(a=>a.id==='response').forEach(a=>a.cancel());
      const frames = Array.from({length:31},(_,n)=>{
        const t=n/60, w=Math.sqrt(280-11*11);
        const offset=Math.exp(-11*t)*(Math.cos(w*t)+11/w*Math.sin(w*t));
        return {scale:String(1-.045*offset)};
      });
      node.animate(frames,{duration:500,id:'response'});
    }
    const findings = [
      'Some office managers spent just 20% of their time recruiting. They needed a short path to a shortlist.',
      'Recruiter terminology left applicants unsure of their next step. Plain language made progress clearer.'
    ];
    panels[0].querySelectorAll('button').forEach((button,i)=>{
      const text = one(button,'span'), question = text.textContent;
      button.onclick = () => {
        const reveal = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed',String(reveal));
        text.textContent = reveal ? findings[i] : question;
        one(button,'small').textContent = reveal ? 'Back to question' : 'Reveal finding';
        respond(button);
      };
    });
    const scope = one(scene,'.scope-list');
    const releases = [[...scope.children].map(li=>li.textContent),['Interview scheduling','Reference checks','Salary negotiation']];
    switches(one(panels[1],'.phase-choice'),i=>{
      [...scope.children].forEach((li,j)=>{
        li.textContent = releases[i][j];
        settle(li,j*35);
      });
    });
    const compare = one(scene,'.compare-view');
    const split = one(compare,'input');
    split.oninput = () => compare.style.setProperty('--split',split.value+'%');
    const wording = one(scene,'.wording');
    const original = wording.innerHTML;
    switches(one(panels[4],'.phase-choice'),i=>{
      wording.innerHTML = i ? '<strong>Under review</strong><p>The hiring team is reviewing your application.</p>' : original;
      respond(wording);
    });
    const steps = one(scene,'.setup-steps');
    for (let j=0;j<8;j++) steps.append(document.createElement('i'));
    switches(one(panels[5],'.phase-choice'),i=>{
      steps.classList.toggle('full',!i);
      one(panels[5],'output').value = i ? '4 steps' : '8 steps';
      one(panels[5],'p').textContent = i ? 'Keep the defaults for a quick setup.' : 'Every employer had to configure deductions and bonuses upfront.';
      one(panels[5],'details').hidden = !i;
      respond(steps);
    });
    const runs = one(panels[7],'input');
    runs.oninput = () => {
      const n = runs.valueAsNumber;
      one(panels[7],'.batch-count span').textContent = n;
      const labels = panels[7].querySelectorAll('p');
      labels[0].querySelector('b').textContent = 45*n+' min';
      labels[1].querySelector('b').textContent = 5*n+' min';
      one(panels[7],'output').value = 40*n+' min';
      runs.style.setProperty('--fill',(n-1)/11*100+'%');
    };
    bonus.addEventListener('input', () => {
      const amount = bonus.valueAsNumber;
      bonus.style.setProperty('--fill',amount/1000+'%');
      panels[3].style.setProperty('--base',250000/(250000+amount)*100+'%');
      one(scene,'.bonus-value').textContent = '₦'+amount.toLocaleString('en-US');
      one(bonus.closest('.process-panel'),'output').value = '₦'+(250000+amount).toLocaleString('en-US');
    });
    const rows = [...scene.querySelectorAll('.order-items button')];
    const count = one(scene,'.order-head span');
    const clearList = one(scene,'.clear-list');
    function progress() {
      const done = rows.filter(button => button.getAttribute('aria-pressed') === 'true').length;
      clearList.disabled = !done;
      count.textContent = done === rows.length ? 'All packed' : done + ' of ' + rows.length;
      scene.style.setProperty('--done', done / rows.length);
    }
    rows.forEach(button => button.addEventListener('click', () => {
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
      respond(button);
      progress();
    }));
    rows.forEach(button => { button.disabled = false; button.setAttribute('aria-pressed','false'); });
    clearList.onclick = () => {
      rows.forEach(button=>button.setAttribute('aria-pressed','false'));
      progress();
      rows[0].focus({preventScroll:true});
    };
    progress();
    const nav = one(scene.parentElement,'.studio-switch');
    panels.forEach((panel,i)=>{
      panel.inert = i!==0;
      panel.hidden = false;
    });
    nav.addEventListener('keydown',event=>{
      const columns = getComputedStyle(nav).gridTemplateColumns.split(' ').length;
      const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[event.key];
      if (!delta) return;
      event.preventDefault();
      const buttons = [...nav.children];
      const next = buttons[(buttons.indexOf(event.target)+delta+buttons.length)%buttons.length];
      next.focus();
      next.click();
    });
    const timeline = one(scene,'.scene-timeline');
    const segments = stages.map(()=>timeline.appendChild(document.createElement('span')));
    let active = 0;
    const startProgress = autoAdvance(scene,copy,()=>{
      const next = (active+1)%stages.length;
      choose(nav,next);
      showStage(next);
    });
    function startStage() {
      segments.forEach((segment,j)=>segment.classList.toggle('complete',j<active));
      startProgress(segments[active]);
    }
    function showStage(i) {
      active = i;
      const [[project,slug],label,description] = stages[i];
      panels.forEach((panel,index) => panel.inert = index !== i);
      const caption = one(scene,'.scene-label');
      if (!reduced.matches) {
        for (const node of [copy,caption,link]) {
          const old = node.cloneNode(true);
          old.removeAttribute('id');
          old.removeAttribute('aria-live');
          old.inert = true;
          old.style.cssText = 'position:absolute;margin:0;left:'+node.offsetLeft+'px;top:'+node.offsetTop+'px;width:'+node.offsetWidth+'px;bottom:auto';
          const opacity = getComputedStyle(node).opacity;
          node.after(old);
          old.animate([{opacity},{opacity:0}],{duration:150,fill:'forwards'}).onfinish=()=>old.remove();
          node.getAnimations().forEach(a=>a.cancel());
          node.animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],{delay:70,duration:320,fill:'backwards',easing:soft});
        }
      }
      copy.textContent = description;
      link.href = 'work/'+slug;
      link.textContent = 'Explore '+project+' ↗';
      caption.textContent = label;
      scene.dataset.stage = nav.children[i].textContent.toLowerCase();
      one(scene,'.scene-index').textContent = String(i+1).padStart(2,'0')+' / 08';
      one(scene,'.scene-header strong').textContent = project;
      startStage();
    }
    switches(nav,showStage);
    startStage();
    const tools = [
      ['Figma','I map flows, prototype interactions and build design systems in Figma. I also built PatternForge, Chromaflow and Button Styler to speed up my workflow.'],
      ['Codex','I used Codex to build YourTour and refine the interactions on this site.'],
      ['Claude','I worked with Claude on KeraShopper and PatternForge.'],
      ['Antigravity','I used Antigravity to build apps like Dividing and plugins like Chromaflow.'],
      ['Cursor','I used Cursor to develop Button Styler for Figma.'],
      ['Gemini','I used Gemini alongside Cursor to build Button Styler.'],
      ['Framer','I use Framer to explore how a landing page feels in motion, from the first scroll to the smallest hover interaction.'],
      ['Webflow','I use Webflow to build responsive websites and fine-tune how layouts adapt across screen sizes.'],
      ['Elementor','I use Elementor to build WordPress pages with reusable sections that are easy to update.'],
      ['Pinterest','I use Pinterest to collect references for typography, colour and composition before exploring a visual direction.'],
      ['GitHub','I use GitHub to track changes to my projects, including this portfolio, as I test and refine them.'],
      ['Vercel','I deploy my apps on Vercel so I can test changes on different devices and share working previews.']
    ];
    const list = document.querySelector('.tool-list');
    const note = document.querySelector('.tool-note');
    let audible = true;
    try { audible = localStorage.getItem('toolkit-sound') !== 'off'; } catch {}
    let audio, clickBuffer;
    function playKey() {
      if (!audible || !window.AudioContext) return;
      try {
        audio ??= new AudioContext({latencyHint:'interactive'});
        if (audio.state === 'suspended') audio.resume().catch(() => {});
        if (!clickBuffer) {
          // A short plastic impact followed by the lighter spring return.
          const rate = audio.sampleRate;
          clickBuffer = audio.createBuffer(1, Math.ceil(rate * .105), rate);
          const samples = clickBuffer.getChannelData(0);
          for (const [delay, pitch, level] of [[0, 690, .065], [.049, 1090, .032]]) {
            for (let j = 0; j < rate * .05; j++) {
              const t = j / rate;
              const phase = 2 * Math.PI * pitch * t;
              const impact = (Math.random() * 2 - 1) * Math.exp(-t * 650);
              const shell = (.72 * Math.sin(phase) + .38 * Math.sin(phase * 2.47) + .3 * Math.sin(phase * .51)) * Math.exp(-t * 155);
              samples[Math.floor(delay * rate) + j] += level * (impact + shell);
            }
          }
        }
        const hit = audio.createBufferSource();
        hit.buffer = clickBuffer;
        hit.playbackRate.value = .97 + Math.random() * .06;
        hit.connect(audio.destination);
        hit.start();
      } catch { /* Selection also works when audio is unavailable. */ }
    }
    const orbit = list.closest('.toolkit');
    const compact = matchMedia('(max-width:760px)');
    const mobileTools = document.createElement('div');
    mobileTools.className = 'mobile-tools';
    orbit.append(mobileTools);
    const previewCount = 6;
    const moreTools = document.createElement('div');
    moreTools.id = 'additional-tools';
    moreTools.hidden = true;
    const toggleTools = document.createElement('button');
    toggleTools.type = 'button';
    toggleTools.className = 'tool-toggle';
    toggleTools.setAttribute('aria-controls', moreTools.id);
    toggleTools.setAttribute('aria-expanded', 'false');
    const showAll = 'Show all ' + tools.length + ' tools';
    toggleTools.textContent = showAll;
    toggleTools.addEventListener('click', () => {
      moreTools.hidden = !moreTools.hidden;
      toggleTools.setAttribute('aria-expanded', String(!moreTools.hidden));
      toggleTools.textContent = moreTools.hidden ? showAll : 'Show fewer tools';
    });
    const summaries = [
      'Prototypes and design systems','Building apps and interactions','Shopping tools and plugins',
      'App and plugin development','Figma plugin development','Button styling tools',
      'Motion and landing pages','Responsive websites','Reusable WordPress layouts',
      'Visual research and references','Version control','Deployments and previews'
    ];
    const track = one(orbit,'.tool-track');
    const wire = one(orbit,'.tool-wire');
    const center = one(orbit,'.tool-center');
    const context = one(center,'.tool-context');
    // Keep the heading in place as descriptions of different lengths fade in.
    const spacer = context.cloneNode(true);
    spacer.classList.add('tool-measure');
    spacer.setAttribute('aria-hidden','true');
    one(spacer,'strong').textContent = tools[0][0];
    one(spacer,'p').textContent = tools[0][1];
    center.append(spacer);
    const keys = [];
    const step = 2 * Math.PI / tools.length;
    let current = -1, position = 0, drift = 0;
    let previewTimer, hovered = false, visible = false;
    const heading = one(center,'h3');
    const dots = one(wire,'path'), marker = one(wire,'circle'), ink = one(wire,'linearGradient');
    let frame, previous, rx, ry, cx, cy, titleY, titleEdge, titleTop, gutter, bottom;
    const millisecondsPerTool = 5200;
    let speed = 1;
    const nearestTool = () => Math.round(position) % keys.length;
    const previewing = () => hovered || previewTimer !== undefined;

    function measure() {
      rx = track.offsetWidth / 2;
      ry = track.offsetHeight / 2;
      cx = orbit.clientWidth/2;
      cy = orbit.clientHeight/2;
      wire.setAttribute('viewBox',[-cx,-cy,2*cx,2*cy].join(' '));
      titleTop = -center.offsetHeight/2 - 9;
      titleY = titleTop + 9 + heading.offsetHeight/2;
      titleEdge = heading.offsetWidth/2 + 10;
      gutter = Math.max(titleEdge, center.offsetWidth/2 + 12);
      bottom = center.offsetHeight/2 + 14;
    }
    // Route lower connections around the copy, ending beside the heading.
    function connect(x,y) {
      const side = x < 0 ? -1 : 1;
      const above = y < titleTop;
      const sx = above ? Math.max(-titleEdge*.8,Math.min(titleEdge*.8,x*.32)) : side*titleEdge;
      const sy = above ? titleTop : titleY;
      const lane = side*gutter;
      let route = 'M '+sx+' '+sy;
      if (!above && y > titleY) {
        if (y > bottom && Math.abs(x) < gutter) {
          route += ' Q '+lane+' '+sy+' '+lane+' '+(sy+20)+
            ' L '+lane+' '+(bottom-16)+' Q '+lane+' '+bottom+' '+(lane-side*16)+' '+bottom;
        } else {
          route += ' Q '+lane+' '+sy+' '+lane+' '+Math.min(y,sy+24);
        }
      }
      dots.setAttribute('d',route+' L '+x+' '+y);
      marker.setAttribute('cx',sx);
      marker.setAttribute('cy',sy);
      ink.setAttribute('x1',sx);
      ink.setAttribute('y1',sy);
      ink.setAttribute('x2',x);
      ink.setAttribute('y2',y);
    }
    function select(i) {
      if (i === current) return;
      // Crossfade from the visible state, including interrupted transitions.
      if (current >= 0 && !reduced.matches) {
        for (const layer of [context,wire]) {
          const old = layer.cloneNode(true);
          old.setAttribute('aria-hidden','true');
          old.removeAttribute('aria-live');
          old.inert = true;
          old.classList.add('tool-outgoing');
          if (layer === wire) {
            one(old,'defs').remove();
            one(old,'path').setAttribute('stroke',orbit.style.getPropertyValue('--glow'));
          }
          old.style.setProperty('--glow',orbit.style.getPropertyValue('--glow'));
          const style = getComputedStyle(layer);
          const from = {opacity:style.opacity,transform:style.transform,clipPath:style.clipPath};
          layer.before(old);
          const fade = old.animate([from,{...from,opacity:0}], {
            duration:150, easing:'cubic-bezier(.4,0,.2,1)', fill:'forwards'
          });
          fade.onfinish = () => old.remove();
        }
      }
      if (current >= 0) keys[current].setAttribute('aria-pressed','false');
      current = i;
      keys[i].setAttribute('aria-pressed','true');
      one(context,'strong').textContent = tools[i][0];
      note.textContent = tools[i][1];
      orbit.style.setProperty('--glow',getComputedStyle(keys[i]).getPropertyValue('--accent'));
      if (!reduced.matches) {
        context.getAnimations().forEach(a => a.cancel());
        context.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
          {duration:260,easing:'cubic-bezier(.4,0,.2,1)'});
        wire.getAnimations().forEach(a => a.cancel());
        wire.animate([{opacity:0},{opacity:1}],{duration:240,easing:'cubic-bezier(.22,.8,.2,1)'});
      }
    }
    function draw() {
      keys.forEach((key,i) => {
        const angle = (i-position)*step;
        const bob = reduced.matches ? 0 : Math.sin(drift/980+i*1.7)*2*(1-Math.cos(angle));
        const x = rx*Math.sin(angle), y = -ry*Math.cos(angle)+bob;
        key.style.translate = x+'px '+y+'px';
        if (i !== current) return;
        connect(x,y);
      });
    }
    function tick(now) {
      const delta = previous ? Math.min(now-previous,64) : 0;
      previous = now;
      // Integrate the velocity envelope so the orbit travels the same distance at any refresh rate.
      const tau = hovered ? 38 : 115;
      const target = hovered ? 0 : 1;
      const change = (target - speed) * (1 - Math.exp(-delta / tau));
      const advance = target * delta - change * tau;
      speed += change;
      drift += advance;
      position = (position + advance / millisecondsPerTool) % keys.length;
      if (!previewing()) select(nearestTool());
      draw();
      if (hovered && speed < .01) speed = 0;
      else frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      previous = 0;
      context.setAttribute('aria-live',previewing() || reduced.matches ? 'polite' : 'off');
      if (!compact.matches && visible && (!hovered || speed > 0) && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function endPreview() {
      previewTimer = undefined;
      if (!hovered && !reduced.matches) select(nearestTool());
      draw();
      sync();
    }
    function inspect(i) {
      clearTimeout(previewTimer);
      previewTimer = hovered ? undefined : setTimeout(endPreview, millisecondsPerTool);
      context.setAttribute('aria-live','polite');
      select(i);
      draw();
    }
    tools.forEach(([name],i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label',name);
      button.setAttribute('aria-pressed','false');
      const logo = document.createElement('img');
      button.dataset.tool = name.toLowerCase();
      logo.src = 'img/toolkit/' + button.dataset.tool + '.svg';
      logo.alt = '';
      logo.draggable = false;
      logo.width = logo.height = 40;
      button.append(logo);
      const item = document.createElement('details');
      item.dataset.tool = button.dataset.tool;
      const summary = document.createElement('summary');
      const label = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = name;
      label.append(title,summaries[i]);
      summary.append(logo.cloneNode(),label);
      summary.addEventListener('click',playKey);
      const description = document.createElement('p');
      description.textContent = tools[i][1];
      item.append(summary,description);
      if (i === previewCount) mobileTools.append(toggleTools, moreTools);
      (i < previewCount ? mobileTools : moreTools).append(item);
      // D3 Motion follow and settle springs act only on the logo, never the hit area.
      let x=0, y=0, vx=0, vy=0, dx=0, dy=0, last, motion;
      function follow(now) {
        const dt = Math.min((now-last)/1000 || 0,.05);
        last = now;
        const [k,c] = dx || dy ? [900,50] : [280,22];
        const steps = Math.max(1,Math.ceil(dt*120));
        const h = dt/steps;
        for (let n=0;n<steps;n++) {
          vx += ((dx-x)*k - vx*c)*h;
          vy += ((dy-y)*k - vy*c)*h;
          x += vx*h;
          y += vy*h;
        }
        if (reduced.matches || Math.hypot(dx-x,dy-y,vx/20,vy/20)<.01) {
          x=dx; y=dy; vx=vy=0; motion=null;
        } else motion = requestAnimationFrame(follow);
        logo.style.translate = x+'px '+y+'px';
      }
      function target(a,b) {
        dx=a; dy=b;
        if (!motion) {
          last=undefined;
          motion=requestAnimationFrame(follow);
        }
      }
      button.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' || reduced.matches) return;
        const rect = button.getBoundingClientRect();
        target((event.clientX-rect.left-rect.width/2)*.15,(event.clientY-rect.top-rect.height/2)*.15);
      });
      button.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        hovered = true;
        sync();
        inspect(i);
      });
      function leave(event) {
        if (event.pointerType !== 'mouse' || !hovered) return;
        target(0,0);
        hovered = false;
        endPreview();
      }
      button.addEventListener('pointerleave',leave);
      button.addEventListener('pointercancel',leave);
      button.addEventListener('focus', () => {
        if (button.matches(':focus-visible')) inspect(i);
      });
      button.addEventListener('click', () => { inspect(i); playKey(); });
      keys.push(button);
      list.append(button);
    });
    list.addEventListener('keydown', event => {
      const direction = {ArrowLeft:-1,ArrowRight:1,ArrowDown:1,ArrowUp:-1}[event.key];
      if (!direction) return;
      event.preventDefault();
      keys[(keys.indexOf(event.target)+direction+keys.length)%keys.length].focus();
    });
    measure();
    select(0);
    draw();
    sync();
    const resize = new ResizeObserver(() => { measure(); draw(); });
    resize.observe(orbit);
    resize.observe(center);
    resize.observe(track);
    compact.addEventListener('change',sync);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(orbit);
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change', () => {
      draw();
      sync();
    });
  });

  // Local samples use illustrative data and never send input to a service.
  const modal = document.querySelector('.demo-window');
  const body = one(modal,'.demo-body');
  const close = one(modal,'.demo-head button');
  let exit;
  function dismissDemo() {
    if (!modal.open || exit) return;
    if (reduced.matches) return modal.close();
    modal.classList.add('leaving');
    exit = modal.animate([{opacity:0, translate:'0 8px', scale:.985}],
      {duration:160, easing:'cubic-bezier(.4,0,1,1)', fill:'forwards'});
    exit.onfinish = () => modal.close();
  }
  close.addEventListener('click', dismissDemo);
  modal.addEventListener('cancel', event => {
    event.preventDefault();
    dismissDemo();
  });
  modal.addEventListener('close', () => {
    exit?.cancel();
    exit = null;
    modal.classList.remove('leaving');
    body.replaceChildren();
  });
  modal.addEventListener('click', e => {
    if (e.target !== modal) return;
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dismissDemo();
  });
  // Illustrations use the same viewBox so the scene can crop on small screens.
  function sceneArt(market) {
    const produce = `
      <path fill="#77ba88" d="M218 118Q190 59 219 25q31 15 32 49Q255 13 309 6q5 50-41 82z"/>
      <path fill="#256954" d="M295 123Q304 31 397 23q4 76-102 100"/>
      <path fill="#ffd45b" stroke="#e29932" stroke-width="2" d="M362 113Q329 87 348 34l11 2q9 45 68 43l-1 12q-20 25-64 22"/>
      <circle cx="257" cy="90" r="42" fill="#ff7042"/><path fill="#246648" d="m253 56-24-7 18-2 3-15 9 14 20-3-14 12 7 12-18-8-12 8z"/>
      <path d="M278 58q9-38 34-33l12 17-28 23z" fill="#397a53"/>
      <circle cx="315" cy="84" r="36" fill="#f8b133"/>
      <path fill="#a46839" d="M217 82h200l-16 60H232z"/>
      <path stroke="#efb66e" stroke-width="9" d="M211 83h212M224 100h187M231 117h170"/>
      <path stroke="#fbd294" stroke-width="6" d="m237 82 10 43m25-43 5 43m33-43v43m36-43-6 43m44-43-11 43"/>`;
    const city = `
      <circle cx="336" cy="49" r="37" fill="var(--sun,#ffbf60)"/>
      <path fill="var(--skyline,#7eabe0)" d="M164 104V77h22V62h13v11h13V48h18v28h10V65h36v19h38V61h16v14h24V53h14V37h12v42h16V66h24v40z"/>
      <path fill="var(--water,#367cb2)" d="M0 97h420v30H0z"/>
      <path stroke="#fff0be" stroke-width="2" d="M305 101h61m-53 6h45m-41 6h36m-28 6h16"/>
      <g fill="none" stroke="var(--bridge,#153958)"><path stroke-width="4" d="M127 91Q265 72 430 88M279 111V17l9 93M209 108V85M369 108V84"/>
      <path d="M180 85 279 19l105 64M204 84l75-57 82 56M228 83l51-48 58 47M250 82l29-39 35 39"/>
      <path stroke-width="2" d="M204 26q6-2 10 4 4-7 12-6m-42 13q5-2 8 3 3-6 9-5"/></g>`;
    return '<svg viewBox="0 0 420 120" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">'+(market ? produce : city)+'</svg>';
  }
  function checklist(market, entries) {
    const title = market ? 'Market run' : 'A day in Lagos';
    body.innerHTML = `<div class="trip-cover">${sceneArt(market)}<div><strong>${title}</strong>
      <output></output></div></div>
      <p>${market ? 'Check off each purchase as you shop.' : 'Choose stops for your itinerary.'}</p>` +
      entries.map(([label,detail]) => `<label class="sample-item">
        <input type="checkbox"><span><strong>${label}</strong><small>${detail}</small></span>
        <span class="sample-check" aria-hidden="true"></span></label>`).join('') +
      '<div class="sample-progress" aria-hidden="true"><i></i></div>' +
      (market ? '' : '<output class="trip-route"></output>');
    const inputs = [...body.querySelectorAll('input')];
    function refresh() {
      const selected = entries.filter((_,i)=>inputs[i].checked);
      const n = selected.length;
      if (!market) one(body,'.trip-route').textContent = selected.map(([name])=>name).join(' → ');
      one(body,'output').textContent = market ? (n === entries.length ? 'All packed!' : n+' of '+entries.length+' purchased') :
        n + (n === 1 ? ' stop planned' : ' stops planned');
      one(body,'.sample-progress i').style.transform = 'scaleX('+n/entries.length+')';
    }
    body.onchange = refresh;
    refresh();
  }
  function options(names, render) {
    body.innerHTML = '<div class="sample-output"></div><div class="studio-switch" role="group" aria-label="Sample options">' +
      names.map(name => '<button type="button">' + name + '</button>').join('') + '</div>';
    const group = one(body,'.studio-switch');
    const result = one(body,'.sample-output');
    const change = i => {
      render(i,result);
      if (modal.open) settle(result);
    };
    switches(group,change);
    choose(group,0);
    change(0);
  }
  function editor(names, label, min, max, value, preview, update) {
    options(names, (i,result) => {
      result.innerHTML = preview(i);
      update(result,value);
    });
    body.insertAdjacentHTML('beforeend', `<label class="demo-range">${label}
      <input type="range" min="${min}" max="${max}" value="${value}"><output>${value}px</output></label>`);
    const slider = one(body,'input');
    slider.oninput = () => {
      value = slider.value;
      one(body,'output').textContent = value+'px';
      update(one(body,'.sample-output'),value);
    };
  }
  const demos = [
    () => checklist(false,[
      ['Nike Art Gallery','Morning'],['Lekki Conservation Centre','Afternoon'],['Landmark area','Evening']
    ]),
    () => options(['Passage','Context','Reflection'], (i,result) => {
      result.innerHTML = '<div class="reading"><strong>Ecclesiastes 3:1 · KJV</strong><p>' + [
        '“To every thing there is a season, and a time to every purpose under the heaven.”',
        'This verse opens a poem of paired experiences, from planting and gathering to silence and speech. Each pair explores how circumstances change.',
        'Think of a time when waiting mattered as much as acting. What helped you tell the difference?'
      ][i] + '</p></div>';
    }),
    () => checklist(true,[
      ['Tomatoes','Ada · 2 baskets'],['Plantains','Tobi · 1 bunch'],['Rice','Ada · 3 cups']
    ]),
    () => editor(['Arches','Dots','Weave'],'Tile size',12,86,42,
      i => '<div class="pattern pattern-'+i+'"></div>',
      (result,size) => one(result,'.pattern').style.setProperty('--unit',size+'px')),
    () => options(['Lagoon','Palm','Clay'], (i,result) => {
      const palettes = [
        ['#102B48','#145575','#227E96','#83C7D0','#DBF3F1'],
        ['#153629','#346247','#649360','#B7D48B','#EDF2CD'],
        ['#52271E','#98472D','#D27C52','#F2B990','#FCE8D1']
      ];
      result.innerHTML = '<div class="swatches">' + palettes[i].map(color =>
        `<button type="button" style="--swatch:${color}" aria-label="Copy ${color}">${color}</button>`).join('') +
        '</div><output>Tap a colour to copy its hex code.</output>';
      result.querySelectorAll('button').forEach(button => button.onclick = async () => {
        const hex = button.textContent;
        try {
          await navigator.clipboard.writeText(hex);
          one(result,'output').textContent = hex+' copied';
        } catch {
          const range = document.createRange();
          range.selectNodeContents(button);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          one(result,'output').textContent = 'Use the copy command for '+hex;
        }
      });
    }),
    () => editor(['Solid','Outline','Soft'],'Corner radius',0,24,12,
      i => '<div class="button-canvas"><div class="sample-button style-'+i+'">Continue <span>→</span></div></div>',
      (result,size) => one(result,'.sample-button').style.borderRadius = size+'px')
  ];
  const resetDemo = one(modal,'.demo-reset');
  const destination = document.createElement('a');
  destination.className = 'studio-link';
  destination.target = '_blank';
  destination.rel = 'noopener';
  function loadDemo() {
    body.onchange = null;
    demos[modal.dataset.project]();
  }
  resetDemo.addEventListener('click', () => {
    loadDemo();
    settle(body);
  });
  document.querySelectorAll('[data-demo]').forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => {
      const card = button.closest('.build-card');
      const link = one(card,'.build-links a');
      destination.href = link.href;
      destination.textContent = link.textContent;
      resetDemo.after(destination);
      one(modal,'h2').textContent = one(card,'h3').textContent;
      modal.dataset.project = button.dataset.demo;
      loadDemo();
      modal.showModal();
      if (!reduced.matches) {
        modal.animate([{opacity:0, translate:'0 14px', scale:.975},
          {opacity:1, translate:'0 0', scale:1}], {duration:360, easing:soft});
      }
    });
  });
})();

(() => {
  const section = document.querySelector('.play-preview');
  if (!section) return;
  const board = section.querySelector('.mini-board');
  const status = section.querySelector('[role=status]');
  const restart = section.querySelector('.mini-status button');
  const help = section.querySelector('#play-help');
  const modes = [...section.querySelectorAll('.studio-switch button')];
  let mode = 0;
  function finish(message) {
    status.textContent = message;
    board.classList.add('solved');
    restart.textContent = 'Play again';
  }
  function picture() {
    help.textContent = 'Tap two tiles to swap them and put my portrait back together.';
    let selected = null, moves = 0;
    const tiles = Array.from({length:9},(_,i)=>i);
    // Four swaps keep the first game short and always solvable.
    const shuffled = [...tiles];
    for (let i = 8; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [shuffled[i],shuffled[j]] = [shuffled[j],shuffled[i]];
    }
    for (let i=0;i<8;i+=2) {
      const a=shuffled[i], b=shuffled[i+1];
      [tiles[a],tiles[b]] = [tiles[b],tiles[a]];
    }
    function render() {
      [...board.children].forEach((button,i) => {
        const tile = tiles[i];
        // Crop the 734 × 1024 portrait to a square without stretching the face.
        const verticalTravel = 3 * 1024 / 734 - 1;
        const y = (Math.floor(tile/3) + 0.25) / verticalTravel;
        button.style.backgroundPosition = (tile%3)*50+'% '+y*100+'%';
        button.setAttribute('aria-label','Position ' + (i+1) + ', piece ' + (tile+1));
        button.setAttribute('aria-pressed', String(selected === i));
      });
      status.textContent = moves + (moves === 1 ? ' swap' : ' swaps');
    }
    tiles.forEach((_,i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', () => {
        if (board.classList.contains('solved')) return;
        if (selected === null) selected = i;
        else {
          if (selected !== i) {
            [tiles[selected],tiles[i]] = [tiles[i],tiles[selected]];
            moves++;
          }
          selected = null;
        }
        render();
        if (tiles.every((tile,pos) => tile === pos)) finish('Solved in ' + moves + ' swaps!');
      });
      board.append(button);
    });
    render();
    restart.textContent = 'Shuffle';
  }
  function crossword() {
    const positions = [2,7,10,11,12,13,14,17,22];
    const letters = ['B','O','P','I','X','E','L','E','S'];
    help.textContent = 'Across — One tiny dot on a screen. Down — The rectangles you might draw in a wireframe. Both answers have five letters.';
    const inputs = [];
    const across = [2,3,4,5,6,0,1,7,8];
    const down = [0,1,4,7,8,2,3,5,6];
    let path = down;
    positions.forEach((pos,i) => {
      const input = document.createElement('input');
      input.maxLength = 1;
      input.autocomplete = 'off';
      input.setAttribute('aria-label','Row '+(Math.floor(pos/5)+1)+', column '+(pos%5+1));
      input.style.gridArea = (Math.floor(pos/5)+1)+' / '+(pos%5+1);
      input.onfocus = () => {
        if (i !== 4) path = pos < 10 || pos > 14 ? down : across;
        input.select();
      };
      input.oninput = () => {
        input.value = input.value.toUpperCase().replace(/[^A-Z]/g,'');
        const count = inputs.filter(field => field.value).length;
        status.textContent = count+' / 9 letters';
        if (count === 9) {
          if (inputs.every((field,j)=>field.value === letters[j])) {
            inputs.forEach(field=>field.readOnly=true);
            finish('Both words solved!');
          } else status.textContent = 'Check your letters';
        } else if (input.value) {
          const at = path.indexOf(i);
          const next = [...path.slice(at+1),...path.slice(0,at)].find(j=>!inputs[j].value);
          inputs[next]?.focus();
        }
      };
      input.onkeydown = event => {
        if (event.key === 'Backspace' && !input.value) {
          event.preventDefault();
          inputs[path[path.indexOf(i)-1]]?.focus();
          return;
        }
        const offset = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-5,ArrowDown:5}[event.key];
        const next = positions.indexOf(pos + offset);
        if (next >= 0) {event.preventDefault(); inputs[next].focus();}
      };
      inputs.push(input);
      board.append(input);
    });
    status.textContent = '0 / 9 letters';
    restart.textContent = 'Clear';
  }
  function start() {
    board.replaceChildren();
    board.className = 'mini-board' + (mode ? ' word-board' : '');
    board.setAttribute('aria-label',modes[mode].textContent);
    modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)));
    if (mode) crossword(); else picture();
  }
  modes.forEach((button,i) => button.addEventListener('click', () => {
    if (mode !== i) { mode=i; start(); }
  }));
  restart.addEventListener('click',start);
  start();
})();

