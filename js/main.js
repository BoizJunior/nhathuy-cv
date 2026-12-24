(() => {
  'use strict';

  /* =========================================================================
     EXACT 5 STATIC-HERO GATES (Character-for-character match with styles.css)
     ========================================================================= */
  const GATES = [
    '(max-width: 720px)',
    '(orientation: portrait) and (max-width: 1024px)',
    '(orientation: portrait) and (pointer: coarse)',
    '(orientation: landscape) and (pointer: coarse) and (max-height: 560px)',
    '(prefers-reduced-motion: reduce)'
  ];

  const MQLS = GATES.map((q) => window.matchMedia(q));
  const REDUCED_MQL = MQLS[4];

  /* =========================================================================
     DOM REFERENCES
     ========================================================================= */
  const header = document.getElementById('site-header');
  const navLinksGroup = document.getElementById('nav-links-group');
  const navBasilBadge = document.getElementById('nav-basil-badge');
  const menuToggle = document.getElementById('menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));

  const storyTrack = document.getElementById('top');
  const storyStage = document.getElementById('story-stage');
  const staticHeroTop = document.querySelector('.static-hero-top');
  const creamCurtain = document.getElementById('cream-curtain');

  const foodAct1 = document.getElementById('food-act1-wrap');
  const foodAct1Peel = document.getElementById('food-act1-peel');
  const foodAct1Slice = document.getElementById('food-act1-slice');
  const foodAct2 = document.getElementById('food-act2-ballet');
  const foodAct3 = document.getElementById('food-act3-wrap');
  const foodAct3LockedSlice = document.getElementById('food-act3-locked-slice');
  const plateShadow = document.getElementById('plate-shadow');

  const layerEls = {
    crust: document.getElementById('layer-crust'),
    sauce: document.getElementById('layer-sauce'),
    cheese: document.getElementById('layer-cheese'),
    pepperoni: document.getElementById('layer-pepperoni'),
    basil: document.getElementById('layer-basil')
  };

  const act2HeadingWrap = document.getElementById('act2-heading-wrap');
  const rightDotsWrap = document.getElementById('stage-dots-right');
  const bottomDotsWrap = document.getElementById('stage-dots-bottom');
  const rightDots = Array.from(document.querySelectorAll('.stage-dot'));
  const bottomPills = Array.from(document.querySelectorAll('.bottom-pill'));

  const videoEl = document.getElementById('story-video');
  const chromaCanvas = document.getElementById('chroma-canvas');
  const loadRingFill = document.querySelector('#video-load-ring .ring-progress');

  const calloutGroups = Array.from(document.querySelectorAll('.callout-group')).map((g) => {
    const pathEl = g.querySelector('.callout-path');
    const dotEl = g.querySelector('.callout-dot');
    const textEl = g.querySelector('.callout-text');
    let len = 260;
    try {
      if (pathEl && typeof pathEl.getTotalLength === 'function') {
        len = Math.ceil(pathEl.getTotalLength());
      }
    } catch (_) {
      len = 260;
    }
    if (pathEl) {
      pathEl.style.strokeDasharray = String(len);
      pathEl.style.strokeDashoffset = String(len);
      pathEl.style.opacity = '0';
    }
    return {
      order: Number(g.dataset.order || 0),
      pathEl,
      dotEl,
      textEl,
      len,
      lastT: -1
    };
  });

  const bands = Array.from(document.querySelectorAll('.band')).map((el, idx) => ({
    el,
    idx,
    a: Number(el.dataset.start || 0),
    b: Number(el.dataset.end || 1),
    ramp: Number(el.dataset.ramp || 0.03),
    op: -1,
    k: -1,
    visible: null,
    interactive: null
  }));

  /* =========================================================================
     MATH HELPERS
     ========================================================================= */
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smoothstep = (p, e0, e1) => {
    if (e1 <= e0) return p >= e1 ? 1 : 0;
    const t = clamp((p - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  /* =========================================================================
     SCRUB STATE & DELTA-GATED CACHE
     ========================================================================= */
  let scrubOn = false;
  let heroOnScreen = true;
  let targetProgress = 0;
  let shownProgress = 0;
  let rafId = null;
  let lastTick = 0;

  let loadK = 0;
  let loadRafId = null;
  let loadStartAt = 0;

  let lastTheme = '';
  let lastBalletHeader = null;
  let lastBelowFold = null;
  let lastScrolledTerracotta = null;
  let lastBottomDotsCream = null;
  let lastRightDotsCream = null;
  let lastActiveAct = -1;
  let lastVisualProgress = -1;
  let reducedPinned = false;

  // Optional Google Flow (Veo) Video Scrub + WebGL Chroma-Blue Keyer State
  let veoInitDone = false;
  let veoReady = false;
  let seekBusy = false;
  let seekGuardTimer = null;
  let pendingSeekTime = null;
  let chromaRenderer = null;

  /* =========================================================================
     HERO SCROLL PROGRESS (0..1 through pinned 460vh track)
     ========================================================================= */
  function heroProgress() {
    if (!storyTrack) return 0;
    const rect = storyTrack.getBoundingClientRect();
    const scrollable = storyTrack.offsetHeight - window.innerHeight;
    if (scrollable <= 0) return 0;
    return clamp(-rect.top / scrollable, 0, 1);
  }

  /* =========================================================================
     BAND 1 INITIAL LOAD RAMP (max(scrollK, loadK))
     ========================================================================= */
  function startBand1LoadRamp() {
    if (loadK >= 1 || REDUCED_MQL.matches) {
      loadK = 1;
      updateCaptions(shownProgress);
      return;
    }
    if (loadRafId !== null) return;
    loadStartAt = performance.now();
    const duration = 680;
    const step = (now) => {
      const t = clamp((now - loadStartAt) / duration, 0, 1);
      loadK = easeOutCubic(t);
      updateCaptions(shownProgress);
      if (t < 1 && scrubOn) {
        loadRafId = requestAnimationFrame(step);
      } else {
        loadK = 1;
        loadRafId = null;
        updateCaptions(shownProgress);
      }
    };
    loadRafId = requestAnimationFrame(step);
    // Safety fallback if first-paint rAF is throttled in headless/background tabs
    setTimeout(() => {
      if (loadK < 1 && scrubOn) {
        loadK = 1;
        if (loadRafId !== null) {
          cancelAnimationFrame(loadRafId);
          loadRafId = null;
        }
        updateCaptions(shownProgress);
      }
    }, duration + 180);
  }

  /* =========================================================================
     ADAPTIVE HEADER & PROGRESS DOTS (Delta-gated DOM writes)
     ========================================================================= */
  function updateHeaderAndIndicators(p, wipeT = 0) {
    const rect = storyTrack ? storyTrack.getBoundingClientRect() : null;
    const headerH = header ? Math.max(64, header.offsetHeight) : 72;

    let isBelow;
    let isCream;
    let isScrolledTerracotta = false;

    if (!scrubOn) {
      const topRect = staticHeroTop ? staticHeroTop.getBoundingClientRect() : null;
      isCream = topRect ? topRect.bottom <= headerH : (window.scrollY > 420);
      isBelow = isCream;
      isScrolledTerracotta = !isCream && window.scrollY > 24;
    } else {
      isBelow = rect ? rect.bottom <= Math.max(headerH + 36, 116) : false;
      isCream = p >= 0.29 || isBelow;
    }

    const desiredTheme = isCream ? 'cream' : 'terracotta';
    const desiredBalletHeader = scrubOn && p >= 0.30 && !isBelow;

    if (header && desiredTheme !== lastTheme) {
      lastTheme = desiredTheme;
      header.dataset.theme = desiredTheme;
      if (navBasilBadge) navBasilBadge.inert = !isCream;
    }
    if (header && desiredBalletHeader !== lastBalletHeader) {
      lastBalletHeader = desiredBalletHeader;
      header.classList.toggle('is-ballet-header', desiredBalletHeader);
      if (navLinksGroup) navLinksGroup.inert = desiredBalletHeader;
    }
    if (header && isBelow !== lastBelowFold) {
      lastBelowFold = isBelow;
      header.classList.toggle('is-below-fold', isBelow);
    }
    if (header && isScrolledTerracotta !== lastScrolledTerracotta) {
      lastScrolledTerracotta = isScrolledTerracotta;
      header.classList.toggle('is-scrolled-terracotta', isScrolledTerracotta);
    }

    // Switch bottom pills & right dots to espresso ink the moment the cream curtain passes behind them
    // Hide stage progress pills cleanly once the sticky hero scrolls into the below-fold header zone
    const bottomDotsCream = isCream || wipeT >= 0.06;
    if (bottomDotsWrap && bottomDotsCream !== lastBottomDotsCream) {
      lastBottomDotsCream = bottomDotsCream;
      bottomDotsWrap.classList.toggle('is-cream', bottomDotsCream);
    }
    if (bottomDotsWrap) {
      bottomDotsWrap.classList.toggle('is-hidden-below', Boolean(isBelow));
    }
    const rightDotsCream = isCream || wipeT >= 0.45;
    if (rightDotsWrap && rightDotsCream !== lastRightDotsCream) {
      lastRightDotsCream = rightDotsCream;
      rightDotsWrap.classList.toggle('is-cream', rightDotsCream);
    }

    const activeAct = p < 0.31 ? 0 : p < 0.71 ? 1 : 2;
    if (activeAct !== lastActiveAct) {
      lastActiveAct = activeAct;
      rightDots.forEach((dot, i) => {
        const active = i === activeAct;
        dot.classList.toggle('is-active', active);
        if (active) dot.setAttribute('aria-current', 'step');
        else dot.removeAttribute('aria-current');
      });
      bottomPills.forEach((pill, i) => {
        pill.classList.toggle('is-active', i === activeAct);
      });
    }
  }

  /* =========================================================================
     UPDATE BANDS & SVG SELF-DRAWING CALLOUTS (Delta-gated)
     ========================================================================= */
  function updateCaptions(p) {
    for (const band of bands) {
      const f = Math.min(0.024, (band.b - band.a) / 3);
      let op;
      if (band.idx === 0) {
        // First band skips ease-in so hero opens settled, and fades out before scrolling into fixed header
        op = 1 - smoothstep(p, 0.20, 0.27);
      } else if (band.idx === bands.length - 1) {
        // Final band skips ease-out so page settles cleanly
        op = smoothstep(p, band.a, band.a + f);
      } else {
        op = smoothstep(p, band.a, band.a + f) * (1 - smoothstep(p, band.b - f, band.b));
      }

      const rawK = clamp((p - band.a) / (band.ramp || Math.min(0.03, (band.b - band.a) * 0.35)), 0, 1);
      const k = band.idx === 0 ? Math.max(rawK, loadK) : rawK;

      if (Math.abs(op - band.op) > 0.005) {
        band.op = op;
        band.el.style.opacity = op.toFixed(3);
        const shouldBeVisible = op > 0.005;
        if (shouldBeVisible !== band.visible) {
          band.visible = shouldBeVisible;
          band.el.classList.toggle('is-visible', shouldBeVisible);
        }
        const shouldBeInteractive = op > 0.45;
        if (shouldBeInteractive !== band.interactive) {
          band.interactive = shouldBeInteractive;
          band.el.classList.toggle('is-interactive', shouldBeInteractive);
          band.el.inert = !shouldBeInteractive;
        }
      }

      if (Math.abs(k - band.k) > 0.008) {
        band.k = k;
        band.el.style.setProperty('--k', k.toFixed(3));
      }
    }

    // Act 02 Top-left heading ("MỘT CHÚT TỪ MỖI TẦNG VỊ.") fades gently as callouts take spotlight
    if (act2HeadingWrap) {
      const headIn = smoothstep(p, 0.30, 0.36);
      const headOut = 1 - smoothstep(p, 0.44, 0.51);
      const headOp = headIn * headOut;
      act2HeadingWrap.style.opacity = headOp.toFixed(3);
      act2HeadingWrap.style.transform = `translate3d(0, ${((1 - headIn) * 24).toFixed(1)}px, 0)`;
    }

    // Act 02 Six Precision SVG Leader-Line Callouts (staggered draw-in -> long plateau -> smooth retract)
    const calloutIn = smoothstep(p, 0.38, 0.50);
    const calloutOut = 1 - smoothstep(p, 0.62, 0.68);
    for (const c of calloutGroups) {
      const stagger = c.order * 0.09;
      const drawT = clamp((calloutIn - stagger) / Math.max(0.25, 1 - stagger), 0, 1) * calloutOut;
      if (Math.abs(drawT - c.lastT) > 0.008) {
        c.lastT = drawT;
        const eased = easeOutCubic(drawT);
        if (c.pathEl) {
          c.pathEl.style.strokeDashoffset = (c.len * (1 - eased)).toFixed(1);
          c.pathEl.style.opacity = eased <= 0.005 ? '0' : (0.78 * clamp(eased * 6, 0, 1)).toFixed(3);
        }
        if (c.dotEl) {
          c.dotEl.style.opacity = clamp(eased * 1.4, 0, 1).toFixed(3);
        }
        if (c.textEl) {
          const textOp = clamp((eased - 0.32) / 0.68, 0, 1);
          c.textEl.style.opacity = textOp.toFixed(3);
        }
      }
    }
  }

  /* =========================================================================
     3-ACT FLOATING PHOTOGRAPHIC CHOREOGRAPHY (Terracotta -> Ballet -> Plate)
     ========================================================================= */
  function updateStageVisuals(p, force = false) {
    const wipeT = smoothstep(p, 0.19, 0.33);
    if (!force && Math.abs(p - lastVisualProgress) < 0.0004) {
      // Progress stays clamped at 1.0 while the sticky stage unpins into #thuc-don;
      // always let delta-gated header & indicator checks react to rect.bottom changes.
      updateHeaderAndIndicators(p, wipeT);
      return;
    }
    lastVisualProgress = p;

    // 1. Cream Curtain Wipe (0.19 -> 0.33) + Band 1 scrolls UP locked 1:1 with Terracotta surface
    // so Band 1 cream text never collides with the rising cream curtain (only the floating pizza crosses the seam!)
    if (creamCurtain) {
      const yPct = ((1 - wipeT) * 100).toFixed(2);
      creamCurtain.style.transform = `translate3d(0, ${yPct}%, 0)`;
    }
    if (bands[0]) {
      bands[0].el.style.transform = `translate3d(0, ${(-wipeT * 100).toFixed(2)}%, 0)`;
    }

    // 2. Act 01 Separation: Wooden peel pulls UP-RIGHT & exits while ONLY the pizza slice drops DOWN toward center
    if (foodAct1) {
      const wrapFade = 1 - smoothstep(p, 0.28, 0.36);
      foodAct1.style.opacity = wrapFade.toFixed(3);
      foodAct1.style.transform = 'translate3d(0, -50%, 0)';
    }
    if (foodAct1Peel) {
      const peelT = smoothstep(p, 0.02, 0.22);
      const peelFade = 1 - smoothstep(p, 0.13, 0.23);
      const px = (peelT * 16).toFixed(2);
      const py = (-peelT * 18).toFixed(2);
      const prot = (peelT * 9).toFixed(2);
      foodAct1Peel.style.opacity = peelFade.toFixed(3);
      foodAct1Peel.style.transform = `translate3d(${px}vw, ${py}vh, 0) rotate(${prot}deg)`;
    }
    if (foodAct1Slice) {
      const sliceT = smoothstep(p, 0.04, 0.33);
      const sliceFade = 1 - smoothstep(p, 0.27, 0.35);
      const sx = (-sliceT * 21).toFixed(2);
      const sy = (sliceT * 18).toFixed(2);
      const srot = (-sliceT * 12).toFixed(2);
      const ssc = (1 - sliceT * 0.14).toFixed(3);
      foodAct1Slice.style.opacity = sliceFade.toFixed(3);
      foodAct1Slice.style.transform = `translate3d(${sx}vw, ${sy}vh, 0) rotate(${srot}deg) scale(${ssc})`;
    }

    // 3. Act 02 -> Act 03: Five Exploded Studio Layers stay visible and physically land onto the empty stoneware plate!
    const balletOp = smoothstep(p, 0.26, 0.36);
    const explodeUp = smoothstep(p, 0.27, 0.42);
    const orbitPhase = (p - 0.36) * Math.PI * 2.2;
    // Exact geometric match with .callout-svg (1200x720 = 5:3 inside min(94vw,1200px) x min(84dvh,720px))
    const svgRenderW = Math.min(window.innerWidth * 0.94, 1200, window.innerHeight * 0.84 * (1200 / 720));
    const svgScale = clamp(svgRenderW / 1200, 0.42, 1.0);
    // Exact Y offset between .food-act3-wrap (top: 56%) and .ballet-layer (top: 52%)
    const plateOffsetY = window.innerHeight * 0.04;

    const lockIn = smoothstep(p, 0.85, 0.93);
    const balletFuseOut = 1 - smoothstep(p, 0.87, 0.94);

    if (foodAct2) {
      foodAct2.style.opacity = (balletOp * balletFuseOut).toFixed(3);
      foodAct2.style.transform = `translate3d(0, 0, 0) scale(${(0.88 + balletOp * 0.12).toFixed(3)})`;
      const overallLanded = easeOutCubic(clamp((p - 0.76) / 0.16, 0, 1));
      foodAct2.style.setProperty('--landed', overallLanded.toFixed(3));
    }

    // Floating heights/rotations from SVG dots -> staggered gravity landing toward the true 6-o'clock wedge
    const layerConfig = [
      {
        el: layerEls.crust,
        y: 174, x: 0, rot: -1.4, amp: 3.5, phase: 3.8,
        landStart: 0.72, landEnd: 0.84,
        seatX: 6, seatY: 45, seatRot: -1.5, landSx: 0.86, landSy: 0.65
      },
      {
        el: layerEls.sauce,
        y: 86, x: -4, rot: 2.8, amp: 5.5, phase: 2.9,
        landStart: 0.74, landEnd: 0.86,
        seatX: 6, seatY: 34, seatRot: -1.5, landSx: 0.66, landSy: 0.47
      },
      {
        el: layerEls.cheese,
        y: -2, x: 3, rot: -2.2, amp: 4.5, phase: 2.0,
        landStart: 0.76, landEnd: 0.88,
        seatX: 6, seatY: 30, seatRot: -1.5, landSx: 0.54, landSy: 0.39
      },
      {
        el: layerEls.pepperoni,
        y: -90, x: -5, rot: 3.4, amp: 5.5, phase: 1.1,
        landStart: 0.78, landEnd: 0.89,
        seatX: 6, seatY: 30, seatRot: -1.5, landSx: 0.64, landSy: 0.46
      },
      {
        el: layerEls.basil,
        y: -178, x: 4, rot: -4.5, amp: 7, phase: 0.2,
        landStart: 0.80, landEnd: 0.90,
        seatX: 6, seatY: 25, seatRot: -1.5, landSx: 0.40, landSy: 0.30
      }
    ];

    let crustLandT = 0;
    for (const cfg of layerConfig) {
      if (!cfg.el) continue;
      const rawLand = clamp((p - cfg.landStart) / (cfg.landEnd - cfg.landStart), 0, 1);
      const landT = rawLand * rawLand * (3 - 2 * rawLand);
      if (cfg.el === layerEls.crust) crustLandT = landT;

      const breathFade = 1 - landT;
      const spread = explodeUp * breathFade;
      const breath = Math.sin(orbitPhase + cfg.phase) * cfg.amp * spread * svgScale;
      const floatY = cfg.y * spread * svgScale + breath;
      const floatX = cfg.x * spread * svgScale;
      const floatRot = cfg.rot * spread + Math.cos(orbitPhase + cfg.phase) * 1.4 * spread;

      const seatTargetX = (cfg.seatX || 0) * svgScale;
      const seatTargetY = plateOffsetY + cfg.seatY * svgScale;
      const ty = (floatY * (1 - landT) + seatTargetY * landT).toFixed(1);
      const tx = (floatX * (1 - landT) + seatTargetX * landT).toFixed(1);
      const rot = (floatRot * (1 - landT) + (cfg.seatRot || 0) * landT).toFixed(2);
      const sx = (1 + (cfg.landSx - 1) * landT).toFixed(3);
      const sy = (1 + (cfg.landSy - 1) * landT).toFixed(3);
      cfg.el.style.transform = `translate3d(calc(-50% + ${tx}px), calc(-50% + ${ty}px), 0) rotate(${rot}deg) scale(${sx}, ${sy})`;
    }

    // 4. Act 03 7/8 Pizza rises first (0.60 -> 0.71), then pixel-locked final slice drops into the V-gap (0.85 -> 0.93)
    if (foodAct3) {
      const plateIn = smoothstep(p, 0.60, 0.71);
      const plateSettle = easeOutCubic(clamp((p - 0.60) / 0.14, 0, 1));
      const plateRiseY = ((1 - plateSettle) * 68).toFixed(1);
      const plateScale = (0.91 + plateSettle * 0.09).toFixed(3);
      foodAct3.style.opacity = plateIn.toFixed(3);
      foodAct3.style.transform = `translate3d(-50%, calc(-50% + ${plateRiseY}px), 0) scale(${plateScale})`;

      if (foodAct3LockedSlice) {
        const lockDropY = ((1 - easeOutCubic(lockIn)) * -18).toFixed(1);
        foodAct3LockedSlice.style.opacity = lockIn.toFixed(3);
        foodAct3LockedSlice.style.transform = `translate3d(0, ${lockDropY}px, 0)`;
      }

      if (plateShadow) {
        plateShadow.style.opacity = (0.18 + plateSettle * 0.40 + Math.max(crustLandT, lockIn) * 0.34).toFixed(3);
        plateShadow.style.transform = `scale(${(0.84 + plateSettle * 0.12 + Math.max(crustLandT, lockIn) * 0.06).toFixed(3)})`;
      }
    }

    // 5. Optional Google Flow (Veo) Video Scrub Seek & Act-Aware Framing
    if (veoReady && videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      if (chromaCanvas) {
        const rightLaneT = 1 - smoothstep(p, 0.16, 0.34);
        const balletCompactT = smoothstep(p, 0.30, 0.42) * (1 - smoothstep(p, 0.66, 0.82));
        const plateSettleT = smoothstep(p, 0.76, 0.90);
        const vx = (rightLaneT * 19).toFixed(2);
        const vy = (plateSettleT * 4).toFixed(2);
        const vScale = (0.80 - balletCompactT * 0.24).toFixed(3);
        chromaCanvas.style.transform = `translate3d(${vx}vw, ${vy}dvh, 0) scale(${vScale})`;
      }
      requestVideoSeek(p * videoEl.duration);
    }

    updateCaptions(p);
    updateHeaderAndIndicators(p, wipeT);
  }

  /* =========================================================================
     DT-NORMALIZED LERP LOOP (Rests when converged or off-screen)
     ========================================================================= */
  function tick(now) {
    const dt = Math.min(100, now - (lastTick || now));
    lastTick = now;
    const k = 0.16;
    shownProgress += (targetProgress - shownProgress) * (1 - Math.pow(1 - k, dt / 16.667));

    if (Math.abs(targetProgress - shownProgress) < 0.0005) {
      shownProgress = targetProgress;
      rafId = null;
      lastTick = 0;
    } else {
      rafId = requestAnimationFrame(tick);
    }

    updateStageVisuals(shownProgress);
  }

  function onScroll() {
    if (!scrubOn) {
      updateHeaderAndIndicators(0);
      return;
    }
    targetProgress = heroProgress();
    if (heroOnScreen) {
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    } else {
      updateHeaderAndIndicators(targetProgress);
    }
  }

  /* =========================================================================
     OPTIONAL DROP-IN GOOGLE FLOW (VEO) VIDEO SCRUB + REAL-TIME CHROMA-BLUE KEYER
     Activates ONLY when #top[data-video-src] is set (or ?video=assets/pizza-scrub.mp4).
     Never issues a 404 request when no video is configured.
     ========================================================================= */
  function createChromaKeyRenderer(canvas, video) {
    const glOpts = { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true };
    const gl = canvas.getContext('webgl2', glOpts)
      || canvas.getContext('webgl', glOpts);

    if (gl) {
      const vsSrc = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        void main() {
          v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
          gl_Position = vec4(a_pos, 0.0, 1.0);
        }
      `;
      const fsSrc = `
        precision mediump float;
        uniform sampler2D u_tex;
        varying vec2 v_uv;
        void main() {
          vec4 c = texture2D(u_tex, v_uv);
          float maxRG = max(c.r, c.g);
          float blueExcess = c.b - maxRG;
          float alpha = 1.0 - smoothstep(0.05, 0.26, blueExcess);
          float spillT = smoothstep(-0.04, 0.14, blueExcess);
          float despillB = min(c.b, mix(c.r, c.g, 0.48) * 0.92);
          vec3 rgb = vec3(c.r, c.g, mix(c.b, despillB, spillT));
          gl_FragColor = vec4(rgb * alpha, alpha);
        }
      `;
      const compile = (type, src) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          gl.deleteShader(s);
          return null;
        }
        return s;
      };
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      const prog = vs && fs ? gl.createProgram() : null;
      if (prog) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
      }
      if (prog && gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        return () => {
          if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            gl.viewport(0, 0, canvas.width, canvas.height);
          }
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
      }
    }

    // 2D Canvas fallback
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    return () => {
      if (!ctx || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      ctx.drawImage(video, 0, 0);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = frame.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const excess = b - Math.max(r, g);
        if (excess > 78) {
          d[i + 3] = 0;
        } else if (excess > 16) {
          const t = (excess - 16) / 62;
          d[i + 3] = Math.round((1 - t * t * (3 - 2 * t)) * 255);
          d[i + 2] = Math.min(b, Math.round((r + g) * 0.46));
        }
      }
      ctx.putImageData(frame, 0, 0);
    };
  }

  function finishVideoSeek() {
    seekBusy = false;
    if (seekGuardTimer !== null) {
      clearTimeout(seekGuardTimer);
      seekGuardTimer = null;
    }
    if (chromaRenderer) chromaRenderer();
    if (pendingSeekTime !== null) {
      const next = pendingSeekTime;
      pendingSeekTime = null;
      requestVideoSeek(next);
    }
  }

  function requestVideoSeek(t) {
    if (!videoEl || !Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;
    const safeT = clamp(t, 0, Math.max(0, videoEl.duration - 0.04));
    // Guard against no-op seeks (setting currentTime to its current value never fires 'seeked')
    if (!seekBusy && Math.abs(videoEl.currentTime - safeT) < 0.001) {
      if (chromaRenderer) chromaRenderer();
      return;
    }
    if (seekBusy) {
      pendingSeekTime = safeT;
      return;
    }
    seekBusy = true;
    if (seekGuardTimer !== null) clearTimeout(seekGuardTimer);
    seekGuardTimer = setTimeout(() => {
      if (seekBusy) finishVideoSeek();
    }, 600);
    videoEl.currentTime = safeT;
  }

  function initOptionalVeoVideoOnce() {
    if (veoInitDone || !storyTrack || !videoEl || !chromaCanvas) return;
    const params = new URLSearchParams(window.location.search);
    const configuredSrc = params.get('video') || (storyTrack.dataset.videoSrc || '').trim();
    if (!configuredSrc || window.location.protocol === 'file:') return;

    veoInitDone = true;
    const totalFallbackBytes = Number(storyTrack.dataset.videoBytes || 14500000);
    storyStage.classList.add('veo-loading');

    videoEl.addEventListener('seeked', finishVideoSeek);

    videoEl.addEventListener('error', () => {
      seekBusy = false;
      if (seekGuardTimer !== null) {
        clearTimeout(seekGuardTimer);
        seekGuardTimer = null;
      }
      pendingSeekTime = null;
      veoReady = false;
      storyStage.classList.remove('veo-loading', 'veo-active');
    });

    (async () => {
      const ctrl = new AbortController();
      let watchdog = setTimeout(() => ctrl.abort(), 20000);
      try {
        const res = await fetch(configuredSrc, { priority: 'low', signal: ctrl.signal });
        if (!res.ok || !res.body) throw new Error('Video unavailable');

        const total = Number(res.headers.get('Content-Length')) || totalFallbackBytes;
        const reader = res.body.getReader();
        const chunks = [];
        let got = 0;
        let lastRingAt = 0;

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          clearTimeout(watchdog);
          watchdog = setTimeout(() => ctrl.abort(), 20000);
          chunks.push(value);
          got += value.length;
          const frac = Math.min(1, got / total);
          const now = performance.now();
          if (loadRingFill && (now - lastRingAt > 100 || frac === 1)) {
            lastRingAt = now;
            loadRingFill.style.setProperty('--ld', String(Math.round(126 * (1 - frac))));
          }
        }
        clearTimeout(watchdog);
        if (loadRingFill) loadRingFill.style.setProperty('--ld', '0');

        videoEl.src = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }));
        videoEl.load();
        videoEl.addEventListener(
          'canplay',
          () => {
            chromaRenderer = createChromaKeyRenderer(chromaCanvas, videoEl);
            veoReady = true;
            const revealVeo = () => {
              if (!veoReady) return;
              storyStage.classList.remove('veo-loading');
              storyStage.classList.add('veo-active');
            };
            updateStageVisuals(heroProgress(), true);
            // Force deterministic decode of initial frame before hiding studio photography
            // (prevents uninitialized black frame upload on cold 'canplay' at currentTime === 0)
            if (videoEl.currentTime < 0.004 && Number.isFinite(videoEl.duration) && videoEl.duration > 0.02) {
              videoEl.addEventListener('seeked', revealVeo, { once: true });
              requestVideoSeek(0.005);
            } else if (seekBusy) {
              videoEl.addEventListener('seeked', revealVeo, { once: true });
            } else {
              if (chromaRenderer) chromaRenderer();
              revealVeo();
            }
            setTimeout(() => {
              if (veoReady && !storyStage.classList.contains('veo-active')) {
                if (chromaRenderer) chromaRenderer();
                revealVeo();
              }
            }, 450);
          },
          { once: true }
        );
      } catch (_) {
        clearTimeout(watchdog);
        storyStage.classList.remove('veo-loading', 'veo-active');
      }
    })();
  }

  /* =========================================================================
     LIVE 5-GATE SCRUB ENABLE / DISABLE + LIVE REDUCED-MOTION PIN/UNPIN
     ========================================================================= */
  const ritualSection = document.getElementById('nghi-thuc');
  const ovenBtn = document.getElementById('oven-hold-btn');
  const ovenRingFill = document.getElementById('oven-ring-fill');
  const ovenTempReadout = document.getElementById('oven-temp-readout');
  const ovenDialPrompt = document.getElementById('oven-dial-prompt');
  const ovenStatusNote = document.getElementById('oven-status-note');
  const pillarItems = Array.from(document.querySelectorAll('.pillar-item'));
  const revealGroups = Array.from(document.querySelectorAll('.reveal-group'));

  const OVEN_CIRCUMFERENCE = 490;
  let ovenProgress = 0;
  let ovenHolding = false;
  let ovenComplete = false;
  let ovenRafId = null;
  let ovenLastTick = 0;
  let lastTempText = '24°C';

  function renderOvenState(prog) {
    const clamped = clamp(prog, 0, 1);
    const temp = Math.round(24 + clamped * (485 - 24));
    const text = `${temp}°C`;
    if (ovenTempReadout && text !== lastTempText) {
      lastTempText = text;
      ovenTempReadout.textContent = text;
    }
    if (ovenRingFill) {
      ovenRingFill.style.strokeDashoffset = (OVEN_CIRCUMFERENCE * (1 - clamped)).toFixed(1);
    }

    pillarItems.forEach((item, idx) => {
      const threshold = (idx + 1) * 0.31;
      item.classList.toggle('is-lit', clamped >= threshold || ovenComplete);
    });

    if (clamped >= 1 && !ovenComplete) {
      ovenComplete = true;
      ovenHolding = false;
      if (ovenBtn) {
        ovenBtn.classList.remove('is-holding');
        ovenBtn.classList.add('is-complete');
        ovenBtn.setAttribute('aria-pressed', 'true');
      }
      if (ritualSection) ritualSection.classList.add('is-lit');
      if (ovenDialPrompt) ovenDialPrompt.textContent = 'ĐẠT NGƯỠNG 485°C';
      if (ovenStatusNote) ovenStatusNote.textContent = 'Lò củi đã đủ nhiệt 485°C. Ba trụ cột làm nên viền bánh cháy báo đã hiện rõ bên phải.';
    }
  }

  function stepOven(now) {
    const dt = Math.min(80, now - (ovenLastTick || now));
    ovenLastTick = now;

    if (ovenHolding && !ovenComplete) {
      ovenProgress = Math.min(1, ovenProgress + dt / 1350);
    } else if (!ovenComplete) {
      ovenProgress = Math.max(0, ovenProgress - dt / 650);
    }

    renderOvenState(ovenProgress);

    if ((ovenHolding && !ovenComplete) || (!ovenComplete && ovenProgress > 0.001)) {
      ovenRafId = requestAnimationFrame(stepOven);
    } else {
      ovenRafId = null;
      ovenLastTick = 0;
      if (!ovenComplete && ovenProgress <= 0.001) {
        ovenProgress = 0;
        renderOvenState(0);
      }
    }
  }

  function startOvenHold() {
    if (ovenComplete || REDUCED_MQL.matches) return;
    ovenHolding = true;
    if (ovenBtn) ovenBtn.classList.add('is-holding');
    if (ovenDialPrompt) ovenDialPrompt.textContent = 'ĐANG TĂNG NHIỆT...';
    if (ovenRafId === null) {
      ovenLastTick = performance.now();
      ovenRafId = requestAnimationFrame(stepOven);
    }
  }

  function stopOvenHold() {
    if (!ovenHolding || ovenComplete) return;
    ovenHolding = false;
    if (ovenBtn) ovenBtn.classList.remove('is-holding');
    if (ovenDialPrompt) ovenDialPrompt.textContent = 'GIỮ ĐỂ ĐỐT LÒ';
    if (ovenRafId === null) {
      ovenLastTick = performance.now();
      ovenRafId = requestAnimationFrame(stepOven);
    }
  }

  if (ovenBtn) {
    ovenBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      startOvenHold();
    });
    window.addEventListener('pointerup', stopOvenHold);
    window.addEventListener('pointercancel', stopOvenHold);
    ovenBtn.addEventListener('pointerleave', stopOvenHold);

    ovenBtn.addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        startOvenHold();
      }
    });
    ovenBtn.addEventListener('keyup', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        stopOvenHold();
      }
    });
  }

  function pinToFinalStates() {
    reducedPinned = true;
    document.body.classList.add('is-reduced-pinned');
    disableScrub();

    // Pin all SVG callouts to fully drawn
    for (const c of calloutGroups) {
      if (c.pathEl) {
        c.pathEl.style.strokeDashoffset = '0';
        c.pathEl.style.opacity = '0.78';
      }
      if (c.dotEl) c.dotEl.style.opacity = '1';
      if (c.textEl) c.textEl.style.opacity = '1';
      c.lastT = 1;
    }

    // Pin all below-fold reveal groups
    revealGroups.forEach((g) => g.classList.add('in', 'settled'));

    // Pin the 485C oven interactive ritual to completed state immediately
    if (ovenRafId !== null) {
      cancelAnimationFrame(ovenRafId);
      ovenRafId = null;
    }
    ovenHolding = false;
    ovenProgress = 1;
    ovenComplete = true;
    renderOvenState(1);
    if (ovenBtn) {
      ovenBtn.classList.add('is-complete');
      ovenBtn.setAttribute('aria-pressed', 'true');
    }
    if (ritualSection) ritualSection.classList.add('is-lit');
    if (ovenDialPrompt) ovenDialPrompt.textContent = 'ĐẠT NGƯỠNG 485°C';
    if (ovenStatusNote) ovenStatusNote.textContent = 'Chế độ giảm chuyển động đang bật: toàn bộ ba trụ cột lò củi được hiển thị đầy đủ ngay lập tức.';

    updateHeaderAndIndicators(0);
  }

  function unpinFinalStates() {
    reducedPinned = false;
    document.body.classList.remove('is-reduced-pinned');

    // Reset callouts so scroll drive owns them again
    for (const c of calloutGroups) {
      if (c.pathEl) {
        c.pathEl.style.strokeDashoffset = String(c.len);
        c.pathEl.style.opacity = '0';
      }
      if (c.dotEl) c.dotEl.style.opacity = '0';
      if (c.textEl) c.textEl.style.opacity = '0';
      c.lastT = -1;
    }

    // Restore interactive oven dial so the user can perform the hold ritual
    ovenComplete = false;
    ovenHolding = false;
    ovenProgress = 0;
    if (ovenBtn) {
      ovenBtn.classList.remove('is-complete', 'is-holding');
      ovenBtn.setAttribute('aria-pressed', 'false');
    }
    if (ritualSection) ritualSection.classList.remove('is-lit');
    if (ovenDialPrompt) ovenDialPrompt.textContent = 'GIỮ ĐỂ ĐỐT LÒ';
    if (ovenStatusNote) ovenStatusNote.textContent = 'Giữ chuột, chạm tay hoặc giữ phím Space trong 1.4 giây.';
    renderOvenState(0);
  }

  function enableScrub() {
    if (scrubOn) return;
    scrubOn = true;

    // Only unpin if we are returning from a reduced-motion pinned state (preserve user oven completion across resizes)
    if (reducedPinned) {
      unpinFinalStates();
    }
    initOptionalVeoVideoOnce();

    // Reset delta caches so stale pinned styles get rewritten cleanly
    bands.forEach((b) => {
      b.op = -1;
      b.k = -1;
      b.visible = null;
      b.interactive = null;
    });
    lastVisualProgress = -1;
    lastTheme = '';
    lastBalletHeader = null;
    lastBelowFold = null;
    lastScrolledTerracotta = null;
    lastBottomDotsCream = null;
    lastRightDotsCream = null;
    lastActiveAct = -1;

    targetProgress = heroProgress();
    shownProgress = targetProgress;
    updateStageVisuals(shownProgress, true);
    startBand1LoadRamp();
  }

  function disableScrub() {
    if (!scrubOn) return;
    scrubOn = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (loadRafId !== null) {
      cancelAnimationFrame(loadRafId);
      loadRafId = null;
    }
    lastTick = 0;
    lastTheme = '';
    lastBalletHeader = null;
    lastBelowFold = null;
    lastScrolledTerracotta = null;
    updateHeaderAndIndicators(0);
  }

  function applyHeroMode() {
    if (REDUCED_MQL.matches) {
      pinToFinalStates();
      return;
    }
    if (GATES.some((q) => window.matchMedia(q).matches)) {
      disableScrub();
      if (reducedPinned) {
        unpinFinalStates();
      }
      updateHeaderAndIndicators(0);
    } else {
      enableScrub();
    }
  }

  MQLS.forEach((m) => m.addEventListener('change', applyHeroMode));
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    if (scrubOn) {
      targetProgress = heroProgress();
      shownProgress = targetProgress;
      updateStageVisuals(shownProgress, true);
    } else {
      updateHeaderAndIndicators(0);
    }
  }, { passive: true });

  /* =========================================================================
     INTERSECTION OBSERVERS (Pause hero rAF off-screen; below-fold choreography)
     ========================================================================= */
  if ('IntersectionObserver' in window) {
    if (storyTrack) {
      const heroIO = new IntersectionObserver(
        ([entry]) => {
          heroOnScreen = entry.isIntersecting;
          if (heroOnScreen && scrubOn) {
            targetProgress = heroProgress();
            if (rafId === null) rafId = requestAnimationFrame(tick);
          } else {
            updateHeaderAndIndicators(heroProgress());
          }
        },
        { threshold: 0.005 }
      );
      heroIO.observe(storyTrack);
    }

    const revealIO = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const group = entry.target;
          group.classList.add('in');
          // Retire stagger transition-delays once entrance completes so hovers stay crisp
          setTimeout(() => group.classList.add('settled'), 850);
          observer.unobserve(group);
        });
      },
      { threshold: 0.14 }
    );
    revealGroups.forEach((g) => revealIO.observe(g));

    if (ritualSection) {
      const ritualIO = new IntersectionObserver(
        ([entry]) => {
          ritualSection.classList.toggle('is-visible', entry.isIntersecting);
        },
        { threshold: 0.1 }
      );
      ritualIO.observe(ritualSection);
    }
  } else {
    revealGroups.forEach((g) => g.classList.add('in', 'settled'));
  }

  // Pause all ambient animations when browser tab is hidden
  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('paused', document.hidden);
  });

  /* =========================================================================
     RIGHT-EDGE CHAPTER DOT JUMP NAVIGATION
     ========================================================================= */
  rightDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      if (!storyTrack || !scrubOn) return;
      const jump = Number(dot.dataset.jump || 0);
      const scrollable = storyTrack.offsetHeight - window.innerHeight;
      const trackTop = storyTrack.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: trackTop + scrollable * jump,
        behavior: REDUCED_MQL.matches ? 'auto' : 'smooth'
      });
    });
  });

  /* =========================================================================
     MOBILE MENU DRAWER
     ========================================================================= */
  if (menuToggle && mobileDrawer) {
    const closeDrawer = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      mobileDrawer.hidden = true;
    };
    menuToggle.addEventListener('click', () => {
      const open = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!open));
      mobileDrawer.hidden = open;
    });
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeDrawer);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !mobileDrawer.hidden) {
        closeDrawer();
        menuToggle.focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (!mobileDrawer.hidden && !mobileDrawer.contains(e.target) && !menuToggle.contains(e.target)) {
        closeDrawer();
      }
    });
  }

  /* =========================================================================
     MENU CATEGORY FILTER + QUICK PICK INTO RESERVATION NOTE
     ========================================================================= */
  const filterChips = Array.from(document.querySelectorAll('.filter-chip'));
  const pizzaCards = Array.from(document.querySelectorAll('.pizza-card'));

  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const filter = chip.dataset.filter || 'all';
      filterChips.forEach((c) => {
        const active = c === chip;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-selected', String(active));
      });
      pizzaCards.forEach((card) => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.hidden = !match;
      });
    });
  });

  const noteInput = document.getElementById('guest-note');
  const reserveSection = document.getElementById('dat-ban');
  const reserveForm = document.getElementById('reserve-form');
  const errorSummary = document.getElementById('form-error-summary');
  const successBox = document.getElementById('reserve-success');
  const successSummaryText = document.getElementById('success-summary-text');
  const successCode = document.getElementById('success-code');
  const resetBtn = document.getElementById('reserve-reset');
  const dateInput = document.getElementById('guest-date');

  document.querySelectorAll('.card-pick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dish = btn.dataset.pickPizza || '';
      if (reserveForm && reserveForm.hidden && successBox) {
        successBox.hidden = true;
        reserveForm.hidden = false;
        reserveForm.reset();
        if (dateInput) dateInput.value = dateInput.min || '';
        if (errorSummary) errorSummary.hidden = true;
      }
      if (noteInput && dish) {
        const prefix = `Đặt trước món: ${dish}`;
        if (!noteInput.value.includes(dish)) {
          noteInput.value = noteInput.value.trim() ? `${noteInput.value.trim()}; ${prefix}` : prefix;
        }
      }
      if (reserveSection) {
        reserveSection.scrollIntoView({ behavior: REDUCED_MQL.matches ? 'auto' : 'smooth' });
      }
    });
  });

  /* =========================================================================
     RESERVATION FORM VALIDATION & HONEST STATIC PREVIEW SUBMISSION
     ========================================================================= */

  // Default booking date to today
  if (dateInput && !dateInput.value) {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    dateInput.min = iso;
    dateInput.value = iso;
  }

  const validators = {
    'guest-name': (val) => (val.trim().length >= 2 ? '' : 'Vui lòng nhập họ và tên từ 2 ký tự trở lên.'),
    'guest-phone': (val) => {
      const digits = val.replace(/[\s().-]+/g, '');
      return /^(0|\+84)[0-9]{8,10}$/.test(digits) ? '' : 'Vui lòng nhập số điện thoại hợp lệ (ví dụ: 0912 345 678).';
    },
    'guest-date': (val) => (val ? '' : 'Vui lòng chọn ngày dùng bữa.'),
    'guest-time': (val) => (val ? '' : 'Vui lòng chọn khung giờ đến quán.'),
    'guest-size': (val) => (val ? '' : 'Vui lòng chọn số lượng khách.')
  };

  function validateField(input) {
    const check = validators[input.id];
    if (!check) return '';
    const msg = check(input.value);
    const errEl = document.getElementById(input.getAttribute('aria-describedby') || '');
    if (errEl) errEl.textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return msg;
  }

  if (reserveForm) {
    const inputs = Array.from(reserveForm.querySelectorAll('input[required], select[required]'));

    inputs.forEach((input) => {
      input.addEventListener('blur', () => {
        if (input.value.trim() !== '') validateField(input);
      });
      input.addEventListener('input', () => {
        if (input.getAttribute('aria-invalid') === 'true') validateField(input);
      });
      input.addEventListener('change', () => {
        if (input.getAttribute('aria-invalid') === 'true') validateField(input);
      });
    });

    reserveForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const errors = [];
      let firstInvalid = null;

      inputs.forEach((input) => {
        const msg = validateField(input);
        if (msg) {
          errors.push(msg);
          if (!firstInvalid) firstInvalid = input;
        }
      });

      if (errors.length > 0) {
        if (errorSummary) {
          errorSummary.textContent = `Vui lòng kiểm tra lại ${errors.length} thông tin bắt buộc trước khi xác nhận.`;
          errorSummary.hidden = false;
          errorSummary.focus();
        } else if (firstInvalid) {
          firstInvalid.focus();
        }
        return;
      }

      if (errorSummary) errorSummary.hidden = true;

      const name = document.getElementById('guest-name').value.trim();
      const date = document.getElementById('guest-date').value;
      const time = document.getElementById('guest-time').value;
      const guests = document.getElementById('guest-size').value;
      const note = (document.getElementById('guest-note').value || '').trim();
      const code = `FORNO-${String(Math.floor(1000 + Math.random() * 9000))}`;

      if (successSummaryText) {
        const notePart = note ? ` Ghi chú: "${note}".` : '';
        successSummaryText.textContent = `Cảm ơn ${name}. Bàn cho ${guests} khách vào lúc ${time} ngày ${date} đã được tạo thành công trên bản xem trước tĩnh.${notePart}`;
      }
      if (successCode) {
        successCode.textContent = `MÃ XEM TRƯỚC: ${code} · KHÔNG GỬI DỮ LIỆU RA MÁY CHỦ`;
      }

      reserveForm.hidden = true;
      if (successBox) successBox.hidden = false;
    });
  }

  if (resetBtn && reserveForm && successBox) {
    resetBtn.addEventListener('click', () => {
      successBox.hidden = true;
      reserveForm.hidden = false;
      reserveForm.reset();
      if (dateInput) dateInput.value = dateInput.min || '';
      const nameInput = document.getElementById('guest-name');
      if (nameInput) nameInput.focus();
    });
  }

  /* =========================================================================
     NAV ACTIVE STATE ON SCROLL
     ========================================================================= */
  const trackedSections = ['top', 'thuc-don', 'nghi-thuc', 'cau-chuyen', 'dat-ban']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if ('IntersectionObserver' in window && trackedSections.length) {
    const navIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navLinks.forEach((link) => {
            link.classList.toggle('is-active', link.getAttribute('href') === `#${id}`);
          });
        });
      },
      { rootMargin: '-40% 0px -50% 0px' }
    );
    trackedSections.forEach((sec) => navIO.observe(sec));
  }

  // Boot mode decision cleanly
  applyHeroMode();
})();
