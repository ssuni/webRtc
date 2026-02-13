"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.S3ChatAudioStorage = void 0;
const common_1 = require("@nestjs/common");
let S3ChatAudioStorage = class S3ChatAudioStorage {
    loadDeps() {
        return require('@aws-sdk/client-s3');
    }
    async putAudio(input) {
        const bucket = String(process.env.CHAT_AUDIO_S3_BUCKET || '').trim();
        if (!bucket) {
            throw new Error('CHAT_AUDIO_S3_BUCKET is required for S3 storage');
        }
        const region = String(process.env.CHAT_AUDIO_S3_REGION || '').trim();
        const baseUrl = String(process.env.CHAT_AUDIO_S3_PUBLIC_BASE_URL || '').trim();
        const { S3Client, PutObjectCommand } = this.loadDeps();
        const client = new S3Client({
            region: region || undefined,
        });
        const key = `recordings/chat/${encodeURIComponent(input.roomId)}/${input.fileName}`;
        await client.send(new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: input.buffer,
            ContentType: input.mimeType,
        }));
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
};
exports.S3ChatAudioStorage = S3ChatAudioStorage;
exports.S3ChatAudioStorage = S3ChatAudioStorage = __decorate([
    (0, common_1.Injectable)()
], S3ChatAudioStorage);
//# sourceMappingURL=chat-audio.storage.s3.js.map