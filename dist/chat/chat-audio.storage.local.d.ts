import { ChatAudioStorage, PutAudioInput, StoredAudio } from './chat-audio.storage';
export declare class LocalChatAudioStorage implements ChatAudioStorage {
    private ensureDir;
    putAudio(input: PutAudioInput): Promise<StoredAudio>;
}
