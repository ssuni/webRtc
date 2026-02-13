"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var RoomService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RoomService = void 0;
const common_1 = require("@nestjs/common");
let RoomService = RoomService_1 = class RoomService {
    logger = new common_1.Logger(RoomService_1.name);
    rooms = new Map();
    mediasoupWorker = null;
    workerInitPromise = null;
    async getOrCreateWorker() {
        if (this.mediasoupWorker)
            return this.mediasoupWorker;
        if (this.workerInitPromise)
            return this.workerInitPromise;
        this.workerInitPromise = (async () => {
            const mediasoup = require('mediasoup');
            const worker = await mediasoup.createWorker({
                logLevel: process.env.MEDIASOUP_LOG_LEVEL || 'warn',
                logTags: ['info', 'ice', 'dtls', 'rtp', 'srtp', 'rtcp'],
                rtcMinPort: Number(process.env.MEDIASOUP_RTC_MIN_PORT || 40000),
                rtcMaxPort: Number(process.env.MEDIASOUP_RTC_MAX_PORT || 49999),
            });
            worker.on('died', () => {
                this.logger.error('[mediasoup] worker died, exiting in 2s...');
                setTimeout(() => process.exit(1), 2000);
            });
            this.mediasoupWorker = worker;
            this.logger.log('[mediasoup] worker created');
            return worker;
        })();
        return this.workerInitPromise;
    }
    async createRouter() {
        const worker = await this.getOrCreateWorker();
        const mediaCodecs = [
            {
                kind: 'audio',
                mimeType: 'audio/opus',
                clockRate: 48000,
                channels: 2,
            },
        ];
        const router = await worker.createRouter({ mediaCodecs });
        this.logger.log('[mediasoup] router created');
        return router;
    }
    getRoom(roomId) {
        return this.rooms.get(roomId);
    }
    async getOrCreateRoom(roomId) {
        const existing = this.rooms.get(roomId);
        if (existing)
            return existing;
        const router = await this.createRouter();
        const room = {
            router,
            peers: new Map(),
        };
        this.rooms.set(roomId, room);
        return room;
    }
    getOrCreatePeer(room, peerId) {
        let peer = room.peers.get(peerId);
        if (peer)
            return peer;
        peer = {
            transports: new Map(),
            producers: new Map(),
            consumers: new Map(),
        };
        room.peers.set(peerId, peer);
        return peer;
    }
    async getRouterRtpCapabilities(roomId) {
        const room = await this.getOrCreateRoom(roomId);
        return room.router.rtpCapabilities;
    }
    async createWebRtcTransport(roomId, peerId) {
        const room = await this.getOrCreateRoom(roomId);
        const peer = this.getOrCreatePeer(room, peerId);
        const os = require('os');
        const envAnnounced = process.env.ANNOUNCED_IP && process.env.ANNOUNCED_IP.trim()
            ? process.env.ANNOUNCED_IP.trim()
            : '';
        const detectedLanIp = (() => {
            try {
                const ifaces = os.networkInterfaces?.() || {};
                for (const name of Object.keys(ifaces)) {
                    for (const net of ifaces[name] || []) {
                        if (net &&
                            net.family === 'IPv4' &&
                            !net.internal &&
                            typeof net.address === 'string') {
                            return net.address;
                        }
                    }
                }
            }
            catch {
            }
            return '';
        })();
        const announcedIp = envAnnounced || detectedLanIp || '127.0.0.1';
        if (!envAnnounced) {
            this.logger.warn(`[createWebRtcTransport] ANNOUNCED_IP is not set. Auto-detected announcedIp=${announcedIp}. ` +
                `If clients cannot connect (ICE failed), set ANNOUNCED_IP explicitly to your server's LAN IP (e.g., 192.168.x.x).`);
        }
        if (announcedIp === '127.0.0.1') {
            this.logger.warn(`[createWebRtcTransport] announcedIp is 127.0.0.1. This ONLY works for same-machine localhost clients. ` +
                `For phones/other PCs on the same Wi‑Fi, set ANNOUNCED_IP to the server LAN IP (e.g., 192.168.x.x).`);
        }
        const transport = await room.router.createWebRtcTransport({
            listenIps: [{ ip: '0.0.0.0', announcedIp }],
            enableUdp: true,
            enableTcp: true,
            preferUdp: true,
        });
        peer.transports.set(transport.id, transport);
        this.logger.log(`[createWebRtcTransport] room=${roomId} peer=${peerId} transport=${transport.id} listenIp=${transport?.tuple?.localIp || 'n/a'} announcedIp=${announcedIp || 'none'} iceCandidates=${transport.iceCandidates?.length ?? 0}`);
        try {
            const cands = (transport.iceCandidates || []).map((c) => ({
                protocol: c.protocol,
                ip: c.ip,
                port: c.port,
                type: c.type,
            }));
            this.logger.log(`[createWebRtcTransport] iceCandidates detail room=${roomId} peer=${peerId} transport=${transport.id} ` +
                `candidates=${JSON.stringify(cands)}`);
        }
        catch {
        }
        transport.on('icestatechange', (iceState) => {
            this.logger.log(`[transport] iceStateChange room=${roomId} peer=${peerId} transport=${transport.id} iceState=${iceState}`);
        });
        transport.on('dtlsstatechange', (dtlsState) => {
            this.logger.log(`[transport] dtlsStateChange room=${roomId} peer=${peerId} transport=${transport.id} dtlsState=${dtlsState}`);
        });
        transport.on('iceselectedtuplechange', (tuple) => {
            const local = tuple?.localIp && tuple?.localPort
                ? `${tuple.localIp}:${tuple.localPort}`
                : 'n/a';
            const remote = tuple?.remoteIp && tuple?.remotePort
                ? `${tuple.remoteIp}:${tuple.remotePort}`
                : 'n/a';
            const protocol = tuple?.protocol || 'n/a';
            this.logger.log(`[transport] iceSelectedTuple room=${roomId} peer=${peerId} transport=${transport.id} local=${local} remote=${remote} protocol=${protocol}`);
        });
        transport.on('close', () => {
            this.logger.log(`[transport] close room=${roomId} peer=${peerId} transport=${transport.id}`);
            peer.transports.delete(transport.id);
        });
        return {
            id: transport.id,
            iceParameters: transport.iceParameters,
            iceCandidates: transport.iceCandidates,
            dtlsParameters: transport.dtlsParameters,
        };
    }
    async connectTransport(roomId, peerId, transportId, dtlsParameters) {
        const room = await this.getOrCreateRoom(roomId);
        const peer = this.getOrCreatePeer(room, peerId);
        const transport = peer.transports.get(transportId);
        if (!transport)
            throw new Error(`Transport not found: ${transportId}`);
        this.logger.log(`[connectTransport] room=${roomId} peer=${peerId} transport=${transportId} dtlsFingerprints=${dtlsParameters?.fingerprints?.[0]?.algorithm || 'n/a'}:${dtlsParameters?.fingerprints?.[0]?.value?.slice?.(0, 8) || ''}...`);
        await transport.connect({ dtlsParameters });
        this.logger.log(`[connectTransport] room=${roomId} peer=${peerId} transport=${transportId} dtls=connected`);
        this.logger.log(`[connectTransport] state room=${roomId} peer=${peerId} transport=${transportId} iceState=${transport.iceState} dtlsState=${transport.dtlsState}`);
        return true;
    }
    async produceAudio(roomId, peerId, transportId, rtpParameters) {
        const res = await this.produce(roomId, peerId, transportId, 'audio', rtpParameters);
        return res.producerId;
    }
    async consumeAudio(roomId, peerId, transportId, producerId, rtpCapabilities) {
        return this.consume(roomId, peerId, transportId, producerId, rtpCapabilities);
    }
    listProducers(roomId) {
        return this.getProducers(roomId);
    }
    async produce(roomId, peerId, transportId, kind, rtpParameters) {
        const room = await this.getOrCreateRoom(roomId);
        const peer = this.getOrCreatePeer(room, peerId);
        const transport = peer.transports.get(transportId);
        if (!transport)
            throw new Error(`Transport not found: ${transportId}`);
        const producer = await transport.produce({ kind, rtpParameters });
        peer.producers.set(producer.id, producer);
        this.logger.log(`[produce${kind === 'audio' ? 'Audio' : 'Video'}] room=${roomId} peer=${peerId} transport=${transportId} producer=${producer.id}`);
        producer.on('close', () => {
            this.logger.log(`[producer] close room=${roomId} peer=${peerId} producer=${producer.id}`);
            peer.producers.delete(producer.id);
        });
        return { producerId: producer.id };
    }
    async getProducers(roomId) {
        const room = await this.getOrCreateRoom(roomId);
        const list = [];
        for (const [ownerPeerId, p] of room.peers.entries()) {
            for (const prod of p.producers.values()) {
                list.push({ producerId: prod.id, ownerPeerId, kind: prod.kind });
            }
        }
        return list;
    }
    getPeers(roomId) {
        const room = this.rooms.get(roomId);
        if (!room)
            return [];
        return Array.from(room.peers.keys());
    }
    async consume(roomId, peerId, transportId, producerId, rtpCapabilities) {
        const room = await this.getOrCreateRoom(roomId);
        const peer = this.getOrCreatePeer(room, peerId);
        const transport = peer.transports.get(transportId);
        if (!transport)
            throw new Error(`Transport not found: ${transportId}`);
        if (!room.router.canConsume({ producerId, rtpCapabilities })) {
            throw new Error(`Cannot consume producer=${producerId} with given rtpCapabilities`);
        }
        const consumer = await transport.consume({
            producerId,
            rtpCapabilities,
            paused: false,
        });
        peer.consumers.set(consumer.id, consumer);
        consumer.on('transportclose', () => {
            peer.consumers.delete(consumer.id);
        });
        consumer.on('producerclose', () => {
            peer.consumers.delete(consumer.id);
            try {
                consumer.close();
            }
            catch { }
        });
        return {
            id: consumer.id,
            producerId,
            kind: consumer.kind,
            rtpParameters: consumer.rtpParameters,
        };
    }
    closePeer(roomId, peerId) {
        const room = this.rooms.get(roomId);
        if (!room)
            return;
        const peer = room.peers.get(peerId);
        if (!peer)
            return;
        for (const c of peer.consumers.values()) {
            try {
                c.close();
            }
            catch { }
        }
        peer.consumers.clear();
        for (const p of peer.producers.values()) {
            try {
                p.close();
            }
            catch { }
        }
        peer.producers.clear();
        for (const t of peer.transports.values()) {
            try {
                t.close();
            }
            catch { }
        }
        peer.transports.clear();
        room.peers.delete(peerId);
        if (room.peers.size === 0) {
            this.rooms.delete(roomId);
        }
    }
};
exports.RoomService = RoomService;
exports.RoomService = RoomService = RoomService_1 = __decorate([
    (0, common_1.Injectable)()
], RoomService);
//# sourceMappingURL=room.service.js.map