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
export declare class ChatAudioService {
    private readonly storage;
    constructor(storage: ChatAudioStorage);
    private ensureDir;
    private convertToOggOpus;
    saveUploadedAudio(input: SaveUploadedAudioInput): Promise<SaveUploadedAudioResult>;
}
