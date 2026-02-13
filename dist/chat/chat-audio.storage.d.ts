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
export interface ChatAudioStorage {
    putAudio(input: PutAudioInput): Promise<StoredAudio>;
}
