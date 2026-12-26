import { PAINT, type Painted, type PaintId } from './paint';
import { sculptRaw, type Prim, type RawSurface, type SculptOpts } from './sculpt';

/** Arka planda yapılan işler: gövde yontma ve doku çizimi. Oyun bunları beklemez. */
export type Task = { prims: Prim[]; opts: SculptOpts } | { paint: PaintId };
export type Result = RawSurface | Painted;

export const runTask = (t: Task): Result => ('paint' in t ? PAINT[t.paint]() : sculptRaw(t.prims, t.opts));
