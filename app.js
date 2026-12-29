(() => {
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 801px)');
  let fx = !still.matches;

  const headerHeight = 56;
  /** How far a tall section has scrolled past its pinned stage: 0 at the start, 1 at the end. */
  const progress = (el) => {
    const r = el.getBoundingClientRect();
    return clamp((headerHeight - r.top) / Math.max(1, r.height - (innerHeight - headerHeight)));
  };
  const bars = (box, count) => {
    for (let i = 0; i < count; i++) {
      const b = document.createElement('i');
      b.style.setProperty('--h', Math.round(22 + 74 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.43))));
      box.append(b);
    }
    return [...box.children];
  };
  const paint = (list, share) => list.forEach((b, i) => b.classList.toggle('on', i < share * list.length));

  /* Name: letters widen near the pointer */
  const letters = [];
  document.querySelectorAll('.hero h1 span').forEach((line) => {
    const text = line.textContent;
    line.textContent = '';
    for (const ch of text) {
      const i = document.createElement('i');
      i.textContent = ch;
      line.append(i);
      letters.push({ el: i, w: 92, to: 92 });
    }
  });
  let nameFrame = 0;
  const easeName = () => {
    nameFrame = 0;
    let moving = false;
    for (const l of letters) {
      l.w += (l.to - l.w) * 0.16;
      if (Math.abs(l.to - l.w) > 0.3) moving = true; else l.w = l.to;
      l.el.style.setProperty('--w', l.w.toFixed(1));
    }
    if (moving) nameFrame = requestAnimationFrame(easeName);
  };
  const moveName = () => { if (!nameFrame) nameFrame = requestAnimationFrame(easeName); };
  const restName = () => { letters.forEach((l) => { l.to = 92; }); moveName(); };
  const hero = document.querySelector('.hero');
  hero.addEventListener('pointermove', (e) => {
    if (!fx || e.pointerType === 'touch') return;
    for (const l of letters) {
      const r = l.el.getBoundingClientRect();
      const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      l.to = 76 + 62 * Math.exp(-((d / 170) ** 2));
    }
    moveName();
  });
  hero.addEventListener('pointerleave', restName);
  const waveName = () => letters.forEach((l, i) => {
    setTimeout(() => { if (fx) { l.to = 138; moveName(); } }, 150 + i * 70);
    setTimeout(() => { l.to = 92; moveName(); }, 420 + i * 70);
  });

  /* Read-along text */
  const box = $('words');
  const text = box.textContent.trim();
  const starts = [];
  box.textContent = '';
  for (const m of text.matchAll(/\S+/g)) {
    const s = document.createElement('span');
    s.textContent = m[0];
    starts.push(m.index);
    box.append(s, ' ');
  }
  const words = [...box.children];
  const waveBars = bars($('wave'), 56);
  let shownWord = -2;
  const showWord = (n) => {
    if (n === shownWord) return;
    shownWord = n;
    words.forEach((w, i) => { w.classList.toggle('lit', i < n); w.classList.toggle('now', i === n); });
    paint(waveBars, n / words.length);
  };
  const listen = $('listen');
  let speech = null;
  const stopSpeech = () => {
    if (!speech) return;
    clearTimeout(speech.wait);
    clearInterval(speech.tick);
    speech = null;
    speechSynthesis.cancel();
    listen.textContent = 'Read it to me';
    render();
  };
  if ('speechSynthesis' in window) {
    listen.hidden = false;
    listen.addEventListener('click', () => {
      if (speech) { stopSpeech(); return; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      const mine = speech = { u, wait: 0, tick: 0 };
      const isMine = () => speech === mine;
      u.onstart = () => {
        if (!isMine()) return;
        // Some voices never report word positions: follow an average pace for those.
        mine.wait = setTimeout(() => {
          let i = 2;
          mine.tick = setInterval(() => showWord(Math.min(i++, words.length - 1)), 360);
        }, 900);
      };
      u.onboundary = (e) => {
        if (!isMine() || (e.name && e.name !== 'word')) return;
        clearTimeout(mine.wait);
        clearInterval(mine.tick);
        let i = starts.findIndex((s) => s > e.charIndex);
        if (i < 0) i = starts.length;
        showWord(i - 1);
      };
      u.onend = u.onerror = () => { if (isMine()) stopSpeech(); };
      listen.textContent = 'Stop';
      root.classList.add('live');
      showWord(0);
      speechSynthesis.speak(u);
    });
    addEventListener('pagehide', () => speechSynthesis.cancel());
  }

  /* One question through the pipeline */
  const story = $('story'), card = $('card'), draft = $('draft'), stamp = $('stamp'), round = $('round');
  const steps = [...$('steps').children], panel = $('panel');
  const audio = $('audio'), audioBars = bars(audio, 44);
  const first = 'What do we call a person, such as a dentist, who looks after your teeth?';
  const flawed = 'What do we call a person, <mark>such as a dentist,</mark> who looks after your teeth?';
  const second = 'What do we call a person who looks after your teeth?';
  let drawn = '';
  const setDraft = (html) => { if (html !== drawn) { drawn = html; draft.innerHTML = html; } };
  const typed = (s, share) => s.slice(0, Math.round(s.length * clamp(share)));
  const rules = ['Written in English', 'Has an answer', 'Answer is 1 to 3 words', 'Not a duplicate'];
  const criteria = ['Tests the right skill', 'Fits the level', 'Clear answer', 'Can be scored', 'Clear wording', 'Safe content'];
  /** A checklist with the first `done` lines answered; `bad` is the line that failed. */
  const list = (names, done, bad = -1) => `<ul class="checks">${names.map((n, i) =>
    `<li class="${i >= done ? '' : i === bad ? 'no' : 'ok'}">${n}</li>`).join('')}</ul>`;
  const facts = (rows) => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const feedback = '<p class="fix">“Remove the example. It tells the student the answer.”</p>';
  const panelFor = (step, f) => {
    if (step === 0) return `<h4>Brief</h4>${facts([['Task type', 'Answer Short Question'], ['Level', 'B1'], ['Topic', 'Jobs']])}`;
    if (step === 1) return `<h4>Rules</h4>${list(rules, Math.floor(f * 5.5))}`;
    if (step === 2) return `<h4>Reviewer's checklist</h4>${list(criteria, Math.floor((f - 0.1) * 13), 0)}${f > 0.7 ? feedback : ''}`;
    if (step === 3) {
      return f < 0.55 ? `<h4>Feedback to the writer</h4>${feedback}`
        : `<h4>Checked again</h4>${list([...rules, ...criteria], Math.floor((f - 0.55) * 34))}`;
    }
    if (step === 4) return `<h4>Audio</h4>${facts([['Voice', 'US English'], ['Length', `${(Math.min(1, f * 1.15) * 3.2).toFixed(1)} s, allowed 2 to 8 s`]])}`;
    return `<h4>Saved</h4>${facts([['Status', 'Draft, waiting for an admin'], ['Record', 'AI models, review result, text hash']])}`;
  };
  let panelShown = '';
  const setPanel = (html) => { if (html !== panelShown) { panelShown = html; panel.innerHTML = html; } };
  steps.forEach((s, i) => s.firstElementChild.addEventListener('click', () => {
    if (!fx) return;
    const span = story.getBoundingClientRect().height - (innerHeight - headerHeight);
    scrollTo({ top: scrollY + story.getBoundingClientRect().top - headerHeight + ((i + 0.05) / steps.length) * span });
  }));
  const showStory = (p) => {
    const at = p * steps.length;
    const step = Math.min(steps.length - 1, Math.floor(at));
    const f = clamp(at - step);
    card.dataset.step = step;
    steps.forEach((s, i) => s.classList.toggle('on', i === step));

    if (step === 0) setDraft(typed(first, 0.08 + f * 1.2) || '&nbsp;');
    else if (step === 1) setDraft(first);
    else if (step === 2) setDraft(f > 0.12 ? flawed : first);
    else if (step === 3) setDraft(f < 0.2 ? typed(first, 1 - f * 5) || '&nbsp;' : typed(second, (f - 0.2) * 3) || '&nbsp;');
    else setDraft(second);

    setPanel(panelFor(step, f));

    const sentBack = step === 2 && f > 0.62;
    const accepted = step > 3 || (step === 3 && f > 0.88);
    stamp.classList.toggle('no', step < 3);
    stamp.classList.toggle('hit', sentBack || accepted);
    stamp.textContent = step < 3 ? 'Sent back' : 'Accepted';
    card.classList.toggle('back', sentBack);
    audio.classList.toggle('made', step > 3);
    round.textContent = step < 3 ? 'Round 1' : 'Round 2';
    paint(audioBars, step < 4 ? 0 : step === 4 ? f * 1.15 : 1);
  };

  /* Screens slide sideways while the page scrolls down */
  const shots = $('shots'), track = $('track');
  const slides = () => fx && wide.matches;
  let travel = 0;
  const measure = () => {
    travel = 0;
    if (!slides()) {
      track.style.transform = '';
      shots.style.height = '';
      return;
    }
    travel = Math.max(0, track.offsetWidth - root.clientWidth);
    shots.style.height = `${travel + innerHeight - headerHeight}px`;
  };
  track.addEventListener('focusin', (e) => {
    const fig = e.target.closest('figure');
    if (!slides() || !fig || !e.target.matches(':focus-visible')) return;
    const want = clamp(fig.offsetLeft - (root.clientWidth - fig.offsetWidth) / 2, 0, travel);
    scrollTo({ top: scrollY + shots.getBoundingClientRect().top - headerHeight + want });
  });

  /* Shirt */
  const ink = $('ink'), cloth = $('cloth'), print = $('print'), hang = $('hang'), shirt = $('shirt');
  const fitInk = () => {
    ink.style.fontSize = '100px';
    const len = ink.getComputedTextLength();
    ink.style.fontSize = `${len ? Math.min(64, (176 / len) * 100) : 32}px`;
  };
  const drawInk = () => {
    ink.textContent = print.value.trim().toUpperCase() || 'YOUR TEAM';
    fitInk();
    if (fx) ink.animate([{ opacity: 0.2, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
  };
  const setColor = () => {
    const [fabric, letter] = $('maker').elements.c.value.split('|');
    cloth.setAttribute('fill', fabric);
    ink.setAttribute('fill', letter);
  };
  print.addEventListener('input', drawInk);
  $('maker').addEventListener('change', setColor);
  $('maker').addEventListener('submit', (e) => e.preventDefault());
  hang.addEventListener('pointermove', (e) => {
    if (!fx || e.pointerType === 'touch') return;
    const r = hang.getBoundingClientRect();
    shirt.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 34}deg`);
    shirt.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 22}deg`);
  });
  hang.addEventListener('pointerleave', () => {
    shirt.style.removeProperty('--ry');
    shirt.style.removeProperty('--rx');
  });

  /* Commands of the skill collection */
  const cmds = $('cmds'), outs = [...$('out').children];
  const pick = (k, move) => {
    outs.forEach((o, i) => { o.hidden = i !== k; });
    [...cmds.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
    if (!move || !fx) return;
    [...outs[k].querySelectorAll('p,li')].forEach((line, i) => line.animate(
      [{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }],
      { duration: 220, delay: i * 90, fill: 'backwards', easing: 'ease-out' }));
  };
  outs.forEach((o, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = o.dataset.cmd;
    b.addEventListener('click', () => pick(i, true));
    cmds.append(b);
  });
  pick(3, false);

  /* Everything that follows the scroll position */
  const titles = [...document.querySelectorAll('[data-stretch]')];
  const rows = [...$('rows').children];
  let frame = 0;
  function render() {
    frame = 0;
    root.classList.toggle('live', fx || !!speech);
    if (!fx) {
      if (!speech) showWord(words.length);
      showStory(1);
      steps.forEach((s) => s.classList.remove('on'));
      rows.forEach((r) => r.classList.remove('on'));
      titles.forEach((t) => t.style.removeProperty('--w'));
      return;
    }
    if (!speech) showWord(Math.floor(progress($('read')) * 1.12 * words.length));
    showStory(progress(story));
    if (travel) track.style.transform = `translate3d(${-progress(shots) * travel}px,0,0)`;
    for (const t of titles) {
      const seen = clamp((innerHeight - t.getBoundingClientRect().top) / (innerHeight * 0.75));
      t.style.setProperty('--w', (55 + (t.dataset.stretch - 55) * seen).toFixed(1));
    }
    let best = null, gap = innerHeight * 0.4;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      const d = Math.abs(b.top + b.height / 2 - innerHeight * 0.5);
      if (d < gap) { gap = d; best = r; }
    }
    rows.forEach((r) => r.classList.toggle('on', r === best));
  }
  const ask = () => { if (!frame) frame = requestAnimationFrame(render); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', () => { measure(); ask(); });

  /* Quick read: the same page without the scroll scenes */
  const quick = $('quick');
  const apply = () => {
    root.classList.toggle('fx', fx);
    quick.setAttribute('aria-pressed', String(!fx));
    if (!fx) restName();
    steps.forEach((s) => { s.firstElementChild.disabled = !fx; });
    measure();
    render();
  };
  quick.addEventListener('click', () => {
    const parts = [...document.querySelectorAll('.hero,#read,#experience,.pte .intro,#story,#shots,.pte .outro,#sportpro,#skills-repo,#background,#contact')];
    const here = parts.filter((s) => s.getBoundingClientRect().top <= innerHeight * 0.4).pop();
    fx = !fx;
    apply();
    if (here && here !== parts[0]) here.scrollIntoView();
  });
  still.addEventListener('change', () => { fx = !still.matches; apply(); });

  setColor();
  drawInk();
  apply();
  if (fx) waveName();
  document.fonts.ready.then(() => { fitInk(); measure(); ask(); });
  addEventListener('load', () => { measure(); ask(); });
})();
