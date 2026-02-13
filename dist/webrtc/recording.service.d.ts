import { RoomService } from './room.service';
export declare class RecordingService {
    private readonly rooms;
    private readonly logger;
    private recordings;
    private nextPort;
    constructor(rooms: RoomService);
    private getFfmpegPath;
    private allocPort;
    private ensureDir;
    private safeUnlink;
    private spawnFfmpegOrThrow;
    startRecording(roomId: string, peerId: string): Promise<{
        filePath: string;
        ffmpegPath: string;
        rtpPort: number;
    }>;
    stopRecording(roomId: string, peerId: string): Promise<any>;
    private buildAudioSdp;
}
