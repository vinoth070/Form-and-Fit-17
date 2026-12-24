export interface RunwayPieceDetailEvent {
  lookIndex: number;
  pinNumber: number;
}

export interface RunwayElementApi {
  goToLook: (index: number) => void;
  closePopup: () => void;
}

interface BodyState {
  el: HTMLElement;
  modelIndex: number;
  w: number;
  x: number;
  g: number;
  v: number;
  from: number;
  tripping: boolean;
  goal: number;
  lastBlur: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const mod = (n: number, m: number) => ((n % m) + m) % m;

const K = 95; // balanced feel stiffness
const C = 2 * Math.sqrt(K); // critically damped (~19.49)
const BASE_LAG = 0.04;
const SPEED_FALLBACK = 5000;
const COUNT = 6; // 6 protected looks
const N = COUNT * Math.ceil(8 / COUNT); // 12 queue bodies (6 originals + 6 clones)
const STEP = (Math.PI * 2) / N; // 30 degrees

class RunwaySection extends HTMLElement implements RunwayElementApi {
  private stage: HTMLElement | null = null;
  private actorsEl: HTMLElement | null = null;
  private heroesEl: HTMLElement | null = null;
  private liveEl: HTMLElement | null = null;
  private piecesLabelEl: HTMLElement | null = null;
  private autoBtn: HTMLButtonElement | null = null;
  private cursorEl: HTMLElement | null = null;
  private lbEl: HTMLElement | null = null;
  private lbStage: HTMLElement | null = null;
  private lbKicker: HTMLElement | null = null;
  private lbName: HTMLElement | null = null;
  private lbClose: HTMLButtonElement | null = null;

  private bodies: BodyState[] = [];
  private heroes: HTMLElement[] = [];
  private ticks: HTMLButtonElement[] = [];
  private panels: HTMLElement[] = [];

  private index = 0;
  private target = 0;
  private cur = 0;
  private vel = 0;
  private mode: 'ring' | 'classic' = 'ring';
  private W = 800;
  private H = 600;
  private fs = 1.08;
  private unit = 240;
  private modelH = 520;
  private lastVh = 0;
  private lastVw = 0;

  private reduced = false;
  private visible = true;
  private still = false;
  private zoomed = false;
  private playing = false;
  private engaged = false;
  private panelHover = false;
  private speed = SPEED_FALLBACK;
  private autoTimer = 0;

  private rafId = 0;
  private roMeasureRaf = 0;
  private lastFrame = 0;
  private lastFrameH = 0;
  private lastModelH = 0;
  private resizeTimer = 0;
  private closeTimer = 0;
  private wheelLock = 0;
  private wheelAcc = 0;
  private suppressClickUntil = 0;

  // Pointer drag state
  private dragging = false;
  private pointerDown = false;
  private pointerId = -1;
  private startX = 0;
  private startY = 0;
  private startTarget = 0;
  private samples: Array<{ x: number; t: number }> = [];

  // Custom cursor inertia state
  private cursorActive = false;
  private cursorRaf = 0;
  private cx = 0;
  private cy = 0;
  private tx = 0;
  private ty = 0;

  private ioVis: IntersectionObserver | null = null;
  private ioRev: IntersectionObserver | null = null;
  private roStage: ResizeObserver | null = null;
  private initialized = false;

  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;

    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.speed = Number(this.dataset.speed) || SPEED_FALLBACK;

    this.stage = this.querySelector('[data-rw-stage]');
    this.actorsEl = this.querySelector('[data-rw-actors]');
    this.heroesEl = this.querySelector('[data-rw-heroes]');
    this.liveEl = this.querySelector('[data-rw-live]');
    this.piecesLabelEl = this.querySelector('[data-rw-pieces]');
    this.autoBtn = this.querySelector('[data-rw-auto]');
    this.cursorEl = this.querySelector('[data-rw-cursor]');
    this.lbEl = this.querySelector('[data-rw-lb]');
    this.lbStage = this.querySelector('[data-rw-lb-stage]');
    this.lbKicker = this.querySelector('[data-rw-lb-kicker]');
    this.lbName = this.querySelector('[data-rw-lb-name]');
    this.lbClose = this.querySelector('[data-rw-zoom-close]');

    this.heroes = Array.from(this.querySelectorAll<HTMLElement>('[data-rw-hero]'));
    this.ticks = Array.from(this.querySelectorAll<HTMLButtonElement>('[data-rw-tick]'));
    this.panels = Array.from(this.querySelectorAll<HTMLElement>('[data-rw-panel]'));

    if (!this.stage || !this.actorsEl || !this.heroes.length) return;

    this.setupBodies();
    this.setupDecodeAndFeet();
    this.setupCursor();

    // Intro reveal offset: 1.15 steps (0 under reduced motion)
    const startOffset = this.reduced ? 0 : 1.15;
    this.target = 0;
    this.cur = -startOffset;
    this.vel = 0;

    this.bodies.forEach((b, a) => {
      const goal = mod(a - this.target, N);
      b.goal = goal;
      b.x = goal + startOffset;
      b.g = goal + startOffset;
      b.v = 0;
    });

    this.classList.add('rw--js');
    this.measure();
    this.setIndex(0, true);
    this.renderAll();

