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
exports.WebrtcGateway = void 0;
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const room_service_1 = require("./room.service");
const recording_service_1 = require("./recording.service");
const dto = __importStar(require("./dto"));
let WebrtcGateway = class WebrtcGateway {
    rooms;
    recording;
    server;
    constructor(rooms, recording) {
        this.rooms = rooms;
        this.recording = recording;
    }
    async handleDisconnect(client) {
        const roomId = client.data.roomId;
        const peerId = client.data.peerId;
        if (roomId && peerId) {
            await this.rooms.closePeer(roomId, peerId);
            client.leave(roomId);
            this.server.to(roomId).emit('peerLeft', { peerId });
        }
    }
    async joinRoom(client, body) {
        const { roomId, peerId } = body;
        client.data.roomId = roomId;
        client.data.peerId = peerId;
        await this.rooms.getOrCreateRoom(roomId);
        this.rooms.getOrCreatePeer(this.rooms.getRoom(roomId), peerId);
        client.join(roomId);
        client.emit('joined', { roomId, peerId });
        client.to(roomId).emit('peerJoined', { peerId });
    }
    async getRouterCaps(client, body) {
        const roomId = body?.roomId ?? client.data.roomId;
        if (!roomId) {
            client.emit('routerRtpCapabilitiesError', { message: 'Room not found' });
            return;
        }
        try {
            const caps = await this.rooms.getRouterRtpCapabilities(roomId);
            client.emit('routerRtpCapabilities', caps);
        }
        catch (e) {
            client.emit('routerRtpCapabilitiesError', {
                message: String(e?.message || e),
            });
        }
    }
    async createTransport(client, body) {
        const { roomId, peerId, direction } = body;
        const params = await this.rooms.createWebRtcTransport(roomId, peerId);
        client.emit('webRtcTransportCreated', params);
    }
    async onConnectTransport(client, body) {
        const { roomId, peerId, transportId, dtlsParameters } = body;
        await this.rooms.connectTransport(roomId, peerId, transportId, dtlsParameters);
        client.emit('transportConnected', { transportId });
        return true;
    }
    async produce(client, body) {
        const { roomId, peerId, transportId, rtpParameters } = body;
        const producerId = await this.rooms.produceAudio(roomId, peerId, transportId, rtpParameters);
        client.emit('produced', { producerId });
        client
            .to(roomId)
            .emit('newProducer', { producerId, peerId, kind: 'audio' });
    }
    async getProducers(client, body) {
        const roomId = body?.roomId ?? client.data.roomId;
        if (!roomId) {
            client.emit('producers', []);
            return;
        }
        const list = await this.rooms.listProducers(roomId);
        client.emit('producers', list);
    }
    async getPeers(client, body) {
        const roomId = body?.roomId ?? client.data.roomId;
        if (!roomId) {
            client.emit('peers', { peers: [] });
            return;
        }
        const peers = this.rooms.getPeers(roomId);
        client.emit('peers', { peers });
    }
    async consume(client, body) {
        const { roomId, peerId, transportId, producerId, rtpCapabilities } = body;
        const consumerParams = await this.rooms.consumeAudio(roomId, peerId, transportId, producerId, rtpCapabilities);
        client.emit('consumed', consumerParams);
    }
    async startRecording(client, body) {
        const { roomId, peerId } = body;
        try {
            const result = await this.recording.startRecording(roomId, peerId);
            client.emit('recordingStarted', result);
        }
        catch (e) {
            client.emit('recordingError', {
                message: String(e?.message || e),
            });
        }
    }
    async stopRecording(client, body) {
        const { roomId, peerId } = body;
        try {
            const result = await this.recording.stopRecording(roomId, peerId);
            client.emit('recordingStopped', result);
        }
        catch (e) {
            client.emit('recordingError', {
                message: String(e?.message || e),
            });
        }
    }
};
exports.WebrtcGateway = WebrtcGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], WebrtcGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('joinRoom'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "joinRoom", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('getRouterRtpCapabilities'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "getRouterCaps", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('createWebRtcTransport'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "createTransport", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('connectTransport'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "onConnectTransport", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('produce'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "produce", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('getProducers'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "getProducers", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('getPeers'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "getPeers", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('consume'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "consume", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('startRecording'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "startRecording", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('stopRecording'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WebrtcGateway.prototype, "stopRecording", null);
exports.WebrtcGateway = WebrtcGateway = __decorate([
    (0, websockets_1.WebSocketGateway)({
        cors: { origin: true, credentials: true },
    }),
    __metadata("design:paramtypes", [room_service_1.RoomService,
        recording_service_1.RecordingService])
], WebrtcGateway);
//# sourceMappingURL=webrtc.gateway.js.map