import { OnModuleInit } from '@nestjs/common';
import * as mediasoup from 'mediasoup';
export declare class MediasoupService implements OnModuleInit {
    private worker;
    readonly mediaCodecs: mediasoup.types.RtpCodecCapability[];
    onModuleInit(): Promise<void>;
    getWorker(): mediasoup.types.Worker<mediasoup.types.AppData>;
}
