import { Injectable, OnModuleInit } from '@nestjs/common';
import * as mediasoup from 'mediasoup';

@Injectable()
export class MediasoupService implements OnModuleInit {
  private worker!: mediasoup.types.Worker;

  /*
    public readonly mediaCodecs: mediasoup.types.RouterRtpCodecCapability[] = [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
    ];
  */
  // Opus(Audio)만 일단 지원
  public readonly mediaCodecs: mediasoup.types.RtpCodecCapability[] = [
    {
      kind: 'audio',
      mimeType: 'audio/opus',
      clockRate: 48000,
      channels: 2,
      preferredPayloadType: 100, // 보통 96~127 범위
    },
  ];

  async onModuleInit() {
    this.worker = await mediasoup.createWorker({
      logLevel: 'warn',
      logTags: ['ice', 'dtls', 'rtp', 'srtp'],
      rtcMinPort: 40000,
      rtcMaxPort: 49999,
    });

    this.worker.on('died', () => {
      // 운영에서는 프로세스 재시작 전략 필요
      // 여기서는 단순 종료
      process.exit(1);
    });
  }

  getWorker() {
    return this.worker;
  }
}
