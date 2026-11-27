// Faster drop-in for makefun-diff 1.0.0.
//
// Same answer, byte for byte: lines cut after every "\n", common prefix then
// common suffix trimmed, then Myers's greedy search keeping, on each diagonal,
// the path furthest into the old text, deletion winning a tie with an insertion,
// no edge-diagonal pruning, every equal run followed to its end. The patch
// format (header, hunks, 3 lines of context, deletions before insertions,
// "%" after a line with no trailing newline) is makefun-diff's own.
//
// Speed comes from removing the reference's per-cell object allocation:
// lines are interned once to integer ids (two maps, so a line with "\n" and
// the same text without it stay different), the search runs on Int32Arrays,
// and the only allocation per search step is one Int32 row holding, for every
// diagonal, the furthest old-line count reached. That row trace is what the
// backtrack walks, so the script it rebuilds is exactly the forward search's
// own first path to both ends -- no second search, no heuristic, no shortcut.

const KEEP = 0;
const DEL = 1;
const INS = 2;
const CONTEXT = 3;

/** Split a text into lines, interned to ids; parts/hasNL kept for output. */
function tokenize(text, mapNL, mapNoNL, nextId) {
  const parts = text.split('\n');
  const n = text.length === 0 ? 0 : (text.endsWith('\n') ? parts.length - 1 : parts.length);
  const ids = new Int32Array(n);
  const hasNL = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const part = parts[i];
    const nl = i < parts.length - 1;
    hasNL[i] = nl ? 1 : 0;
    const map = nl ? mapNL : mapNoNL;
    let id = map.get(part);
    if (id === undefined) {
      id = nextId.v++;
      map.set(part, id);
    }
    ids[i] = id;
  }
  return { ids, parts, hasNL, n };
}

/** The middle edit runs of A into B (Int32Array ids), in order. */
function middleRuns(A, B, N, M) {
  if (N === 0) return M === 0 ? [] : [{ kind: INS, count: M }];
  if (M === 0) return [{ kind: DEL, count: N }];

  const rows = [];
  let row0 = new Int32Array(1);
  let x = 0;
  const lim0 = N < M ? N : M;
  while (x < lim0 && A[x] === B[x]) x++;
  row0[0] = x;
  rows.push(row0);
  let D = 0;
  let finalI = 0;
  if (x < N || x < M) {
    outer: for (let d = 1; ; d++) {
      const row = new Int32Array(d + 1);
      const prev = rows[d - 1];
      for (let i = 0; i <= d; i++) {
        const k = 2 * i - d;
        let delX = -1;
        let insX = -1;
        if (i > 0) {
          const px = prev[i - 1];
          if (px >= 0 && px < N) delX = px + 1;
        }
        if (i < d) {
          const px = prev[i];
          if (px >= 0 && px - k <= M) insX = px;
        }
        if (delX < 0 && insX < 0) {
          row[i] = -1;
          continue;
        }
        let xx = delX >= insX ? delX : insX;
        const lim = N < M + k ? N : M + k;
        while (xx < lim && A[xx] === B[xx - k]) xx++;
        row[i] = xx;
        if (xx >= N && xx - k >= M) {
          D = d;
          finalI = i;
          rows.push(row);
          break outer;
        }
      }
      rows.push(row);
    }
  }

  // Backtrack the forward search's own path, d by d, using the same
  // deletion-on-tie choice it made. Snake length comes from the stored
  // furthest point, never from rescanning equality (a deleted line may
  // happen to equal the kept line before it).
  const revKind = [];
  const revCount = [];
  let cx = N;
  let k = N - M;
  for (let d = D; d >= 1; d--) {
    const prev = rows[d - 1];
    const i = (k + d) >> 1;
    let delX = -1;
    let insX = -1;
    if (i > 0) {
      const px = prev[i - 1];
      if (px >= 0 && px < N) delX = px + 1;
    }
    if (i < d) {
      const px = prev[i];
      if (px >= 0 && px - k <= M) insX = px;
    }
    const xMid = delX >= insX ? delX : insX;
    const snake = cx - xMid;
    if (snake > 0) {
      revKind.push(KEEP);
      revCount.push(snake);
    }
    if (delX >= insX) {
      revKind.push(DEL);
      revCount.push(1);
      cx = xMid - 1;
      k = k - 1;
    } else {
      revKind.push(INS);
      revCount.push(1);
      cx = xMid;
      k = k + 1;
    }
    // After the edit, (cx, cx - k) is the previous diagonal's furthest
    // point; the next iteration's snake is measured from it.
    void finalI;
  }
  if (cx > 0) {
    revKind.push(KEEP);
    revCount.push(cx);
  }
  const runs = [];
  for (let idx = revKind.length - 1; idx >= 0; idx--) {
    const kind = revKind[idx];
    const count = revCount[idx];
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === kind) last.count += count;
    else runs.push({ kind, count });
  }
  return runs;
}

export function run(input) {
  const oldText = input.old;
  const newText = input.new;
  const mapNL = new Map();
  const mapNoNL = new Map();
  const nextId = { v: 0 };
  const a = tokenize(oldText, mapNL, mapNoNL, nextId);
  const b = tokenize(newText, mapNL, mapNoNL, nextId);
  const n = a.n;
  const m = b.n;

  let prefix = 0;
  while (prefix < n && prefix < m && a.ids[prefix] === b.ids[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a.ids[n - 1 - suffix] === b.ids[m - 1 - suffix]) suffix++;

  const runs = [];
  const pushRun = (kind, count) => {
    if (count <= 0) return;
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === kind) last.count += count;
    else runs.push({ kind, count });
  };
  pushRun(KEEP, prefix);
  for (const r of middleRuns(a.ids.subarray(prefix, n - suffix), b.ids.subarray(prefix, m - suffix), n - prefix - suffix, m - prefix - suffix)) pushRun(r.kind, r.count);
  pushRun(KEEP, suffix);

  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DEL) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  const aParts = a.parts;
  const aNL = a.hasNL;
  const bParts = b.parts;
  const bNL = b.hasNL;
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = first.o - CONTEXT > 0 ? first.o - CONTEXT : 0;
    const newStart = first.p - (first.o - oldStart);
    const after = n - (last.o + last.dels) < CONTEXT ? n - (last.o + last.dels) : CONTEXT;
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(aNL[at] ? `=${aParts[at]}\n` : `=${aParts[at]}\n%\n`);
      for (let i = 0; i < c.dels; i++) {
        const idx = c.o + i;
        out.push(aNL[idx] ? `-${aParts[idx]}\n` : `-${aParts[idx]}\n%\n`);
      }
      for (let i = 0; i < c.ins; i++) {
        const idx = c.p + i;
        out.push(bNL[idx] ? `+${bParts[idx]}\n` : `+${bParts[idx]}\n%\n`);
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(aNL[at] ? `=${aParts[at]}\n` : `=${aParts[at]}\n%\n`);
  }
  return out.join('');
}
