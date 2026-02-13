"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatAudioService = void 0;
const common_1 = require("@nestjs/common");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const child_process_1 = require("child_process");
const ffmpeg_util_1 = require("./ffmpeg.util");
const chat_audio_storage_provider_1 = require("./chat-audio.storage.provider");
let ChatAudioService = class ChatAudioService {
    storage;
    constructor(storage) {
        this.storage = storage;
    }
    ensureDir(dir) {
        if (!fs.existsSync(dir))
            fs.mkdirSync(dir, { recursive: true });
    }
    async convertToOggOpus(inputPath, outputPath) {
        const ffmpegPath = (0, ffmpeg_util_1.resolveFfmpegPath)();
        await new Promise((resolve, reject) => {
            const args = [
                '-hide_banner',
                '-loglevel',
                'error',
                '-nostdin',
                '-y',
                '-i',
                inputPath,
                '-vn',
                '-c:a',
                'libopus',
                '-b:a',
                '48k',
                outputPath,
            ];
            const cp = (0, child_process_1.spawn)(ffmpegPath, args, {
                stdio: ['ignore', 'ignore', 'pipe'],
            });
            let errBuf = '';
            cp.stderr?.on('data', (d) => {
                errBuf += String(d);
            });
            cp.once('error', (e) => reject(e));
            cp.once('close', (code) => {
                if (code === 0)
                    return resolve();
                reject(new Error(`ffmpeg failed code=${code} ${errBuf}`));
            });
        });
    }
    async saveUploadedAudio(input) {
        const roomId = String(input.roomId).trim();
        if (!roomId)
            throw new Error('roomId is required');
        const tempDir = path.join(process.cwd(), 'recordings', '_tmp', 'chat', roomId);
        this.ensureDir(tempDir);
        const mimeType = 'audio/ogg';
        const ext = 'ogg';
        const id = `${Date.now()}_${(0, crypto_1.randomUUID)()}`;
        const tempExt = 'upload';
        const tempPath = path.join(tempDir, `${id}.${tempExt}`);
        const fileName = `${id}.${ext}`;
        const outPath = path.join(tempDir, fileName);
        await fs.promises.writeFile(tempPath, input.buffer);
        try {
            await this.convertToOggOpus(tempPath, outPath);
        }
        finally {
            try {
                await fs.promises.unlink(tempPath);
            }
            catch {
            }
        }
        const oggBuf = await fs.promises.readFile(outPath);
        const sizeBytes = oggBuf.length;
        try {
            await fs.promises.unlink(outPath);
        }
        catch {
        }
        const stored = await this.storage.putAudio({
            roomId,
            fileName,
            buffer: oggBuf,
            mimeType,
        });
        return {
            roomId,
            nickname: input.nickname,
            clientId: input.clientId,
            fileName: stored.fileName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes ?? sizeBytes,
            url: stored.url,
            ts: Date.now(),
        };
    }
};
exports.ChatAudioService = ChatAudioService;
exports.ChatAudioService = ChatAudioService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(chat_audio_storage_provider_1.CHAT_AUDIO_STORAGE)),
    __metadata("design:paramtypes", [Object])
], ChatAudioService);
//# sourceMappingURL=chat-audio.service.js.map