    // Reveal observer
    if (this.reduced) {
      this.classList.add('is-revealed');
    } else {
      this.ioRev = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                this.classList.add('is-revealed');
                this.kick();
              });
            });
            this.ioRev?.disconnect();
            this.ioRev = null;
          }
        },
        { threshold: 0, rootMargin: '0px 0px -12% 0px' }
      );
      this.ioRev.observe(this);
    }

    // Visibility observer to pause rAF when off-screen
    this.ioVis = new IntersectionObserver(
      (entries) => {
        this.visible = entries.some((e) => e.isIntersecting);
        if (this.visible) this.kick();
        else this.stopLoop();
      },
      { threshold: 0 }
    );
    this.ioVis.observe(this);

    this.roStage = new ResizeObserver(() => {
      if (this.roMeasureRaf) return;
      this.roMeasureRaf = requestAnimationFrame(() => {
        this.roMeasureRaf = 0;
        if (this.isConnected) this.measure();
      });
    });
    this.roStage.observe(this.stage);

    this.bindEvents();

    // Start autoplay if enabled and motion allowed
    if (this.dataset.autoplay === 'true' && !this.reduced) {
      this.play(true);
    } else {
      this.play(false);
    }

    this.kick();
  }

  disconnectedCallback() {
    this.stopLoop();
    window.clearTimeout(this.autoTimer);
    window.clearTimeout(this.resizeTimer);
    window.clearTimeout(this.closeTimer);
    cancelAnimationFrame(this.cursorRaf);
    if (this.roMeasureRaf) {
      cancelAnimationFrame(this.roMeasureRaf);
      this.roMeasureRaf = 0;
    }
    this.ioVis?.disconnect();
    this.ioRev?.disconnect();
    this.roStage?.disconnect();
    this.unbindEvents();
  }

  public goToLook(i: number) {
    this.go(i);
  }

  public closePopup() {
    this.closeZoom();
  }

  private setupBodies() {
    if (!this.actorsEl) return;
    const originals = Array.from(this.actorsEl.querySelectorAll<HTMLElement>('[data-rw-model]'));
    this.bodies = [];

    originals.forEach((el, idx) => {
      this.bodies.push({
        el,
        modelIndex: idx,
        w: 0,
        x: idx,
        g: idx,
        v: 0,
        from: idx,
        tripping: false,
        goal: idx,
        lastBlur: -1,
      });
    });

    // Clone bodies 0..5 -> 6..11 (exact protected 12-body ring)
    for (let i = originals.length; i < N; i++) {
      const srcIdx = i % originals.length;
      const clone = originals[srcIdx].cloneNode(true) as HTMLElement;
      clone.dataset.rwClone = 'true';
      clone.dataset.index = String(srcIdx);
      const img = clone.querySelector('img');
      if (img) {
        img.loading = 'lazy';
      }
      this.actorsEl.appendChild(clone);
      this.bodies.push({
        el: clone,
        modelIndex: srcIdx,
        w: 0,
        x: i,
        g: i,
        v: 0,
        from: i,
        tripping: false,
        goal: i,
        lastBlur: -1,
      });
    }
  }

  private setupDecodeAndFeet() {
    const imgs = Array.from(this.querySelectorAll<HTMLImageElement>('[data-model-image]'));
    imgs.forEach((img) => {
      const mark = () => img.classList.add('is-decoded');
      if (img.complete && img.naturalWidth > 0) {
        if (typeof img.decode === 'function') {
          img.decode().then(mark).catch(mark);
        } else {
          mark();
        }
      } else {
        img.addEventListener(
          'load',
          () => {
            if (typeof img.decode === 'function') {
              img.decode().then(mark).catch(mark);
            } else {
              mark();
            }
          },
          { once: true }
        );
      }
    });

    // Feet detection using 48px canvas on data-probe URLs (gracefully skips if CORS-tainted)
    this.heroes.forEach((hero, lookIdx) => {
      const probeUrl = hero.dataset.probe;
      if (!probeUrl) return;
      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onload = () => {
        try {
          const w = 48;
          const h = Math.max(1, Math.round((probe.naturalHeight / probe.naturalWidth) * w));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(probe, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          let lastRow = h - 1;
          outer: for (let y = h - 1; y >= 0; y--) {
            for (let x = 0; x < w; x++) {
              if (data[(y * w + x) * 4 + 3] > 40) {
                lastRow = y;
                break outer;
              }
            }
          }
          const foot = clamp((h - 1 - lastRow) / h, 0, 0.4);
          hero.style.setProperty('--rw-foot', String(foot.toFixed(4)));
          this.bodies.forEach((b) => {
            if (b.modelIndex === lookIdx) {
              b.el.style.setProperty('--rw-foot', String(foot.toFixed(4)));
            }
          });
        } catch {
          // Silently retain offset 0 when tainted
        }
      };
      probe.src = probeUrl;
    });
  }

  private setupCursor() {
    const fineHover =
      window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
    if (!fineHover) {
      this.cursorEl?.remove();
      this.cursorEl = null;
      return;
    }
    this.classList.add('rw--cursor');
  }

  private measure = () => {
    if (!this.stage) return;
    const isPhone = window.innerWidth <= 749;
    this.mode = isPhone ? 'classic' : 'ring';

    // Frame height calculation
    let frameH = this.lastFrameH;
    if (!isPhone) {
      const headers = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.shopify-section-group-header-group, #shopify-section-header, #shopify-section-announcement-bar'
        )
      ).filter((el) => !el.contains(this) && el.offsetParent !== null);
      const headerH = headers.reduce((sum, el) => sum + el.getBoundingClientRect().height, 0);
      frameH = Math.max(380, Math.round(window.innerHeight - headerH));
    } else {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (this.lastVw !== vw || Math.abs(this.lastVh - vh) >= 160 || this.lastVh === 0) {
        this.lastVw = vw;
        this.lastVh = vh;
      }
      const pct = clamp(Number(this.dataset.mheightVh) || 109, 50, 120);
      frameH = Math.round((this.lastVh * pct) / 100);
    }
    if (frameH !== this.lastFrameH) {
      this.lastFrameH = frameH;
      this.style.setProperty('--rw-frame-h', `${frameH}px`);
    }

    const rect = this.stage.getBoundingClientRect();
    this.W = Math.max(1, rect.width);
    this.H = Math.max(1, rect.height);

    this.fs = this.mode === 'ring' ? 1.08 : 1;
    this.stage.style.setProperty('--rw-fs', String(this.fs));

    if (this.mode === 'ring') {
      this.modelH = Math.max(200, Math.round((this.H - 34 - 18) / 1.08));
      this.unit = Math.max(120, this.W * 0.3);
      this.stage.style.setProperty('--rw-hx', `${0.5 * this.W}px`);
      this.stage.style.setProperty('--rw-hy', '34px');
      this.style.setProperty('--rw-ax', '50%');
    } else {
      this.modelH = Math.max(200, Math.round(this.H - 24 - 18));
      this.unit = Math.max(90, this.W * 0.32 * 1.6);
      this.stage.style.setProperty('--rw-hx', `${0.3 * this.W}px`);
      this.stage.style.setProperty('--rw-hy', '22px');
      this.style.setProperty('--rw-ax', '30%');
    }

    if (this.modelH !== this.lastModelH) {
      this.lastModelH = this.modelH;
      this.stage.style.setProperty('--rw-model-h', `${this.modelH}px`);
    }
    this.bodies.forEach((b) => {
      b.w = b.el.offsetWidth || this.modelH * 0.5625;
    });

    if (this.zoomed) this.sizePopupModel();
    this.renderAll();
  };

  private put(
    b: BodyState,
    x: number,
    bottom: number,
    scale: number,
    opacity: number,
    blur: number,
    z: number
  ) {
    const half = (b.w * scale) / 2;
    let op = opacity;
    if (x + half < -4 || x - half > this.W + 4) {
      op = 0;
    }
    const st = b.el.style;
    st.transform = `translate3d(${x.toFixed(1)}px, ${(-bottom).toFixed(1)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`;
    st.opacity = op.toFixed(3);
    st.zIndex = String(z);
    st.visibility = op < 0.01 ? 'hidden' : 'visible';
    st.pointerEvents = op < 0.5 ? 'none' : 'auto';

    const roundedBlur = Math.round(blur * 10) / 10;
    if (roundedBlur !== b.lastBlur) {
      b.lastBlur = roundedBlur;
      st.filter = roundedBlur > 0.05 ? `blur(${roundedBlur}px)` : '';
    }
  }

  private renderAll() {
    if (this.mode === 'ring') {
      this.renderRing();
    } else {
      this.renderClassic();
    }

    // Broadcast continuous ring angle to the Three.js backdrop
    this.dispatchEvent(
      new CustomEvent('rw-angle', {
        detail: { angle: -this.cur * STEP },
        bubbles: true,
      })
    );
  }

  private renderRing() {
    const W = this.W;
    const H = this.H;
    const isMobile = W < 750;
    const cx = 0.5 * W;
    const R = (isMobile ? 0.72 : 0.62) * W;
    const P = (isMobile ? 1.9 : 1.65) * W;
    const floor = H - 34;
    const horizon = 0.36 * H;
    const useBlur = this.dataset.blur !== 'false';

    for (let a = 0; a < N; a++) {
      const b = this.bodies[a];
      let phi = ((a - this.cur) * STEP) % (Math.PI * 2);
      if (phi > Math.PI) phi -= Math.PI * 2;
      if (phi <= -Math.PI) phi += Math.PI * 2;

      const zDepth = R * (1 - Math.cos(phi));
      const persp = P / (P + zDepth);
      const sl = Math.abs(phi) / STEP;
      const focusT = clamp(1 - sl, 0, 1);
      const smoothFocus = focusT * focusT * (3 - 2 * focusT);
      const scale = persp * (1 + (this.fs - 1) * smoothFocus);
      const x = cx + R * Math.sin(phi) * persp;
      const feet = horizon + (floor - horizon) * persp;
      const bottom = H - feet;
      const blur = useBlur
        ? sl <= 1
          ? 1.65 * Math.pow(sl, 1.15)
          : Math.min(1.65 + (sl - 1) * 2, 6.2)
        : 0;
      const rawOp = clamp((Math.cos(phi) + 0.58) / 0.36, 0, 1);
      let opacity = rawOp * rawOp * (3 - 2 * rawOp);

      if (this.still && sl < 0.02) {
        opacity = 0;
      }

      const zIndex = Math.round(scale * 1000);
      this.put(b, x, bottom, scale, opacity, blur, zIndex);
    }
  }

  private renderClassic() {
    const W = this.W;
    const ax = 0.3;
    const ay = 22;
    const sx = 0.32;
    const sy = 22;
    const sr = 0.76;
    const ex = 0.55;
    const d = 4;
    const useBlur = this.dataset.blur !== 'false';

    for (let a = 0; a < N; a++) {
      const b = this.bodies[a];
      let k = b.x;
      let e = -1;

      if (b.tripping) {
        const span = Math.abs(b.goal - b.from) || 1;
        const u = clamp(Math.abs(b.x - b.from) / span, 0, 1);
        if (b.goal > b.from) {
          if (u < 0.5) e = 2 * u * 1.4;
          else k = b.goal + 2 * (1 - u);
        } else {
          if (u < 0.5) k = b.from + 2 * u;
          else e = 2 * (1 - u) * 1.4;
        }
      } else if (k < 0) {
        e = Math.min(-k, 1.4);
      }

      if (e >= 0) {
        const x = W * (ax - ex * e);
        const bottom = ay - 22 * e;
        const scale = 1 + 0.14 * e;
        const opacity = Math.max(0, 1 - 1.05 * e);
        const blur = useBlur ? 4 * Math.min(e, 1) : 0;
        this.put(b, x, bottom, scale, opacity, blur, 1100);
      } else {
        const x = W * (ax + sx * k);
        const bottom = ay + sy * k;
        const scale = Math.pow(sr, k);
        const opacity = k <= d - 1 ? 1 - 0.13 * k : Math.max(0, 0.61 * (4 - k));
        const blur = useBlur ? Math.min(0.9 * k, 3.2) : 0;
        const z = 1000 - Math.round(10 * k);
        const finalOp = this.still && Math.abs(k) < 0.02 ? 0 : opacity;
        this.put(b, x, bottom, scale, finalOp, blur, z);
      }
    }
  }

  private setStill(val: boolean) {
    if (this.still === val) return;
    this.still = val;
    this.classList.toggle('rw--still', val);
  }

  private stepLoop = (now: number) => {
    this.rafId = 0;
    if (!this.visible || document.hidden) return;

    const dt = this.lastFrame ? Math.min(0.034, (now - this.lastFrame) / 1000) : 1 / 60;
    this.lastFrame = now;
    const h = dt / 3;
    let settled = !this.dragging;

    if (this.mode === 'ring') {
      if (this.reduced && !this.dragging) {
        this.cur = this.target;
        this.vel = 0;
      } else {
        for (let s = 0; s < 3; s++) {
          const acc = -K * (this.cur - this.target) - C * this.vel;
          this.vel += acc * h;
          this.cur += this.vel * h;
        }
        if (
          Math.abs(this.cur - this.target) <= 0.0005 &&
          Math.abs(this.vel) <= 0.0005
        ) {
          this.cur = this.target;
          this.vel = 0;
        } else {
          settled = false;
        }
      }
    } else {
      // Classic mode per-body spring with staggered lag
      for (let a = 0; a < N; a++) {
        const b = this.bodies[a];
        const nextGoal = mod(a - this.target, N);
        if (Math.abs(nextGoal - b.goal) > N / 2) {
          b.from = b.x;
          b.tripping = true;
        }
        b.goal = nextGoal;

        if (this.reduced && !this.dragging) {
          b.g = b.goal;
          b.x = b.goal;
          b.v = 0;
          b.tripping = false;
          continue;
        }

        const tau = this.dragging
          ? 0.016
          : b.tripping
          ? 0.1
          : 0.03 + BASE_LAG * Math.min(b.goal, 4);

        b.g += (b.goal - b.g) * (1 - Math.exp(-dt / tau));
        for (let s = 0; s < 3; s++) {
          const acc = -K * (b.x - b.g) - C * b.v;
          b.v += acc * h;
          b.x += b.v * h;
        }
        if (b.tripping && Math.abs(b.x - b.goal) < 0.02) {
          b.tripping = false;
        }
        if (
          Math.abs(b.x - b.goal) > 0.0006 ||
          Math.abs(b.v) > 0.0006 ||
          b.tripping
        ) {
          settled = false;
        } else {
          b.x = b.goal;
          b.g = b.goal;
          b.v = 0;
        }
      }
      // Also mirror continuous cur for Three.js dais sync
      this.cur = this.target;
    }

    if (settled) {
      this.setStill(true);
    } else {
      this.setStill(false);
    }

    this.renderAll();

    if (!settled) {
      this.rafId = requestAnimationFrame(this.stepLoop);
    } else {
      this.lastFrame = 0;
    }
  };

  private kick() {
    if (!this.visible || document.hidden) return;
    if (!this.rafId) {
      this.lastFrame = 0;
      this.rafId = requestAnimationFrame(this.stepLoop);
    }
  }

  private stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.lastFrame = 0;
    }
  }

  private setIndex(i: number, silent = false) {
    const nextIdx = mod(i, COUNT);
    this.index = nextIdx;
    this.kick();

    // Queue body accessibility rank update
    const center = Math.round(this.target);
    this.bodies.forEach((b, a) => {
      let rank = mod(a - center, N);
      if (this.mode === 'ring' && rank > N / 2) rank -= N;
      const hit = b.el.querySelector<HTMLButtonElement>('.rw__hit');
      const interactive =
        this.mode === 'ring'
          ? rank !== 0 && Math.abs(rank) <= 2
          : rank !== 0 && rank <= 3;
      if (hit) hit.tabIndex = interactive ? 0 : -1;
      if (interactive) {
        b.el.removeAttribute('aria-hidden');
      } else {
        b.el.setAttribute('aria-hidden', 'true');
      }
    });

    if (!silent) {
      this.closeZoom();
    }

    this.style.setProperty('--rw-progress', ((nextIdx + 1) / COUNT).toFixed(3));

    this.heroes.forEach((hero, idx) => {
      const on = idx === nextIdx;
      hero.classList.toggle('was', hero.classList.contains('is-on') && !on);
      hero.classList.toggle('is-on', on);
      hero.setAttribute('aria-hidden', on ? 'false' : 'true');
      const zoomBtn = hero.querySelector<HTMLButtonElement>('[data-rw-zoom]');
      if (zoomBtn) zoomBtn.tabIndex = on ? 0 : -1;
    });

    if (!silent && !this.reduced && this.stage) {
      this.stage.classList.remove('is-sweep');
      void this.stage.offsetWidth;
      this.stage.classList.add('is-sweep');
    }

    const activeHero = this.heroes[nextIdx];
    const lookLabel = activeHero?.dataset.label || `Look ${nextIdx + 1}`;
    if (!silent && this.liveEl) {
      this.liveEl.textContent = lookLabel;
    }

    this.ticks.forEach((t, j) => {
      t.setAttribute('aria-current', j === nextIdx ? 'true' : 'false');
      t.classList.toggle('is-past', j < nextIdx);
    });

    this.panels.forEach((p, idx) => {
      p.hidden = idx !== nextIdx;
      p.classList.remove('is-in');
    });
    const activePanel = this.panels[nextIdx];
    if (activePanel) {
      if (!silent) void activePanel.offsetWidth;
      activePanel.classList.add('is-in');
      const detailsHidden = activePanel.dataset.rwShowDetails === 'false';
      this.classList.toggle('is-details-hidden', detailsHidden);
      const tpl = activePanel.querySelector<HTMLTemplateElement>('[data-rw-pieces-text]');
      if (this.piecesLabelEl && tpl && !detailsHidden) {
        this.piecesLabelEl.textContent = tpl.content.textContent || '3 pieces';
        if (!silent) {
          this.piecesLabelEl.classList.remove('is-swap');
          void this.piecesLabelEl.offsetWidth;
          this.piecesLabelEl.classList.add('is-swap');
        }
      }
    }

    this.dispatchEvent(
      new CustomEvent('rw-index', {
        detail: { index: nextIdx },
        bubbles: true,
      })
    );

    this.clearHot();
    this.restartAutoplayBar();
  }

  private moveTo(T: number) {
    this.target = T;
    this.setStill(false);
    this.setIndex(mod(T, COUNT), false);
    this.kick();
  }

  private next() {
    this.moveTo(Math.round(this.target) + 1);
  }

  private prev() {
    this.moveTo(Math.round(this.target) - 1);
  }

  private go(i: number) {
    let d = mod(i - this.index, COUNT);
    if (d > COUNT / 2) d -= COUNT;
    this.moveTo(Math.round(this.target) + d);
  }

  private play(val: boolean) {
    this.playing = val;
    this.classList.toggle('is-playing', val);
    if (this.autoBtn) {
      this.autoBtn.classList.toggle('is-playing', val);
      this.autoBtn.setAttribute('aria-pressed', val ? 'true' : 'false');
    }
    this.restartAutoplayBar();
  }

  private engage() {
    this.engaged = true;
    this.play(false);
  }

  private restartAutoplayBar() {
    window.clearTimeout(this.autoTimer);
    this.ticks.forEach((t) => t.classList.remove('is-run'));
    if (!this.playing) return;
    const activeTick = this.ticks[this.index];
    if (activeTick) {
      void activeTick.offsetWidth;
      activeTick.classList.add('is-run');
    }
    this.autoTimer = window.setTimeout(() => {
      if (
        this.playing &&
        this.visible &&
        !this.dragging &&
        !document.hidden &&
        !this.panelHover &&
        !this.zoomed &&
        !this.engaged
      ) {
        this.next();
      } else if (this.playing) {
        this.restartAutoplayBar();
      }
    }, this.speed);
  }

  private clearHot() {
    this.querySelectorAll('.is-hot').forEach((el) => el.classList.remove('is-hot'));
  }

  private hot(n: number, scroll = false) {
    this.clearHot();
    const scope = this.zoomed && this.lbStage ? this.lbStage : this.heroes[this.index];
    const pin = scope?.querySelector<HTMLElement>(`[data-rw-pin="${n}"]`);
    pin?.classList.add('is-hot');

    const panel = this.panels[this.index];
    const card = panel?.querySelector<HTMLElement>(`[data-rw-card="${n}"]`);
    card?.classList.add('is-hot');

    if (scroll && card && panel) {
      const list = panel.querySelector<HTMLElement>('.rw__items');
      const behavior: ScrollBehavior = this.reduced ? 'auto' : 'smooth';
      if (list && list.scrollWidth > list.clientWidth + 4) {
        const left =
          card.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft - 20;
        list.scrollTo({ left, behavior });
      } else if (list && list.scrollHeight > list.clientHeight + 4) {
        const top = card.offsetTop - list.offsetTop - 12;
        list.scrollTo({ top, behavior });
      }
    }
  }

  private sizePopupModel() {
    if (!this.lbStage) return;
    const wrap = this.lbStage.querySelector<HTMLElement>('.rw__lb-model');
    if (!wrap) return;
    const rect = this.lbStage.getBoundingClientRect();
    const h = Math.max(160, Math.min(rect.height, rect.width / 0.5625));
    wrap.style.setProperty('--rw-model-h', `${Math.round(h)}px`);
    const img = wrap.querySelector('img');
    if (img) img.sizes = `${Math.round(h * 0.5625)}px`;
  }

  private openZoom() {
    if (!this.lbEl || !this.lbStage || this.zoomed) return;
    const hero = this.heroes[this.index];
    if (!hero) return;

    this.engage();
    this.clearHot();
    window.clearTimeout(this.closeTimer);

    const sourceFig = hero.querySelector<HTMLElement>('.rw__figure');
    const sourceRect = sourceFig?.getBoundingClientRect();
    const foot = hero.style.getPropertyValue('--rw-foot') || '0';

    const wrap = document.createElement('div');
    wrap.className = 'rw__lb-model';
    wrap.style.setProperty('--rw-foot', foot);

    const shadowClone = hero.querySelector('.rw__shadow')?.cloneNode(true);
    const figClone = sourceFig?.cloneNode(true) as HTMLElement | undefined;
    if (!figClone) return;
    figClone.querySelector('[data-rw-zoom]')?.remove();
    figClone.querySelector('.rw__pins')?.remove();
    const img = figClone.querySelector('img');
    if (img) {
      img.loading = 'eager';
      img.classList.add('is-decoded');
    }

    if (shadowClone) wrap.appendChild(shadowClone);
    wrap.appendChild(figClone);

    // Build clean outfit breakdown alongside the model (no misleading 1/2/3 pins)
    const breakdown = document.createElement('div');
    breakdown.className = 'rw__lb-breakdown';
    const activePanel = this.panels[this.index];
    const sourceCards = activePanel
      ? Array.from(activePanel.querySelectorAll<HTMLElement>('.rw__item'))
      : [];

    if (sourceCards.length > 0) {
      const heading = document.createElement('p');
      heading.className = 'rw__lb-breakdown-title';
      heading.textContent = 'Outfit Breakdown';
      breakdown.appendChild(heading);

      const list = document.createElement('div');
      list.className = 'rw__lb-breakdown-list';
      sourceCards.forEach((card) => {
        const pieceBtn = document.createElement('button');
        pieceBtn.type = 'button';
        pieceBtn.className = 'rw__lb-piece';
        pieceBtn.dataset.rwDetail = '';
        pieceBtn.dataset.rwCard = card.dataset.rwCard || '1';

        const thumbSrc = card.querySelector('img')?.getAttribute('src') || '';
        const catText = card.querySelector('.rw__type')?.textContent || '';
        const nameText = card.querySelector('.rw__name')?.textContent || '';
        const descText = card.querySelector('.rw__desc-short')?.textContent || '';

        if (thumbSrc) {
          const thumbWrap = document.createElement('span');
          thumbWrap.className = 'rw__lb-piece-thumb';
          const thumbImg = document.createElement('img');
          thumbImg.src = thumbSrc;
          thumbImg.alt = nameText;
          thumbImg.referrerPolicy = 'no-referrer';
          thumbWrap.appendChild(thumbImg);
          pieceBtn.appendChild(thumbWrap);
        }

        const copy = document.createElement('span');
        copy.className = 'rw__lb-piece-copy';
        const catEl = document.createElement('span');
        catEl.className = 'rw__lb-piece-cat';
        catEl.textContent = catText;
        const nameEl = document.createElement('span');
        nameEl.className = 'rw__lb-piece-name';
        nameEl.textContent = nameText;
        const descEl = document.createElement('span');
        descEl.className = 'rw__lb-piece-desc';
        descEl.textContent = descText;
        copy.appendChild(catEl);
        copy.appendChild(nameEl);
        copy.appendChild(descEl);
        pieceBtn.appendChild(copy);

        list.appendChild(pieceBtn);
      });
      breakdown.appendChild(list);
    }

    this.lbStage.innerHTML = '';
    this.lbStage.appendChild(wrap);
    if (sourceCards.length > 0) {
      this.lbStage.appendChild(breakdown);
    }
    this.sizePopupModel();

    if (this.lbKicker) {
      const word = this.lbEl.dataset.word || 'Look';
      this.lbKicker.textContent = `${word} ${String(this.index + 1).padStart(2, '0')}`;
    }
    if (this.lbName) {
      this.lbName.textContent = hero.dataset.name || '';
    }

    this.zoomed = true;
    this.classList.add('rw--zoom');
    this.lbEl.setAttribute('aria-hidden', 'false');

    // FLIP grow from runway position
    if (!this.reduced && sourceRect && sourceRect.height > 0) {
      const targetRect = figClone.getBoundingClientRect();
      if (targetRect.height > 0) {
        const dx = sourceRect.left - targetRect.left;
        const dy = sourceRect.bottom - targetRect.bottom;
        const sc = sourceRect.height / targetRect.height;
        wrap.style.transformOrigin = '0 100%';
        wrap.style.transition = 'none';
        wrap.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sc})`;
        void wrap.offsetWidth;
        wrap.style.transition = '';
        wrap.style.transform = '';
      }
    }

    this.lbClose?.focus({ preventScroll: true });
  }

  private closeZoom() {
    if (!this.zoomed || !this.lbEl || !this.lbStage) return;
    const hadFocus = this.lbEl.contains(document.activeElement);
    const wrap = this.lbStage.querySelector<HTMLElement>('.rw__lb-model');
    const figClone = wrap?.querySelector<HTMLElement>('.rw__figure');
    const sourceFig = this.heroes[this.index]?.querySelector<HTMLElement>('.rw__figure');

    if (!this.reduced && wrap && figClone && sourceFig) {
      const a = sourceFig.getBoundingClientRect();
      const b = figClone.getBoundingClientRect();
      if (a.height > 0 && b.height > 0) {
        wrap.style.transformOrigin = '0 100%';
        wrap.style.transform = `translate3d(${a.left - b.left}px, ${a.bottom - b.bottom}px, 0) scale(${a.height / b.height})`;
      }
    }

    this.zoomed = false;
    this.classList.remove('rw--zoom');
    this.lbEl.setAttribute('aria-hidden', 'true');

    window.clearTimeout(this.closeTimer);
    this.closeTimer = window.setTimeout(
      () => {
        if (!this.zoomed && this.lbStage) this.lbStage.innerHTML = '';
      },
      this.reduced ? 0 : 950
    );

    if (hadFocus) {
      this.stage?.focus({ preventScroll: true });
    }
  }

  private updateCursorLoop = () => {
    this.cursorRaf = 0;
    if (!this.cursorEl) return;
    const factor = this.reduced ? 1 : 0.18;
    this.cx += (this.tx - this.cx) * factor;
    this.cy += (this.ty - this.cy) * factor;
    this.cursorEl.style.transform = `translate3d(${this.cx.toFixed(1)}px, ${this.cy.toFixed(1)}px, 0)`;
    if (Math.hypot(this.tx - this.cx, this.ty - this.cy) > 0.2) {
      this.cursorRaf = requestAnimationFrame(this.updateCursorLoop);
    }
  };

  private onStagePointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.zoomed) return;
    this.pointerDown = true;
    this.dragging = false;
    this.pointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.startTarget = this.target;
    this.samples = [{ x: e.clientX, t: performance.now() }];
  };

  private onStagePointerMove = (e: PointerEvent) => {
    if (this.cursorEl && e.pointerType === 'mouse' && this.stage) {
      const r = this.stage.getBoundingClientRect();
      this.tx = e.clientX - r.left;
      this.ty = e.clientY - r.top;
      if (!this.cursorActive) {
        this.cursorActive = true;
        this.cx = this.tx;
        this.cy = this.ty;
        this.cursorEl.classList.add('is-on');
      }
      const targetEl = e.target as HTMLElement | null;
      const isZoom = !!targetEl?.closest('[data-rw-zoom]') && !this.dragging;
      const isLink =
        (!!targetEl?.closest('[data-rw-pin]') || !!targetEl?.closest('.rw__hit')) &&
        !this.dragging;
      this.cursorEl.classList.toggle('is-view', isZoom);
      this.cursorEl.classList.toggle('is-link', isLink);
      if (!this.cursorRaf) this.cursorRaf = requestAnimationFrame(this.updateCursorLoop);

      // Emit normalized pointer parallax for Three.js backdrop
      const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
      this.dispatchEvent(
        new CustomEvent('rw-parallax', { detail: { nx, ny }, bubbles: true })
      );
    }

    if (!this.pointerDown || e.pointerId !== this.pointerId) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      this.endDrag(e);
      return;
    }

    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    if (!this.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        this.pointerDown = false;
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > 1.2 * Math.abs(dy)) {
        this.dragging = true;
        this.classList.add('is-dragging');
        this.stage?.setPointerCapture?.(e.pointerId);
      } else {
        return;
      }
    }

    this.target = this.startTarget - dx / this.unit;
    this.setStill(false);
    this.kick();
    this.samples.push({ x: e.clientX, t: performance.now() });
    if (this.samples.length > 6) this.samples.shift();
  };

  private endDrag = (e: PointerEvent) => {
    if (!this.pointerDown || e.pointerId !== this.pointerId) return;
    const wasDragging = this.dragging;
    this.pointerDown = false;
    this.dragging = false;
    this.classList.remove('is-dragging');

    if (!wasDragging) return;
    this.suppressClickUntil = performance.now() + 60;

    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const vx = last && first && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
    const dx = e.clientX - this.startX;
    const from = Math.round(this.startTarget);

    if (window.innerWidth <= 749) {
      if (Math.abs(dx) > 30 || Math.abs(vx) > 0.3) {
        this.moveTo(from + (dx > 0 ? -1 : 1));
      } else {
        this.moveTo(from);
      }
    } else {
      let dest = Math.round(this.target + (-vx * 160) / this.unit);
      if (dest === from && Math.abs(vx) > 0.3) {
        dest = from + (vx > 0 ? -1 : 1);
      }
      dest = clamp(dest, from - 2, from + 2);
      this.moveTo(dest);
    }
  };

  private onStagePointerLeave = () => {
    this.cursorActive = false;
    this.cursorEl?.classList.remove('is-on', 'is-view', 'is-link');
    this.dispatchEvent(
      new CustomEvent('rw-parallax', { detail: { nx: 0, ny: 0 }, bubbles: true })
    );
  };

  private onStageWheel = (e: WheelEvent) => {
    if (this.zoomed) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      if (performance.now() < this.wheelLock) return;
      this.wheelAcc += e.deltaX;
      if (Math.abs(this.wheelAcc) > 45) {
        if (this.wheelAcc > 0) this.next();
        else this.prev();
        this.wheelAcc = 0;
        this.wheelLock = performance.now() + 520;
      }
    }
  };

  private onClickCapture = (e: MouseEvent) => {
    if (performance.now() < this.suppressClickUntil) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  private onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-rw-zoom-close]')) {
      this.closeZoom();
      return;
    }

    if (this.zoomed && this.lbStage && target === this.lbStage) {
      this.closeZoom();
      return;
    }

    if (target.closest('[data-rw-zoom]')) {
      this.openZoom();
      return;
    }

    if (target.closest('[data-rw-next]')) {
      this.next();
      return;
    }

    if (target.closest('[data-rw-prev]')) {
      this.prev();
      return;
    }

    const tick = target.closest<HTMLElement>('[data-rw-tick]');
    if (tick) {
      this.go(Number(tick.dataset.rwTick));
      return;
    }

    if (target.closest('[data-rw-auto]')) {
      if (!this.playing) this.engaged = false;
      this.play(!this.playing);
      return;
    }

    const pin = target.closest<HTMLElement>('[data-rw-pin]');
    if (pin) {
      if (this.classList.contains('is-details-hidden')) return;
      const pinNum = Number(pin.dataset.rwPin);
      this.engage();
      this.hot(pinNum, true);
      this.dispatchEvent(
        new CustomEvent<RunwayPieceDetailEvent>('rw-piece-select', {
          detail: { lookIndex: this.index, pinNumber: pinNum },
          bubbles: true,
        })
      );
      return;
    }

    const bodyGo = target.closest<HTMLElement>('[data-rw-go]');
    if (bodyGo) {
      const bodyEl = bodyGo.closest<HTMLElement>('[data-rw-model]');
      const bodyIdx = this.bodies.findIndex((b) => b.el === bodyEl);
      if (bodyIdx >= 0) {
        const center = Math.round(this.target);
        let rank = mod(bodyIdx - center, N);
        if (this.mode === 'ring' && rank > N / 2) rank -= N;
        if (rank === 0) this.openZoom();
        else if (Math.abs(rank) < 6) this.moveTo(center + rank);
      }
      return;
    }

    const detailTrigger = target.closest<HTMLElement>('[data-rw-detail]');
    if (detailTrigger) {
      if (this.classList.contains('is-details-hidden')) return;
      const card = detailTrigger.closest<HTMLElement>('[data-rw-card]');
      const pinNum = Number(card?.dataset.rwCard || 1);
      this.engage();
      this.hot(pinNum, false);
      this.dispatchEvent(
        new CustomEvent<RunwayPieceDetailEvent>('rw-piece-select', {
          detail: { lookIndex: this.index, pinNumber: pinNum },
          bubbles: true,
        })
      );
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.zoomed) {
      this.closeZoom();
      return;
    }
    if (document.activeElement === this.stage) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prev();
      }
    }
  };

  private onPanelPointerOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const card = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-rw-card]');
    if (card) {
      this.hot(Number(card.dataset.rwCard), false);
    }
  };

  private onPanelPointerOut = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const rel = e.relatedTarget as HTMLElement | null;
    if (!rel?.closest('[data-rw-card]')) {
      this.clearHot();
    }
  };

  private onPanelEnter = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') this.panelHover = true;
  };

  private onPanelLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      this.panelHover = false;
      this.clearHot();
      this.restartAutoplayBar();
    }
  };

  private onWindowResize = () => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(this.measure, 120);
  };

  private onVisibilityChange = () => {
    if (document.hidden) this.stopLoop();
    else {
      this.kick();
      this.restartAutoplayBar();
    }
  };

  private bindEvents() {
    this.addEventListener('click', this.onClickCapture, true);
    this.addEventListener('click', this.onClick);
    this.addEventListener('keydown', this.onKeyDown);

    this.stage?.addEventListener('pointerdown', this.onStagePointerDown);
    window.addEventListener('pointermove', this.onStagePointerMove);
    window.addEventListener('pointerup', this.endDrag);
    window.addEventListener('pointercancel', this.endDrag);
    this.stage?.addEventListener('pointerleave', this.onStagePointerLeave);
    this.stage?.addEventListener('wheel', this.onStageWheel, { passive: false });

    const panel = this.querySelector<HTMLElement>('.rw__panel');
    panel?.addEventListener('pointerenter', this.onPanelEnter);
    panel?.addEventListener('pointerleave', this.onPanelLeave);
    panel?.addEventListener('pointerover', this.onPanelPointerOver);
    panel?.addEventListener('pointerout', this.onPanelPointerOut);

    window.addEventListener('resize', this.onWindowResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents() {
    this.removeEventListener('click', this.onClickCapture, true);
    this.removeEventListener('click', this.onClick);
    this.removeEventListener('keydown', this.onKeyDown);

    this.stage?.removeEventListener('pointerdown', this.onStagePointerDown);
    window.removeEventListener('pointermove', this.onStagePointerMove);
    window.removeEventListener('pointerup', this.endDrag);
    window.removeEventListener('pointercancel', this.endDrag);
    this.stage?.removeEventListener('pointerleave', this.onStagePointerLeave);
    this.stage?.removeEventListener('wheel', this.onStageWheel);

    const panel = this.querySelector<HTMLElement>('.rw__panel');
    panel?.removeEventListener('pointerenter', this.onPanelEnter);
    panel?.removeEventListener('pointerleave', this.onPanelLeave);
    panel?.removeEventListener('pointerover', this.onPanelPointerOver);
    panel?.removeEventListener('pointerout', this.onPanelPointerOut);

    window.removeEventListener('resize', this.onWindowResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}

export function registerRunwayElement(): void {
  if (!customElements.get('runway-section')) {
    customElements.define('runway-section', RunwaySection);
  }
}
