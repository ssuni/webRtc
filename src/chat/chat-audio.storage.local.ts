import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import {
  ChatAudioStorage,
  PutAudioInput,
  StoredAudio,
} from './chat-audio.storage';

@Injectable()
export class LocalChatAudioStorage implements ChatAudioStorage {
  private ensureDir(dir: string) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  async putAudio(input: PutAudioInput): Promise<StoredAudio> {
    const baseDir = path.join(
      process.cwd(),
      'recordings',
      'chat',
      input.roomId,
    );
    this.ensureDir(baseDir);

    const filePath = path.join(baseDir, input.fileName);
    await fs.promises.writeFile(filePath, input.buffer);

    const stat = await fs.promises.stat(filePath);
    const url = `/recordings/chat/${encodeURIComponent(input.roomId)}/${encodeURIComponent(input.fileName)}`;

    return {
      url,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: stat.size,
    };
  }
}
