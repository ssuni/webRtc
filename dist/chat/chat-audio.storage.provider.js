"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatAudioStorageProvider = exports.CHAT_AUDIO_STORAGE = void 0;
const chat_audio_storage_local_1 = require("./chat-audio.storage.local");
const chat_audio_storage_s3_1 = require("./chat-audio.storage.s3");
exports.CHAT_AUDIO_STORAGE = Symbol('CHAT_AUDIO_STORAGE');
exports.ChatAudioStorageProvider = {
    provide: exports.CHAT_AUDIO_STORAGE,
    useFactory: () => {
        const driver = String(process.env.CHAT_AUDIO_STORAGE || '')
            .trim()
            .toLowerCase();
        if (!driver || driver === 'local')
            return new chat_audio_storage_local_1.LocalChatAudioStorage();
        if (driver === 's3')
            return new chat_audio_storage_s3_1.S3ChatAudioStorage();
        throw new Error(`Unknown CHAT_AUDIO_STORAGE driver: ${driver}`);
    },
};
//# sourceMappingURL=chat-audio.storage.provider.js.map