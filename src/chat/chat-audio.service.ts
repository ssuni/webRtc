import { Injectable, Inject } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { spawn } from 'child_process';
import { resolveFfmpegPath } from './ffmpeg.util';
import { CHAT_AUDIO_STORAGE } from './chat-audio.storage.provider';
import type { ChatAudioStorage } from './chat-audio.storage';

export type SaveUploadedAudioInput = {
  roomId: string;
  nickname: string;
  clientId?: string;
  originalName?: string;
  buffer: Buffer;
  mimeType?: string;
};

export type SaveUploadedAudioResult = {
  roomId: string;
  nickname: string;
  clientId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  ts: number;
};

@Injectable()
export class ChatAudioService {
  constructor(
    @Inject(CHAT_AUDIO_STORAGE) private readonly storage: ChatAudioStorage,
  ) {}

  private ensureDir(dir: string) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  private async convertToOggOpus(inputPath: string, outputPath: string) {
    const ffmpegPath = resolveFfmpegPath();

    await new Promise<void>((resolve, reject) => {
      // -nostdin: 서버 프로세스가 stdin 때문에 멈추는 것 방지
      // -vn: 영상 트랙 제거
      // -c:a libopus: ogg+opus로 인코딩
      const args = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-y',
        '-i',
        inputPath,
        '-vn',
        '-c:a',
        'libopus',
        '-b:a',
        '48k',
        outputPath,
      ];

      const cp = spawn(ffmpegPath, args, {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let errBuf = '';
      cp.stderr?.on('data', (d) => {
        errBuf += String(d);
      });
      cp.once('error', (e) => reject(e));
      cp.once('close', (code) => {
        if (code === 0) return resolve();
        reject(new Error(`ffmpeg failed code=${code} ${errBuf}`));
      });
    });
  }

  async saveUploadedAudio(
    input: SaveUploadedAudioInput,
  ): Promise<SaveUploadedAudioResult> {
    const roomId = String(input.roomId).trim();
    if (!roomId) throw new Error('roomId is required');

    // 변환 작업용 임시 디렉토리는 로컬에 둔다(로컬/서버 공통)
    const tempDir = path.join(
      process.cwd(),
      'recordings',
      '_tmp',
      'chat',
      roomId,
    );
    this.ensureDir(tempDir);

    // 항상 ogg로 저장
    const mimeType = 'audio/ogg';
    const ext = 'ogg';

    const id = `${Date.now()}_${randomUUID()}`;
    const tempExt = 'upload';
    const tempPath = path.join(tempDir, `${id}.${tempExt}`);
    const fileName = `${id}.${ext}`;
    const outPath = path.join(tempDir, fileName);

    // 1) 업로드 원본을 임시로 저장
    await fs.promises.writeFile(tempPath, input.buffer);

    // 2) ffmpeg로 ogg/opus 변환
    try {
      await this.convertToOggOpus(tempPath, outPath);
    } finally {
      try {
        await fs.promises.unlink(tempPath);
      } catch {
        // ignore
      }
    }

    const oggBuf = await fs.promises.readFile(outPath);
    const sizeBytes = oggBuf.length;

    // 임시 변환 파일 정리
    try {
      await fs.promises.unlink(outPath);
    } catch {
      // ignore
    }

    // 3) 실제 저장소로 저장(local or s3)
    const stored = await this.storage.putAudio({
      roomId,
      fileName,
      buffer: oggBuf,
      mimeType,
    });

    return {
      roomId,
      nickname: input.nickname,
      clientId: input.clientId,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes ?? sizeBytes,
      url: stored.url,
      ts: Date.now(),
    };
  }
}
