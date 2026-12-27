// 走道格點與找路（A*），角色不會穿過家具和機器
import { BLOCKS, BOUNDS } from './data.js';
const C = .1, R = .2, [X0, Y0, X1, Y1] = BOUNDS, W = Math.round((X1 - X0) / C) + 1, H = Math.round((Y1 - Y0) / C) + 1;
const wall = new Uint8Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const x = X0 + i * C, y = Y0 + j * C;
  if (BLOCKS.some(b => x > b[0] - R && x < b[2] + R && y > b[1] - R && y < b[3] + R)) wall[j * W + i] = 1;
}
const cell = (x, y) => [Math.min(W - 1, Math.max(0, Math.round((x - X0) / C))), Math.min(H - 1, Math.max(0, Math.round((y - Y0) / C)))];
export function nearest(x, y) {
  const [ci, cj] = cell(x, y); let best = null, bd = 1e9;
  for (let r = 0; r < 60 && (!best || r * C < bd + .2); r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= W || j >= H || wall[j * W + i]) continue;
    const d = Math.hypot(X0 + i * C - x, Y0 + j * C - y); if (d < bd) { bd = d; best = [X0 + i * C, Y0 + j * C]; }
  }
  return best;
}
export const free = (x, y) => { if (x < X0 || y < Y0 || x > X1 || y > Y1) return false; const [i, j] = cell(x, y); return !wall[j * W + i]; };
function clear(a, b) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .05);
  for (let k = 0; k <= n; k++) if (!free(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) return false;
  return true;
}
export function route(from, to) {
  const s = nearest(...from), e = nearest(...to), [si, sj] = cell(...s), [ei, ej] = cell(...e);
  const g = new Float32Array(W * H).fill(1e9), prev = new Int32Array(W * H).fill(-1), open = [], S = sj * W + si, E = ej * W + ei;
  const push = (f, n) => { let i = open.length; open.push([f, n]); while (i) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
  const pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { let m = i, a = 2 * i + 1; for (const c of [a, a + 1]) if (c < open.length && open[c][0] < open[m][0]) m = c; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t; };
  g[S] = 0; push(0, S);
  while (open.length) {
    const n = pop()[1]; if (n === E) break;
    const i = n % W, j = (n / W) | 0;
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const m = b * W + a; if (wall[m] || wall[j * W + a] || wall[b * W + i]) continue;
      const c = g[n] + Math.hypot(di, dj); if (c < g[m] - 1e-4) { g[m] = c; prev[m] = n; push(c + Math.hypot(a - ei, b - ej), m); }
    }
  }
  if (prev[E] < 0 && E !== S) return null;
  const P = []; for (let n = E; n >= 0; n = prev[n]) P.push([X0 + (n % W) * C, Y0 + ((n / W) | 0) * C]);
  P.reverse(); P[0] = from; P.push(to);
  const out = [P[0]]; let k = 0;
  while (k < P.length - 1) { let m = P.length - 1; while (m > k + 1 && !clear(P[k], P[m])) m--; out.push(P[m]); k = m; }
  return out;
}
