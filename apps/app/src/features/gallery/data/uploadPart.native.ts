// Envio de um arquivo no Android, direto do disco (sem carregar a foto na memória do JS).
import { File, UploadType } from 'expo-file-system';

import { putOutcome } from './putOutcome';
import type { UploadPart } from './uploader';

export { putOutcome };

export const uploadPart: UploadPart = async (url, part, onProgress, signal) => {
  if (signal.aborted) return 'retry';
  try {
    const result = await new File(String(part.body)).upload(url, {
      httpMethod: 'PUT',
      uploadType: UploadType.BINARY_CONTENT,
      headers: { 'Content-Type': part.mime },
      onProgress: ({ bytesSent }) => onProgress(bytesSent),
      signal,
    });
    return putOutcome(result.status);
  } catch {
    return 'retry';
  }
};
