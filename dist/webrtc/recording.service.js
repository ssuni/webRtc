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
var RecordingService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecordingService = void 0;
const common_1 = require("@nestjs/common");
const child_process_1 = require("child_process");
const room_service_1 = require("./room.service");
const crypto_1 = require("crypto");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
let RecordingService = RecordingService_1 = class RecordingService {
    rooms;
    logger = new common_1.Logger(RecordingService_1.name);
    recordings = new Map();
    nextPort = 50000;
    constructor(rooms) {
        this.rooms = rooms;
    }
    getFfmpegPath() {
        const envPath = process.env.FFMPEG_PATH?.trim();
        if (envPath)
            return envPath;
        const candidates = [
            '/opt/homebrew/bin/ffmpeg',
            '/usr/local/bin/ffmpeg',
            'ffmpeg',
        ];
        for (const p of candidates) {
            if (p === 'ffmpeg')
                return p;
            try {
                if (fs.existsSync(p))
                    return p;
            }
            catch {
            }
        }
        return 'ffmpeg';
    }
    allocPort() {
        const p = this.nextPort;
        this.nextPort += 2;
        if (this.nextPort > 50100)
            this.nextPort = 50000;
        return p;
    }
    ensureDir(dir) {
        if (!fs.existsSync(dir))
            fs.mkdirSync(dir, { recursive: true });
    }
    safeUnlink(filePath) {
        try {
            if (filePath && fs.existsSync(filePath))
                fs.unlinkSync(filePath);
        }
        catch {
        }
    }
    async spawnFfmpegOrThrow(args) {
        const ffmpegPath = this.getFfmpegPath();
        return await new Promise((resolve, reject) => {
            const cp = (0, child_process_1.spawn)(ffmpegPath, args, {
                env: process.env,
                stdio: ['pipe', 'ignore', 'pipe'],
            });
            cp.once('error', (err) => reject(err));
            cp.once('spawn', () => resolve(cp));
        });
    }
    async startRecording(roomId, peerId) {
        const room = this.rooms.getRoom(roomId);
        if (!room)
            throw new Error('Room not found');
        const peer = room.peers.get(peerId);
        if (!peer)
            throw new Error('Peer not found');
        const audioProducer = Array.from(peer.producers.values()).find((p) => p.kind === 'audio');
        if (!audioProducer) {
            throw new Error('No audio producer to record (peer has not produced audio yet)');
        }
        const key = `${roomId}:${peerId}`;
        if (this.recordings.has(key)) {
            throw new Error('Already recording');
        }
        const rtpPort = this.allocPort();
        const plainTransport = await room.router.createPlainTransport({
            listenIp: '127.0.0.1',
            rtcpMux: true,
            comedia: false,
        });
        await plainTransport.connect({
            ip: '127.0.0.1',
            port: rtpPort,
        });
        this.logger.debug(`Recording RTP will be sent to 127.0.0.1:${rtpPort} (plain tuple=${JSON.stringify(plainTransport.tuple)})`);
        const consumer = await plainTransport.consume({
            producerId: audioProducer.id,
            rtpCapabilities: room.router.rtpCapabilities,
            paused: true,
        });
        this.logger.debug(`producer paused=${audioProducer.paused} kind=${audioProducer.kind} id=${audioProducer.id}`);
        this.logger.debug(`consumer created id=${consumer.id} paused=${consumer.paused} kind=${consumer.kind}`);
        const statsInterval = setInterval(async () => {
            try {
                const stats = await consumer.getStats();
                const first = Array.isArray(stats) ? stats[0] : stats;
                this.logger.debug(`[recording-stats] ${JSON.stringify(first)}`);
            }
            catch (e) {
                this.logger.debug(`[recording-stats] error=${String(e?.message || e)}`);
            }
        }, 2000);
        const producerStatsInterval = setInterval(async () => {
            try {
                const pStats = await audioProducer.getStats();
                const first = Array.isArray(pStats) ? pStats[0] : pStats;
                this.logger.debug(`[producer-stats] ${JSON.stringify(first)}`);
                const arr = Array.isArray(pStats)
                    ? pStats
                    : pStats?.values
                        ? Array.from(pStats.values())
                        : [];
                this.logger.debug(`[producer-stats-raw] len=${arr.length} data=${JSON.stringify(arr)}`);
            }
            catch (e) {
                this.logger.debug(`[producer-stats] error=${String(e?.message || e)}`);
            }
        }, 2000);
        const clearStats = () => {
            try {
                clearInterval(statsInterval);
            }
            catch { }
            try {
                clearInterval(producerStatsInterval);
            }
            catch { }
        };
        consumer.on('transportclose', clearStats);
        consumer.on('producerclose', clearStats);
        consumer.on?.('close', clearStats);
        const dir = path.join(process.cwd(), 'recordings');
        this.ensureDir(dir);
        const fileName = `${roomId}_${peerId}_${(0, crypto_1.randomUUID)()}.ogg`;
        const filePath = path.join(dir, fileName);
        const codec = consumer.rtpParameters.codecs?.[0];
        if (!codec) {
            try {
                consumer.close();
            }
            catch { }
            try {
                plainTransport.close();
            }
            catch { }
            throw new Error('Consumer has no codecs in rtpParameters');
        }
        const sdp = this.buildAudioSdp({
            ip: '127.0.0.1',
            port: rtpPort,
            payloadType: codec.payloadType,
            clockRate: codec.clockRate,
            channels: codec.channels ?? 2,
        });
        const sdpPath = path.join(dir, `${roomId}_${peerId}_${(0, crypto_1.randomUUID)()}.sdp`);
        fs.writeFileSync(sdpPath, sdp);
        this.logger.debug(`SDP m=audio port=${rtpPort} sdpPath=${sdpPath}`);
        const args = [
            '-hide_banner',
            '-loglevel',
            'info',
            '-rw_timeout',
            '20000000',
            '-protocol_whitelist',
            'file,udp,rtp',
            '-f',
            'sdp',
            '-i',
            sdpPath,
            '-c:a',
            'copy',
            '-y',
            filePath,
        ];
        let ffmpeg;
        this.logger.debug(`[ffmpeg] spawn: ${this.getFfmpegPath()} ${args.join(' ')}`);
        try {
            ffmpeg = await this.spawnFfmpegOrThrow(args);
            try {
                await consumer.resume();
                this.logger.debug(`consumer.resume() ok consumerId=${consumer.id}`);
            }
            catch (e) {
                this.logger.warn(`consumer.resume() failed consumerId=${consumer.id} err=${String(e?.message || e)}`);
                this.logger.warn(`Failed to resume consumer for recording: ${String(e?.message || e)}`);
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.error(`FFmpeg failed to start: ${msg}`);
            this.safeUnlink(sdpPath);
            try {
                consumer.close();
            }
            catch { }
            try {
                plainTransport.close();
            }
            catch { }
            throw new Error(`FFmpeg failed to start (install ffmpeg / fix PATH / set FFMPEG_PATH). Detail: ${msg}`);
        }
        if (ffmpeg.stderr) {
            ffmpeg.stderr.on('data', (_data) => {
                this.logger.debug(`[ffmpeg] ${_data.toString()}`);
            });
        }
        ffmpeg.on('error', (e) => {
            this.logger.error(`FFmpeg process error: ${String(e?.message || e)}`);
        });
        ffmpeg.once('close', (code, signal) => {
            this.safeUnlink(sdpPath);
            this.logger.warn(`[ffmpeg] exited code=${code}, signal=${signal} filePath=${filePath}`);
        });
        this.recordings.set(key, {
            roomId,
            peerId,
            plainTransport,
            consumer,
            ffmpeg,
            filePath,
            rtpPort,
            sdpPath,
            statsInterval,
            producerStatsInterval,
        });
        return {
            filePath,
            ffmpegPath: this.getFfmpegPath(),
            rtpPort,
        };
    }
    async stopRecording(roomId, peerId) {
        const key = `${roomId}:${peerId}`;
        const rec = this.recordings.get(key);
        if (!rec) {
            return { alreadyStopped: true };
        }
        if (rec.stopping) {
            return await rec.stopping;
        }
        rec.stopping = (async () => {
            try {
                if (rec.statsInterval)
                    clearInterval(rec.statsInterval);
            }
            catch { }
            try {
                if (rec.producerStatsInterval)
                    clearInterval(rec.producerStatsInterval);
            }
            catch { }
            const waitForFfmpegClose = (timeoutMs) => new Promise((resolve) => {
                if (rec.ffmpeg.exitCode !== null || rec.ffmpeg.signalCode !== null) {
                    return resolve(true);
                }
                const t = setTimeout(() => {
                    cleanup();
                    resolve(false);
                }, timeoutMs);
                const cleanup = () => {
                    clearTimeout(t);
                    rec.ffmpeg.off('close', onClose);
                    rec.ffmpeg.off('exit', onExit);
                };
                const onClose = () => {
                    cleanup();
                    resolve(true);
                };
                const onExit = () => {
                    cleanup();
                    resolve(true);
                };
                rec.ffmpeg.once('close', onClose);
                rec.ffmpeg.once('exit', onExit);
            });
            const isAlive = () => rec.ffmpeg.exitCode === null && rec.ffmpeg.signalCode === null;
            try {
                const pid = rec.ffmpeg.pid;
                this.logger.debug(`[RecordingService] stopRecording: ffmpeg pid=${pid} filePath=${rec.filePath}`);
                if (rec.ffmpeg.stdin && !rec.ffmpeg.stdin.destroyed) {
                    try {
                        this.logger.debug('[RecordingService] [ffmpeg] sending q\\n to stdin for graceful exit');
                        rec.ffmpeg.stdin.write('q\n');
                    }
                    catch (e) {
                        this.logger.warn(`[RecordingService] [ffmpeg] stdin write failed: ${String(e?.message || e)}`);
                    }
                }
                else {
                    this.logger.debug('[RecordingService] [ffmpeg] stdin not available; will use signals');
                }
                let closed = await waitForFfmpegClose(2500);
                if (!closed && isAlive()) {
                    try {
                        this.logger.debug('[RecordingService] [ffmpeg] sending SIGINT');
                        rec.ffmpeg.kill('SIGINT');
                    }
                    catch { }
                    closed = await waitForFfmpegClose(4000);
                }
                if (!closed && isAlive()) {
                    try {
                        this.logger.warn('[RecordingService] [ffmpeg] still alive -> SIGKILL');
                        rec.ffmpeg.kill('SIGKILL');
                    }
                    catch { }
                    await waitForFfmpegClose(2000);
                }
            }
            catch (e) {
                this.logger.warn(`[RecordingService] stopRecording: ffmpeg shutdown error=${String(e?.message || e)}`);
            }
            try {
                rec.consumer.close();
            }
            catch { }
            try {
                rec.plainTransport.close();
            }
            catch { }
            this.safeUnlink(rec.sdpPath);
            try {
                const st = fs.statSync(rec.filePath);
                this.logger.debug(`[RecordingService] Recording file size bytes=${st.size} path=${rec.filePath}`);
            }
            catch (e) {
                this.logger.warn(`Recording file stat failed: ${String(e?.message || e)}`);
            }
            this.recordings.delete(key);
            return { filePath: rec.filePath, alreadyStopped: false };
        })();
        return await rec.stopping;
    }
    buildAudioSdp(opts) {
        return [
            'v=0',
            `o=- 0 0 IN IP4 ${opts.ip}`,
            's=mediasoup-audio-record',
            `c=IN IP4 ${opts.ip}`,
            't=0 0',
            `m=audio ${opts.port} RTP/AVP ${opts.payloadType}`,
            `a=rtpmap:${opts.payloadType} opus/${opts.clockRate}/${opts.channels}`,
            'a=recvonly',
            '',
        ].join('\n');
    }
};
exports.RecordingService = RecordingService;
exports.RecordingService = RecordingService = RecordingService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [room_service_1.RoomService])
], RecordingService);
//# sourceMappingURL=recording.service.js.map