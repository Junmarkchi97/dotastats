// The daily-claim celebration: a 3D gold coin pops up in the middle of the screen,
// spins, then arcs into the points chip in the header. Built straight on the DOM
// (no React) so it can float over any page, and cleans up after itself.

const COIN = 132; // px, the coin's size while it hovers in the middle
const THICK = 12; // px, how thick its edge is
const SLICES = 12; // discs stacked to make the edge read as solid

const POP_MS = 520;
const HOLD_MS = 650;
const FLY_MS = 850;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function emblem(id: string) {
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="#fff4c8"/><stop offset="0.55" stop-color="#e7b552"/><stop offset="1" stop-color="#9a6620"/>
    </linearGradient></defs>
    <circle cx="50" cy="50" r="41" fill="none" stroke="#7d5317" stroke-width="1.6" stroke-dasharray="1.5 4.2" stroke-linecap="round"/>
    <path d="M50 12 L59 41 L88 50 L59 59 L50 88 L41 59 L12 50 L41 41 Z" fill="url(#${id})" stroke="#6e4612" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M50 31 L54.5 45.5 L69 50 L54.5 54.5 L50 69 L45.5 54.5 L31 50 L45.5 45.5 Z" fill="#7a4e14" opacity="0.5"/>
  </svg>`;
}

function buildCoin() {
  const spin = document.createElement("div");
  spin.className = "coinfx__spin";
  for (let i = 0; i < SLICES; i++) {
    const s = document.createElement("div");
    s.className = "coinfx__edge";
    const z = -THICK / 2 + (THICK * (i + 0.5)) / SLICES;
    s.style.transform = `translateZ(${z.toFixed(2)}px)`;
    if (i % 2) s.classList.add("coinfx__edge--alt");
    spin.appendChild(s);
  }
  const front = document.createElement("div");
  front.className = "coinfx__face";
  front.style.transform = `translateZ(${THICK / 2}px)`;
  front.innerHTML = emblem("coinfx-g1");
  const back = document.createElement("div");
  back.className = "coinfx__face";
  back.style.transform = `rotateY(180deg) translateZ(${THICK / 2}px)`;
  back.innerHTML = emblem("coinfx-g2");
  spin.append(front, back);
  return spin;
}

/** Where the coin should land: the coin icon in the header's points chip. */
function targetPoint(): { x: number; y: number; size: number } {
  const el = document.querySelector<HTMLElement>(".acct .acct__coin");
  const r = el?.getBoundingClientRect();
  if (r && r.width > 0 && r.bottom > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
  return { x: window.innerWidth - 60, y: 30, size: 14 };
}

function spark(layer: HTMLElement, x: number, y: number, opts: { dist: number; size: number; ms: number; angle?: number }) {
  const s = document.createElement("i");
  s.className = "coinfx__spark";
  const size = opts.size * (0.6 + Math.random() * 0.8);
  s.style.width = s.style.height = `${size}px`;
  s.style.left = `${x - size / 2}px`;
  s.style.top = `${y - size / 2}px`;
  layer.appendChild(s);
  const a = opts.angle ?? Math.random() * Math.PI * 2;
  const d = opts.dist * (0.5 + Math.random() * 0.7);
  const anim = s.animate(
    [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(0.2)`, opacity: 0 },
    ],
    { duration: opts.ms * (0.7 + Math.random() * 0.6), easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" },
  );
  anim.onfinish = () => s.remove();
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Plays the coin animation for a claim of `amount` points. Resolves the moment the
 * coin reaches the header, which is when the caller should add the points, so the
 * number starts counting up right as the coin lands.
 */
