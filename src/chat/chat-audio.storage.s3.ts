import { Injectable } from '@nestjs/common';
import {
  ChatAudioStorage,
  PutAudioInput,
  StoredAudio,
} from './chat-audio.storage';

type S3Deps = {
  S3Client: new (opts: any) => any;
  PutObjectCommand: new (input: any) => any;
};

type S3ClientLike = {
  send: (cmd: unknown) => Promise<unknown>;
};

/**
 * S3 storage implementation.
 *
 * Env:
 * - CHAT_AUDIO_STORAGE=s3
 * - CHAT_AUDIO_S3_BUCKET
 * - CHAT_AUDIO_S3_REGION (optional)
 * - CHAT_AUDIO_S3_PUBLIC_BASE_URL (optional) e.g. https://cdn.example.com or https://{bucket}.s3.amazonaws.com
 *
 * Credentials:
 * - Use IAM role / instance profile on AWS, or standard AWS_* env vars.
 */
@Injectable()
export class S3ChatAudioStorage implements ChatAudioStorage {
  private loadDeps(): S3Deps {
    // Lazy require so local dev doesn't need AWS SDK installed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@aws-sdk/client-s3') as S3Deps;
  }

  async putAudio(input: PutAudioInput): Promise<StoredAudio> {
    const bucket = String(process.env.CHAT_AUDIO_S3_BUCKET || '').trim();
    if (!bucket) {
      throw new Error('CHAT_AUDIO_S3_BUCKET is required for S3 storage');
    }

    const region = String(process.env.CHAT_AUDIO_S3_REGION || '').trim();
    const baseUrl = String(
      process.env.CHAT_AUDIO_S3_PUBLIC_BASE_URL || '',
    ).trim();

    const { S3Client, PutObjectCommand } = this.loadDeps();
    const client = new S3Client({
      region: region || undefined,
    }) as S3ClientLike;

    const key = `recordings/chat/${encodeURIComponent(input.roomId)}/${input.fileName}`;

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
      }),
    );

    const url = baseUrl
      ? `${baseUrl.replace(/\/$/, '')}/${key}`
      : `https://${bucket}.s3.amazonaws.com/${key}`;

    return {
      url,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.length,
    };
  }
}
