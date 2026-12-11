(() => {
  const mq = window.matchMedia;
  if (!('IntersectionObserver' in window) || (mq && mq('(prefers-reduced-motion: reduce)').matches)) return;

  const root = document.documentElement;
  root.classList.add('motion-ready');

  const settleAfter = (el, fallbackMs) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.classList.add('m-done');
      el.removeEventListener('animationend', onEnd);
      clearTimeout(timer);
    };
    const onEnd = (e) => { if (e.target === el) finish(); };
    el.addEventListener('animationend', onEnd);
    const timer = setTimeout(finish, fallbackMs);
  };

  /* Hero entrance (once on load) */
  const hero = document.querySelector('.hero');
  const heroItems = ['.hero h1', '.hero-meta', '.hero-summary', '.hero-actions']
    .map((s) => document.querySelector(s)).filter(Boolean);
  if (hero && heroItems.length) {
    if (hero.getBoundingClientRect().bottom <= 0) {
      heroItems.forEach((el) => el.classList.add('m-done'));
    } else {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        hero.classList.add('hero-in');
        heroItems.forEach((el) => settleAfter(el, 900));
      }));
    }
  }

  /* Hero pointer depth (fine pointers only) */
  let pauseTilt = null, resumeTilt = null;
  const stage = document.getElementById('pcb-stage');
  const ic = stage && stage.querySelector('.ic-package');
  const pcbSvg = stage && stage.querySelector('.pcb-svg');

  if (mq && mq('(hover: hover) and (pointer: fine)').matches && hero && stage && (ic || pcbSvg)) {
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, onscreen = true;
    const applyTilt = (x, y) => {
      if (ic) ic.style.transform = `translate3d(${(x * 8).toFixed(2)}px,${(y * 8).toFixed(2)}px,0) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg)`;
      /* Traces move slightly less than the chip so QFP leads stay seated under the collar */
      if (pcbSvg) pcbSvg.style.transform = `translate3d(${(x * 4.5).toFixed(2)}px,${(y * 4.5).toFixed(2)}px,0) rotateX(${(-y * 3.2).toFixed(2)}deg) rotateY(${(x * 3.2).toFixed(2)}deg)`;
    };
    const tick = () => {
      raf = 0;
      if (!onscreen || document.hidden) return;
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      if (Math.abs(tx - cx) < 0.001 && Math.abs(ty - cy) < 0.001) {
        cx = tx; cy = ty;
        if (cx === 0 && cy === 0) {
          if (ic) ic.style.transform = '';
          if (pcbSvg) pcbSvg.style.transform = '';
          stage.classList.remove('is-tilting');
        } else applyTilt(cx, cy);
        return;
      }
      applyTilt(cx, cy);
      raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (raf || !onscreen || document.hidden) return;
      stage.classList.add('is-tilting');
      raf = requestAnimationFrame(tick);
    };
    pauseTilt = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    resumeTilt = () => { if (onscreen && (cx !== tx || cy !== ty)) kick(); };

    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const r = hero.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); }, { passive: true });

    new IntersectionObserver((entries) => {
      onscreen = entries[0].isIntersecting;
      if (onscreen) resumeTilt(); else pauseTilt();
    }, { threshold: 0 }).observe(hero);
  }

  document.addEventListener('visibilitychange', () => {
    root.classList.toggle('m-hidden', document.hidden);
    if (document.hidden) { if (pauseTilt) pauseTilt(); }
    else if (resumeTilt) resumeTilt();
  });

  /* Product icon stroke draw-in preparation */
  document.querySelectorAll('.product-icon').forEach((svg) => {
    let idx = 0;
    svg.querySelectorAll('path, line, polyline, polygon, rect, circle').forEach((el) => {
      const stroke = el.getAttribute('stroke');
      if (stroke && stroke !== 'none' && typeof el.getTotalLength === 'function') {
        const len = Math.ceil(el.getTotalLength()) + 1;
        if (len > 1) {
          el.style.setProperty('--m-len', String(len));
          el.style.setProperty('--m-s-delay', `${idx++ * 65 + 70}ms`);
          el.classList.add('m-stroke');
        }
      } else if (el.tagName.toLowerCase() === 'circle') {
        el.classList.add('m-dot');
      }
    });
  });

  /* Scroll reveals (once each, 60ms sibling stagger) */
  const pending = new Set();
  const addGroup = (nodes, stagger) => {
    let i = 0;
    nodes.forEach((el) => {
      if (!el || pending.has(el)) return;
      pending.add(el);
      el.classList.add('m-reveal');
      if (stagger) el.style.setProperty('--m-delay', `${i * stagger}ms`);
      i++;
    });
  };

  addGroup(document.querySelectorAll('.cv-section .section-title, .cv-section .role-header, .cv-section .flow-note'), 0);
  document.querySelectorAll('.products-strip').forEach((el) => addGroup(el.querySelectorAll('.product-item'), 60));
  addGroup(document.querySelectorAll('.cv-section .product-item'), 60);
  document.querySelectorAll('.pin-table').forEach((el) => addGroup(el.querySelectorAll('tr'), 60));
  document.querySelectorAll('.edu-layout').forEach((el) => addGroup(Array.from(el.children), 60));
  addGroup(['.contact-heading', '.contact-email', '.contact-actions'].map((s) => document.querySelector(s)).filter(Boolean), 60);

  const reveal = (el, instant) => {
    if (!pending.has(el)) return;
    pending.delete(el);
    revealIO.unobserve(el);
    const parts = el.classList.contains('product-item') ? el.querySelectorAll('.m-stroke, .m-dot') : null;
    if (instant) {
      el.classList.add('is-in', 'm-done');
      if (parts) parts.forEach((p) => p.classList.add('m-done'));
      return;
    }
    const delay = parseInt(el.style.getPropertyValue('--m-delay'), 10) || 0;
    el.classList.add('is-in');
    settleAfter(el, delay + 720);
    if (parts && parts.length) parts.forEach((p) => settleAfter(p, delay + 1250));
  };

  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) reveal(e.target, false); });
  }, { threshold: 0.05, rootMargin: '0px 0px -16px 0px' });
  pending.forEach((el) => revealIO.observe(el));

  /* .flow current sequence + offscreen pause */
  const flow = document.querySelector('.flow');
  let flowStarted = false;
  const startFlow = (instant) => {
    if (!flow || flowStarted) return;
    flowStarted = true;
    flow.classList.add('is-in');
    if (instant) { flow.classList.add('m-done'); return; }
    const count = flow.querySelectorAll('.flow-step').length;
    setTimeout(() => flow.classList.add('m-done'), Math.max(count - 1, 0) * 520 + 620);
  };

  if (flow) {
    flow.querySelectorAll('.flow-step').forEach((s, i) => s.style.setProperty('--i', String(i)));
    new IntersectionObserver((entries) => {
      const e = entries[0];
      flow.classList.toggle('is-offscreen', !e.isIntersecting);
      if (e.isIntersecting && (e.intersectionRatio >= 0.15 || e.boundingClientRect.top < window.innerHeight * 0.85)) startFlow(false);
    }, { threshold: [0, 0.15] }).observe(flow);
  }

  /* Safety: immediately reveal anything already above the viewport */
  let checkRaf = 0;
  const revealAbove = () => {
    checkRaf = 0;
    pending.forEach((el) => { if (el.getBoundingClientRect().top < 0) reveal(el, true); });
    if (flow && !flowStarted && flow.getBoundingClientRect().bottom <= 0) {
      flow.classList.add('is-offscreen');
      startFlow(true);
    }
    if (!pending.size && (!flow || flowStarted)) {
      window.removeEventListener('scroll', scheduleAbove);
      window.removeEventListener('hashchange', scheduleAbove);
    }
  };
  const scheduleAbove = () => { if (!checkRaf) checkRaf = requestAnimationFrame(revealAbove); };

  revealAbove();
  if (pending.size || (flow && !flowStarted)) {
    window.addEventListener('scroll', scheduleAbove, { passive: true });
    window.addEventListener('hashchange', scheduleAbove, { passive: true });
  }
})();
