import { Provider } from '@nestjs/common';
import { LocalChatAudioStorage } from './chat-audio.storage.local';
import { S3ChatAudioStorage } from './chat-audio.storage.s3';

export const CHAT_AUDIO_STORAGE = Symbol('CHAT_AUDIO_STORAGE');

export const ChatAudioStorageProvider: Provider = {
  provide: CHAT_AUDIO_STORAGE,
  useFactory: () => {
    const driver = String(process.env.CHAT_AUDIO_STORAGE || '')
      .trim()
      .toLowerCase();
    // local default
    if (!driver || driver === 'local') return new LocalChatAudioStorage();
    if (driver === 's3') return new S3ChatAudioStorage();
    throw new Error(`Unknown CHAT_AUDIO_STORAGE driver: ${driver}`);
  },
};
