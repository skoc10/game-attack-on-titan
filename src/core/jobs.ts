import type { Painted, PaintId } from './paint';
import type { Prim, RawSurface, SculptOpts } from './sculpt';
import { runTask, type Result, type Task } from './tasks';

interface Job {
  task: Task;
  done: (r: Result) => void;
  /** Sıra: küçük olan önce yapılır. */
  rank: number;
}
const queue: Job[] = [];
const busy = new Map<Worker, Job>();
const idle: Worker[] = [];
let started = false;
let broken = false;

/** İş parçacığı çalışmazsa (eski tarayıcı, engellenmiş dosya) bekleyen işler burada bitirilir. */
function giveUp() {
  if (broken) return;
  broken = true;
  const left = [...busy.values(), ...queue];
  for (const w of [...busy.keys(), ...idle]) w.terminate();
  busy.clear();
  idle.length = queue.length = 0;
  for (const j of left) j.done(runTask(j.task));
}

function start() {
  started = true;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    broken = true;
    return;
  }
  try {
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<Result>) => {
        const j = busy.get(w);
        busy.delete(w);
        idle.push(w);
        pump();
        j?.done(e.data);
      };
      w.onerror = giveUp;
      idle.push(w);
    }
  } catch {
    giveUp();
  }
}

function pump() {
  while (idle.length > 0 && queue.length > 0) {
    const w = idle.pop()!;
    const j = queue.shift()!;
    busy.set(w, j);
    w.postMessage(j.task);
  }
}

/** İşi sıraya koyar; bitince `done` çalışır. İş parçacığı yoksa iş hemen burada yapılır. */
export function later(task: { prims: Prim[]; opts: SculptOpts }, done: (r: RawSurface) => void, rank?: number): void;
export function later(task: { paint: PaintId }, done: (r: Painted) => void, rank?: number): void;
export function later(task: Task, done: (r: never) => void, rank = 1) {
  if (!started) start();
  const job = { task, done: done as (r: Result) => void, rank };
  if (broken) {
    job.done(runTask(task));
    return;
  }
  const i = queue.findIndex((q) => q.rank > rank);
  queue.splice(i < 0 ? queue.length : i, 0, job);
  pump();
}
