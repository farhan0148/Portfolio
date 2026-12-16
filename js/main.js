/* =============================================================
   main.js — core setup
   Lenis smooth scroll, custom cursor, nav, preloader,
   magnetic buttons, page transitions, footer utilities.
   ============================================================= */

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = window.matchMedia('(hover: none), (pointer: coarse)').matches;

/* ---------- Lenis smooth scroll (synced to GSAP ticker) ---------- */
let lenis = null;
function initLenis() {
  if (REDUCED || typeof Lenis === 'undefined') return;
  lenis = new Lenis({ duration: 1.1, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
  lenis.on('scroll', () => { if (window.ScrollTrigger) ScrollTrigger.update(); });
  if (window.gsap) {
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    function raf(t) { lenis.raf(t); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);
  }
  window.__lenis = lenis;
}

/* ---------- Custom cursor: dot + lagging ring ---------- */
function initCursor() {
  if (TOUCH || REDUCED) return;
  const dot = document.querySelector('.cursor-dot');
  const ring = document.querySelector('.cursor-ring');
  const ringText = ring && ring.querySelector('.cursor-text');
  if (!dot || !ring) return;

  let mx = window.innerWidth / 2, my = window.innerHeight / 2;
  let rx = mx, ry = my;

  window.addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });

  function render() {
    rx += (mx - rx) * 0.18;
    ry += (my - ry) * 0.18;
    dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`;
    ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
    requestAnimationFrame(render);
  }
  render();

  document.addEventListener('mouseleave', () => ring.classList.add('is-hidden'));
  document.addEventListener('mouseenter', () => ring.classList.remove('is-hidden'));

  // Hover states via data attributes / element types
  const setState = (cls, text) => {
    ring.classList.remove('is-link', 'is-view', 'is-drag');
    if (cls) ring.classList.add(cls);
    if (ringText) ringText.textContent = text || '';
  };
  const linkSel = 'a, button, .magnetic, input, [data-cursor]';
  document.querySelectorAll(linkSel).forEach((el) => {
    const type = el.getAttribute('data-cursor');
    el.addEventListener('mouseenter', () => {
      if (type === 'view') setState('is-view', 'View');
      else if (type === 'drag') setState('is-drag', 'Drag');
      else setState('is-link', '');
    });
    el.addEventListener('mouseleave', () => setState(null, ''));
  });
}

/* ---------- Magnetic buttons ---------- */
function initMagnetic() {
  if (TOUCH || REDUCED || !window.gsap) return;
  document.querySelectorAll('.magnetic').forEach((el) => {
    const strength = 0.4;
    el.addEventListener('mousemove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * strength;
      const y = (e.clientY - r.top - r.height / 2) * strength;
      gsap.to(el, { x, y, duration: 0.4, ease: 'power3.out' });
    });
    el.addEventListener('mouseleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' });
    });
  });
}

/* ---------- Nav: hide on scroll down, section indicator ---------- */
function initNav() {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  let last = window.scrollY;
  const onScroll = () => {
    const y = window.scrollY;
    if (y > last && y > 160) nav.classList.add('hidden');
    else nav.classList.remove('hidden');
    last = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // Section indicator (01 / 05)
  const indicator = nav.querySelector('.nav__indicator .cur');
  const total = nav.querySelector('.nav__indicator .tot');
  const sections = Array.from(document.querySelectorAll('[data-section]'));
  if (indicator && sections.length) {
    if (total) total.textContent = String(sections.length).padStart(2, '0');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          const idx = sections.indexOf(e.target) + 1;
          indicator.textContent = String(idx).padStart(2, '0');
        }
      });
    }, { threshold: 0.5 });
    sections.forEach((s) => io.observe(s));
  }
}

/* ---------- Scroll progress bar ---------- */
function initProgress() {
  const bar = document.querySelector('.scroll-progress');
  if (!bar) return;
  let cachedH = 0, raf = null;
  const recalc = () => { cachedH = document.documentElement.scrollHeight - window.innerHeight; };
  const update = () => {
    raf = null;
    const p = cachedH > 0 ? window.scrollY / cachedH : 0;
    bar.style.transform = `scaleX(${p})`;
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', recalc);
  // Recalc document height when layout likely changed, not every scroll tick
  if (window.ScrollTrigger) ScrollTrigger.addEventListener('refresh', recalc);
  setInterval(recalc, 1000);
  recalc();
  update();
}

/* ---------- Anchor links go through Lenis ---------- */
function initAnchors() {
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id === '#' || id.length < 2) return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: -40 });
      else target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
    });
  });
}

/* ---------- Preloader: counter 0-100 + curtain wipe ---------- */
function initPreloader(done) {
  const pre = document.querySelector('.preloader');
  const count = pre && pre.querySelector('.preloader__count');
  const nameSpans = pre ? pre.querySelectorAll('.preloader__name span') : [];
  if (!pre) { done(); return; }

  if (REDUCED || !window.gsap) {
    pre.style.display = 'none';
    done();
    return;
  }

  if (lenis) lenis.stop();
  const tl = gsap.timeline({ onComplete: done });
  tl.to(nameSpans, { y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.04 }, 0);
  const counter = { v: 0 };
  tl.to(counter, {
    v: 100, duration: 1.6, ease: 'power2.inOut',
    onUpdate: () => { if (count) count.textContent = String(Math.round(counter.v)).padStart(3, '0'); }
  }, 0.2);
  tl.to('.curtain__panel', { scaleY: 1, transformOrigin: 'bottom', duration: 0.6, ease: 'power4.inOut', stagger: 0.06 }, '+=0.1');
  tl.set(pre, { opacity: 0 });
  tl.to('.curtain__panel', { scaleY: 0, transformOrigin: 'top', duration: 0.6, ease: 'power4.inOut', stagger: 0.06 }, '+=0.05');
  tl.add(() => { pre.classList.add('done'); pre.style.display = 'none'; if (lenis) lenis.start(); });
}

/* ---------- Page transition: curtain wipe between pages ---------- */
function initPageTransitions() {
  if (REDUCED || !window.gsap) return;
  const panels = document.querySelectorAll('.curtain__panel');
  if (!panels.length) return;

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link) return;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:')
      || link.target === '_blank' || link.hasAttribute('download')) return;
    if (!href.endsWith('.html') && href !== 'index.html') return;

    e.preventDefault();
    const tl = gsap.timeline({
      onComplete: () => { window.location.href = href; }
    });
    tl.to(panels, { scaleY: 1, transformOrigin: 'bottom', duration: 0.5, ease: 'power4.inOut', stagger: 0.05 });
  });

  // Reveal in on load (handled by preloader on index; here for case pages)
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) gsap.set(panels, { scaleY: 0 });
  });
}

/* ---------- Footer: live Singapore time + copy email ---------- */
function initFooter() {
  const clock = document.querySelector('.footer__clock');
  if (clock) {
    const tick = () => {
      const t = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      }).format(new Date());
      clock.textContent = `SGT ${t}`;
    };
    tick();
    setInterval(tick, 1000);
  }

  const email = document.querySelector('.footer__email');
  if (email) {
    email.addEventListener('click', (e) => {
      const addr = email.dataset.email;
      if (!addr) return;
      e.preventDefault();
      navigator.clipboard && navigator.clipboard.writeText(addr).then(() => {
        const note = email.querySelector('.copied');
        if (note) {
          note.classList.add('show');
          setTimeout(() => note.classList.remove('show'), 1600);
        }
      });
    });
  }
}

/* ---------- Case-study case-hero image parallax (light, via GSAP) ---------- */
function boot() {
  initLenis();
  initCursor();
  initMagnetic();
  initNav();
  initProgress();
  initAnchors();
  initFooter();
  initPageTransitions();

  // Animations module hooks in after preloader reveals
  const start = () => { if (window.initAnimations) window.initAnimations(); };
  initPreloader(start);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
