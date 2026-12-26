import { runTask, type Task } from './tasks';

/** İş parçacığı: gövdeler yontulur, dokular çizilir; sonuç kopyasız geri gönderilir. */
self.onmessage = (e: MessageEvent<Task>) => {
  const out = runTask(e.data);
  const move = Object.values(out)
    .filter((v) => ArrayBuffer.isView(v))
    .map((v) => (v as Uint8Array).buffer);
  (self as unknown as { postMessage(m: unknown, t: ArrayBufferLike[]): void }).postMessage(out, move);
};
