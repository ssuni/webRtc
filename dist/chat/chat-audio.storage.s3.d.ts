import { ChatAudioStorage, PutAudioInput, StoredAudio } from './chat-audio.storage';
export declare class S3ChatAudioStorage implements ChatAudioStorage {
    private loadDeps;
    putAudio(input: PutAudioInput): Promise<StoredAudio>;
}
