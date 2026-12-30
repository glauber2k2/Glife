// Envio de um arquivo no navegador: XMLHttpRequest, porque o fetch não conta o progresso (Android: uploadPart.native.ts).
import { putOutcome } from './putOutcome';
import type { UploadPart } from './uploader';

export { putOutcome };

export const uploadPart: UploadPart = (url, part, onProgress, signal) =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve('retry');
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    const finish = (status: number) => {
      signal.removeEventListener('abort', stop);
      resolve(putOutcome(status));
    };
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => finish(xhr.status);
    xhr.onerror = () => finish(0);
    xhr.onabort = () => finish(0);
    signal.addEventListener('abort', stop);
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', part.mime);
    xhr.send(part.body);
  });
