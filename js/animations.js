/* =============================================================
   animations.js — GSAP + ScrollTrigger motion system
   Each block is scoped and guarded for reduced motion.
   ============================================================= */

(function () {
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOUCH = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  // Fallback: if GSAP missing or reduced motion, just show everything.
  function fallbackReveal() {
    document.querySelectorAll('.reveal-up').forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    document.querySelectorAll('.hero__headline .line > span, .case-hero__title .line > span')
      .forEach((el) => { el.style.transform = 'none'; });
    document.querySelectorAll('.about__big .w').forEach((el) => { el.style.opacity = '1'; });
  }

  /* ---- Lanyard: pendulum swing + drag + flip ----
     The swing group rotates about its top origin like a pendulum.
     Idle: tiny eased sway. Drag: angle follows pointer, released -> spring to 0.
     Cord SVG path is redrawn each frame to meet the badge. */
  function initLanyard() {
    const lanyard = document.getElementById('lanyard');
    const swing = document.getElementById('lanyardSwing');
    const badge = document.getElementById('badge');
    const cordPath = document.querySelector('.lanyard__cord-path');
    if (!lanyard || !swing || !badge) return;

    // Flip: click/tap the card, keyboard-activatable
    let dragMoved = false;
    const doFlip = () => {
      const flipped = badge.classList.toggle('flipped');
      badge.setAttribute('aria-pressed', flipped ? 'true' : 'false');
    };
    badge.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;         // let links navigate, don't flip
      if (dragMoved) { dragMoved = false; return; } // ignore click that ended a drag
      doFlip();
    });
    badge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doFlip(); }
    });
    // Links on the back shouldn't bubble to the flip handler
    badge.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));

    // Explicit hint: wording depends on input type; hide it once they've used the badge
    const hint = document.getElementById('lanyardHint');
    const verb = hint && hint.querySelector('.hint-verb');
    if (verb && TOUCH) verb.textContent = 'Tap';
    if (hint && REDUCED) { const d = hint.querySelector('.hint-drag'); if (d) d.remove(); }
    const showHint = () => hint && !hint.classList.contains('used') && hint.classList.add('show');
    const retireHint = () => hint && hint.classList.add('used');
    badge.addEventListener('click', () => { if (!dragMoved) retireHint(); });
    badge.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') retireHint(); });

    if (REDUCED) { showHint(); return; } // static badge, flip still works

    // Physics state (degrees) — starts tilted so it swings in from the side after dropping
    let angle = 30, vel = 0, target = null, dragging = false;
    let pointerStartX = 0, startAngle = 0;

    // Drop-in state (px): badge waits above, then falls with gravity and bounces on the cord
    const DROP_DELAY = 650;
    let dropY = -440, dropV = 0, dropping = true;
    const dropAt = performance.now() + DROP_DELAY;
    swing.style.opacity = '0';
    swing.style.transition = 'opacity 0.25s linear';

    // Cache layout reads; re-measure only on resize
    let laneW = lanyard.getBoundingClientRect().width;
    window.addEventListener('resize', () => { laneW = lanyard.getBoundingClientRect().width; });

    // Draw cord from anchor top to the swing's clip, following rotation and drop
    function drawCord() {
      if (!cordPath) return;
      const topX = laneW / 2;              // anchor x within lanyard
      const topY = 8;                      // anchor y
      const endY = 126 + dropY;            // where the swing clip sits (moves during drop)
      if (endY <= topY + 4) { cordPath.setAttribute('d', ''); return; } // still above the anchor
      const sway = Math.sin(angle * Math.PI / 180) * 118;
      const endX = topX + sway;
      const ctrlX = topX + sway * 0.4;
      const ctrlY = (topY + endY) / 2;
      cordPath.setAttribute('d', `M${topX} ${topY} Q${ctrlX} ${ctrlY} ${endX} ${endY}`);
    }

    // Pointer drag
    badge.addEventListener('pointerdown', (e) => {
      dragging = true; dragMoved = false;
      badge.classList.add('dragging');
      pointerStartX = e.clientX;
      startAngle = angle;
      badge.setPointerCapture && badge.setPointerCapture(e.pointerId);
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - pointerStartX;
      if (Math.abs(dx) > 4) { dragMoved = true; retireHint(); }
      // map horizontal drag to an angle, clamped
      target = Math.max(-42, Math.min(42, startAngle + dx * 0.22));
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      badge.classList.remove('dragging');
      target = null; // release -> spring back toward 0
    });

    let t0 = performance.now();

    function tick(now) {
      const dt = Math.min(2, (now - t0) / 16.67); t0 = now;

      // 1) drop-in: hidden until DROP_DELAY, then gravity fall + damped bounces
      let live = true;
      if (dropping) {
        if (now < dropAt) {
          live = false;
        } else {
          if (swing.style.opacity === '0') swing.style.opacity = '1';
          dropV += 1.6 * dt;
          dropY += dropV * dt;
          if (dropY >= 0) {
            dropY = 0;
            if (dropV > 2.5) {
              dropV *= -0.3;   // cord goes taut: bounce back up a little
              vel -= 0.35;     // and kick the swing
            } else {
              dropV = 0; dropping = false;
              setTimeout(showHint, 350);
            }
          }
        }
      }

      // 2) swing: drag target, or spring pendulum back to rest with a faint idle breeze
      if (live) {
        if (dragging && target !== null) {
          angle += (target - angle) * 0.25 * dt;
          vel = 0;
        } else {
          const breeze = Math.sin(now / 1400) * 0.25;
          const force = (-angle + breeze) * 0.012;
          vel += force * dt;
          vel *= Math.pow(0.94, dt);
          angle += vel * dt * 6;
        }
      }

      swing.style.transform = `translate3d(0, ${dropY.toFixed(1)}px, 0) rotate(${angle.toFixed(3)}deg)`;
      drawCord();
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    drawCord();
  }

  // Split headline into per-letter spans (for mouse proximity)
  function splitHeadlineChars() {
    document.querySelectorAll('.hero__headline .line > span').forEach((span) => {
      const walk = (node) => {
        Array.from(node.childNodes).forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split('').forEach((c) => {
              const s = document.createElement('span');
              s.className = 'char';
              s.style.display = 'inline-block';
              s.textContent = c === ' ' ? '\u00A0' : c;
              frag.appendChild(s);
            });
            node.replaceChild(frag, n);
          } else if (n.nodeType === 1) {
            walk(n);
          }
        });
      };
      walk(span);
    });
  }

  // Split about text into word spans (for scrub opacity)
  function splitAboutWords() {
    const el = document.getElementById('aboutText');
    if (!el) return;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((p) => {
            if (/^\s+$/.test(p) || p === '') { frag.appendChild(document.createTextNode(p)); return; }
            const s = document.createElement('span');
            s.className = 'w';
            s.textContent = p;
            frag.appendChild(s);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1) {
          // keep inline accent spans but still split their text as words
          n.classList && n.classList.add('w');
        }
      });
    };
    walk(el);
  }

  window.initAnimations = function initAnimations() {
    if (REDUCED || typeof gsap === 'undefined') { fallbackReveal(); initLanyard(); return; }

    gsap.registerPlugin(ScrollTrigger);
    splitHeadlineChars();
    splitAboutWords();
    const triggers = [];
    const mk = (cfg) => { const t = ScrollTrigger.create(cfg); triggers.push(t); return t; };

    /* ---- HERO: masked line slide-ups ---- */
    const heroLines = document.querySelectorAll('.hero__headline .line > span');
    if (heroLines.length) {
      gsap.set(heroLines, { yPercent: 115 });
      gsap.to(heroLines, { yPercent: 0, duration: 1.1, ease: 'power4.out', stagger: 0.09, delay: 0.1 });
    }
    // Case-hero title lines
    const caseLines = document.querySelectorAll('.case-hero__title .line > span');
    if (caseLines.length) {
      gsap.set(caseLines, { yPercent: 115 });
      gsap.to(caseLines, { yPercent: 0, duration: 1, ease: 'power4.out', stagger: 0.08, delay: 0.1 });
    }

    /* ---- Hero intro + cta stagger ---- */
    gsap.utils.toArray('.hero__fade').forEach((el, i) => {
      gsap.from(el, { opacity: 0, y: 30, duration: 0.9, ease: 'power3.out', delay: 0.5 + i * 0.1 });
    });

    /* ---- Lanyard: entrance drop + swing physics + flip ---- */
    initLanyard();

    /* ---- Headline letters react to mouse proximity ---- */
    const letters = Array.from(document.querySelectorAll('.hero__headline .char'));
    if (letters.length && !TOUCH) {
      // Cache letter centers to avoid per-frame layout reads (recompute on resize/scroll)
      let centers = [];
      const measure = () => {
        centers = letters.map((ch) => {
          const r = ch.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
      };
      const cur = letters.map(() => 0);
      let mx = -9999, my = -9999, running = false;
      measure();
      window.addEventListener('resize', measure);
      // Re-measure lazily after scrolling settles rather than every scroll tick
      let measureTimer = null;
      window.addEventListener('scroll', () => {
        if (measureTimer) clearTimeout(measureTimer);
        measureTimer = setTimeout(measure, 120);
      }, { passive: true });
      window.addEventListener('mousemove', (e) => {
        mx = e.clientX; my = e.clientY;
        if (!running) { running = true; requestAnimationFrame(apply); }
      }, { passive: true });
      function apply() {
        running = false;
        let moved = false;
        for (let i = 0; i < letters.length; i++) {
          const c = centers[i];
          const dx = mx - c.x, dy = my - c.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const target = dist < 220 ? -(1 - dist / 220) * 10 : 0;
          // smooth toward target, write transform directly (no per-letter tween spawn)
          const next = cur[i] + (target - cur[i]) * 0.2;
          if (Math.abs(next - cur[i]) > 0.05) {
            cur[i] = next;
            letters[i].style.transform = `translate3d(0, ${next.toFixed(2)}px, 0)`;
            moved = true;
          }
        }
        if (moved) { running = true; requestAnimationFrame(apply); }
      }
    }

    /* ---- Ticker: velocity-driven marquee ---- */
    document.querySelectorAll('.ticker__track').forEach((track) => {
      const dir = track.dataset.dir === 'rtl' ? 1 : -1;
      let base = 0.6 * dir;
      const half = track.scrollWidth / 2;
      let x = 0;
      function loop() {
        x += base;
        if (x <= -half) x += half;
        if (x > 0) x -= half;
        track.style.transform = `translate3d(${x}px, 0, 0)`;
        requestAnimationFrame(loop);
      }
      loop();
      // velocity influence
      mk({
        trigger: track, start: 'top bottom', end: 'bottom top',
        onUpdate: (self) => { base = (0.6 + Math.abs(self.getVelocity()) / 1200) * dir; }
      });
    });

    /* ---- ABOUT: word-by-word opacity scrub ---- */
    const aboutBig = document.querySelector('.about__big');
    if (aboutBig) {
      const words = aboutBig.querySelectorAll('.w');
      gsap.to(words, {
        opacity: 1, stagger: 0.5, ease: 'none',
        scrollTrigger: { trigger: aboutBig, start: 'top 75%', end: 'bottom 55%', scrub: true }
      });
    }

    /* ---- STATS: odometer count-up ---- */
    document.querySelectorAll('.stat__num[data-count]').forEach((el) => {
      const target = parseFloat(el.dataset.count);
      const decimals = (el.dataset.count.split('.')[1] || '').length;
      const valEl = el.querySelector('.val') || el;
      const obj = { v: 0 };
      mk({
        trigger: el, start: 'top 85%', once: true,
        onEnter: () => gsap.to(obj, {
          v: target, duration: 1.8, ease: 'power2.out',
          onUpdate: () => { valEl.textContent = obj.v.toFixed(decimals); }
        })
      });
    });

    /* ---- Generic reveal-up elements ---- */
    gsap.utils.toArray('.reveal-up').forEach((el) => {
      gsap.to(el, {
        opacity: 1, y: 0, duration: 0.9, ease: 'power4.out',
        scrollTrigger: { trigger: el, start: 'top 88%' }
      });
    });

    /* ---- EXPERIENCE: draw line + pop nodes ---- */
    const line = document.querySelector('.timeline__line');
    if (line) {
      const len = line.getTotalLength ? line.getTotalLength() : 1000;
      gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
      gsap.to(line, {
        strokeDashoffset: 0, ease: 'none',
        scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 80%', scrub: true }
      });
    }
    gsap.utils.toArray('.exp').forEach((exp, i) => {
      const node = exp.querySelector('.exp__node');
      gsap.to(node, { scale: 1, duration: 0.5, ease: 'back.out(2)', scrollTrigger: { trigger: exp, start: 'top 75%' } });
      gsap.from(exp.querySelector('.exp__body'), {
        x: i % 2 ? 40 : -40, opacity: 0, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: exp, start: 'top 78%' }
      });
    });

    /* ---- PROJECTS: evolution timeline ----
       Spine fills with scroll (scaleY scrub). Each project then plays once:
       node pops, numeral rises, card slides in from its side, image wipes in
       via clip-path, tags stagger. All transform/opacity/clip-path. */
    const evo = document.querySelector('.evo');
    if (evo) {
      const fill = evo.querySelector('.evo__fill');
      if (fill) {
        gsap.to(fill, {
          scaleY: 1, ease: 'none',
          scrollTrigger: { trigger: evo, start: 'top 65%', end: 'bottom 65%', scrub: 0.4 }
        });
      }
      const narrow = window.innerWidth <= 820;
      gsap.utils.toArray('.evo__item').forEach((item, i) => {
        const card = item.querySelector('.evo__card, .evo__next');
        const media = item.querySelector('.evo__media');
        const fromSide = narrow ? 0 : (i % 2 === 0 ? 60 : -60); // odd rows sit right of the spine
        const tl = gsap.timeline({
          defaults: { ease: 'power4.out' },
          scrollTrigger: { trigger: item, start: 'top 70%', once: true }
        });
        tl.to(item.querySelector('.evo__node'), { scale: 1, duration: 0.5, ease: 'back.out(2.2)' }, 0)
          .from(item.querySelector('.evo__num'), { yPercent: 40, opacity: 0, duration: 0.9 }, 0.05)
          .from(item.querySelectorAll('.evo__date, .evo__chapter'), { y: 16, opacity: 0, duration: 0.7, stagger: 0.08 }, 0.1)
          .from(card, { x: fromSide, y: narrow ? 40 : 0, opacity: 0, duration: 1, clearProps: 'transform,opacity' }, 0.1);
        if (media) {
          tl.fromTo(media, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 1.1, ease: 'expo.inOut', clearProps: 'clipPath' }, 0.2);
        }
        const tags = item.querySelectorAll('.tag');
        if (tags.length) tl.from(tags, { y: 12, opacity: 0, duration: 0.5, stagger: 0.05, ease: 'power3.out' }, 0.6);
      });
    }

    /* ---- SKILLS: opposing marquee rows ---- */
    document.querySelectorAll('.srow__track').forEach((track) => {
      const dir = track.dataset.dir === 'rtl' ? 1 : -1;
      const half = track.scrollWidth / 2;
      const dur = Math.max(18, half / 55);
      const from = dir === -1 ? 0 : -half;
      const to = dir === -1 ? -half : 0;
      gsap.fromTo(track, { x: from }, { x: to, duration: dur, ease: 'none', repeat: -1 });
    });

    /* ---- CASE: hero media parallax + gallery reveals ---- */
    const caseMedia = document.querySelector('.case-hero__media img');
    if (caseMedia) {
      gsap.fromTo(caseMedia.parentElement, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1.1, ease: 'power4.out', delay: 0.3 });
      gsap.fromTo(caseMedia, { yPercent: -6 }, {
        yPercent: 6, ease: 'none', force3D: true,
        scrollTrigger: { trigger: caseMedia, start: 'top bottom', end: 'bottom top', scrub: 0.5 }
      });
    }
    gsap.utils.toArray('.gallery figure').forEach((fig, i) => {
      gsap.fromTo(fig, { clipPath: 'inset(100% 0 0 0)' }, {
        clipPath: 'inset(0% 0 0 0)', duration: 0.9, ease: 'power4.out',
        scrollTrigger: { trigger: fig, start: 'top 85%' }, delay: (i % 3) * 0.08
      });
    });

    ScrollTrigger.refresh();
    window.__scrollTriggers = triggers;
  };

  /* ---- PROJECTS: list view floating image follow ---- */
  window.initProjectList = function initProjectList() {
    if (TOUCH || typeof gsap === 'undefined') return;
    const float = document.querySelector('.plist__float');
    const rows = document.querySelectorAll('.plist__row');
    if (!float || !rows.length) return;
    const img = float.querySelector('img');
    let mx = 0, my = 0, fx = 0, fy = 0, active = false;

    rows.forEach((row) => {
      row.addEventListener('mouseenter', () => {
        active = true;
        if (img && row.dataset.img) img.src = row.dataset.img;
        float.classList.add('show');
      });
      row.addEventListener('mouseleave', () => { active = false; float.classList.remove('show'); });
    });
    window.addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
    function follow() {
      fx += (mx - fx) * 0.12;
      fy += (my - fy) * 0.12;
      if (active) float.style.transform = `translate(${fx}px, ${fy}px) translate(-50%, -50%) scale(1)`;
      requestAnimationFrame(follow);
    }
    follow();
  };

  /* ---- PROJECTS: timeline / index toggle ---- */
  window.initProjectToggle = function initProjectToggle() {
    const btns = document.querySelectorAll('.view-toggle button');
    const timeline = document.querySelector('.evo');
    const list = document.querySelector('.plist');
    if (!btns.length || !timeline || !list) return;
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        btns.forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        const showList = btn.dataset.view === 'list';
        timeline.classList.toggle('hidden', showList);
        list.classList.toggle('active', showList);
        if (window.ScrollTrigger) ScrollTrigger.refresh();
      });
    });
  };

  // Init list helpers immediately (independent of preloader)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { window.initProjectList(); window.initProjectToggle(); });
  } else {
    window.initProjectList(); window.initProjectToggle();
  }
})();
