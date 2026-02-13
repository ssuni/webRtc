import { ChatAudioService } from './chat-audio.service';
export declare class ChatAudioController {
    private readonly audio;
    constructor(audio: ChatAudioService);
    upload(file: unknown, body: {
        roomId?: string;
        nickname?: string;
        clientId?: string;
    }): Promise<import("./chat-audio.service").SaveUploadedAudioResult>;
}