export function playCoinReward(amount: number): Promise<void> {
  if (typeof document === "undefined" || reducedMotion() || !document.body.animate) return Promise.resolve();

  return new Promise((resolve) => {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    const layer = document.createElement("div");
    layer.className = "coinfx";
    layer.setAttribute("aria-hidden", "true");

    // Burst of light behind the coin.
    const glow = document.createElement("div");
    glow.className = "coinfx__glow";
    glow.style.left = `${cx}px`;
    glow.style.top = `${cy}px`;
    const rays = document.createElement("div");
    rays.className = "coinfx__rays";
    rays.style.left = `${cx}px`;
    rays.style.top = `${cy}px`;

    // The coin: mover (follows the path) > pop (scales in) > stage (perspective) > spin (3D).
    const mover = document.createElement("div");
    mover.className = "coinfx__mover";
    mover.style.width = mover.style.height = `${COIN}px`;
    const pop = document.createElement("div");
    pop.className = "coinfx__pop";
    const halo = document.createElement("div");
    halo.className = "coinfx__halo";
    const stage = document.createElement("div");
    stage.className = "coinfx__stage";
    const spin = buildCoin();
    stage.appendChild(spin);
    pop.append(halo, stage);
    mover.appendChild(pop);

    const label = document.createElement("div");
    label.className = "coinfx__label";
    label.textContent = `+${amount.toLocaleString()}`;
    label.style.left = `${cx}px`;
    label.style.top = `${cy + COIN / 2 + 18}px`;

    layer.append(glow, rays, mover, label);
    document.body.appendChild(layer);

    const at = (x: number, y: number, s = 1) => `translate(${x - COIN / 2}px, ${y - COIN / 2}px) scale(${s})`;
    mover.style.transform = at(cx, cy);

    // 1. Pop in.
    pop.animate(
      [
        { transform: "scale(0) rotate(-25deg)", opacity: 0 },
        { transform: "scale(1.18) rotate(4deg)", opacity: 1, offset: 0.6 },
        { transform: "scale(0.96) rotate(-1deg)", offset: 0.82 },
        { transform: "scale(1) rotate(0)", opacity: 1 },
      ],
      { duration: POP_MS, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" },
    );
    const spinAnim = spin.animate(
      [{ transform: "rotateX(-16deg) rotateY(0deg)" }, { transform: "rotateX(-16deg) rotateY(360deg)" }],
      { duration: 1100, iterations: Infinity },
    );
    glow.animate(
      [
        { transform: "translate(-50%,-50%) scale(0.2)", opacity: 0 },
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: 0.25 },
        { transform: "translate(-50%,-50%) scale(1.15)", opacity: 0.75, offset: 0.7 },
        { transform: "translate(-50%,-50%) scale(1.5)", opacity: 0 },
      ],
      { duration: POP_MS + HOLD_MS + 200, easing: "ease-out", fill: "forwards" },
    );
    rays.animate(
      [
        { transform: "translate(-50%,-50%) rotate(0deg) scale(0.4)", opacity: 0 },
        { transform: "translate(-50%,-50%) rotate(40deg) scale(1)", opacity: 0.9, offset: 0.3 },
        { transform: "translate(-50%,-50%) rotate(110deg) scale(1.1)", opacity: 0 },
      ],
      { duration: POP_MS + HOLD_MS + 250, easing: "ease-out", fill: "forwards" },
    );
    label.animate(
      [
        { transform: "translate(-50%, 16px) scale(0.6)", opacity: 0 },
        { transform: "translate(-50%, 0) scale(1.08)", opacity: 1, offset: 0.25 },
        { transform: "translate(-50%, -4px) scale(1)", opacity: 1, offset: 0.75 },
        { transform: "translate(-50%, -14px) scale(0.95)", opacity: 0 },
      ],
      { duration: POP_MS + HOLD_MS + 250, delay: 120, easing: "ease-out", fill: "both" },
    );
    setTimeout(() => {
      for (let i = 0; i < 22; i++) spark(layer, cx, cy, { dist: 170, size: 9, ms: 800, angle: (i / 22) * Math.PI * 2 });
    }, POP_MS * 0.45);

    // 2. Hold, then 3. arc into the header.
    setTimeout(() => {
      const t = targetPoint();
      const endScale = Math.max(0.08, (t.size * 1.1) / COIN);
      // Control point: out to the side and above, so the coin swoops up rather than sliding.
      const c = { x: cx + (t.x - cx) * 0.25, y: Math.min(cy, t.y) - window.innerHeight * 0.18 };
      const frames: Keyframe[] = [];
      const N = 30;
      for (let i = 0; i <= N; i++) {
        const p = ease(i / N);
        const q = 1 - p;
        const x = q * q * cx + 2 * q * p * c.x + p * p * t.x;
        const y = q * q * cy + 2 * q * p * c.y + p * p * t.y;
        const s = 1 + (endScale - 1) * Math.pow(p, 0.8);
        frames.push({ transform: at(x, y, s), offset: i / N });
      }
      spinAnim.updatePlaybackRate(2.6);
      const fly = mover.animate(frames, { duration: FLY_MS, fill: "forwards" });
      halo.animate([{ opacity: 1 }, { opacity: 0.4 }], { duration: FLY_MS, fill: "forwards" });

      // Sparkle trail.
      const trail = setInterval(() => {
        const r = mover.getBoundingClientRect();
        spark(layer, r.left + r.width / 2, r.top + r.height / 2, {
          dist: 26,
          size: Math.max(4, r.width * 0.12),
          ms: 520,
        });
      }, 28);

      fly.onfinish = () => {
        clearInterval(trail);
        mover.remove();
        for (let i = 0; i < 12; i++) spark(layer, t.x, t.y, { dist: 34, size: 6, ms: 520 });

        const gain = document.createElement("div");
        gain.className = "coinfx__gain";
        gain.textContent = `+${amount.toLocaleString()}`;
        gain.style.left = `${t.x}px`;
        gain.style.top = `${t.y + 14}px`;
        layer.appendChild(gain);
        gain.animate(
          [
            { transform: "translate(-50%, -4px) scale(0.7)", opacity: 0 },
            { transform: "translate(-50%, 4px) scale(1.05)", opacity: 1, offset: 0.2 },
            { transform: "translate(-50%, 22px) scale(1)", opacity: 0 },
          ],
          { duration: 1300, easing: "ease-out", fill: "forwards" },
        );

        const chip = document.querySelector<HTMLElement>(".acct__chip");
        chip?.classList.remove("is-gain");
        void chip?.offsetWidth; // restart the pulse if it ran recently
        chip?.classList.add("is-gain");
        setTimeout(() => chip?.classList.remove("is-gain"), 1400);

        resolve();
        setTimeout(() => layer.remove(), 1400);
      };
    }, POP_MS + HOLD_MS);
  });
}
