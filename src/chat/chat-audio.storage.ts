export type StoredAudio = {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type PutAudioInput = {
  roomId: string;
  fileName: string;
  buffer: Buffer;
  mimeType: string;
};

/**
 * Audio storage abstraction.
 * - Local: writes to ./recordings/chat/{roomId}/{fileName} and served via /recordings
 * - S3: writes to S3 bucket and returns a public/redirectable URL
 */
export interface ChatAudioStorage {
  putAudio(input: PutAudioInput): Promise<StoredAudio>;
}
