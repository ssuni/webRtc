"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatGateway = void 0;
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const chat_room_service_1 = require("./chat-room.service");
const chat_presence_service_1 = require("./chat-presence.service");
let ChatGateway = class ChatGateway {
    rooms;
    presence;
    server;
    constructor(rooms, presence) {
        this.rooms = rooms;
        this.presence = presence;
    }
    async handleDisconnect(client) {
        const removed = this.presence.removeClientEverywhere(client.id);
        for (const { roomId, user } of removed) {
            client.to(roomId).emit('chat:userLeft', {
                roomId,
                clientId: client.id,
                nickname: user.nickname,
                reason: 'disconnect',
            });
            this.server.to(roomId).emit('chat:presence', this.presence.list(roomId));
            if (this.presence.count(roomId) === 0 && this.rooms.exists(roomId)) {
                this.rooms.delete(roomId);
                this.server.emit('chat:rooms', { rooms: this.rooms.listRooms() });
            }
        }
    }
    listRooms(client) {
        const rooms = this.rooms.listRooms();
        const payload = { rooms };
        client.emit('chat:rooms', payload);
        return payload;
    }
    createRoom(client, body) {
        const room = this.rooms.createRoom(body?.name);
        const createdPayload = { room };
        client.emit('chat:roomCreated', createdPayload);
        const listPayload = { rooms: this.rooms.listRooms() };
        this.server.emit('chat:rooms', listPayload);
        return createdPayload;
    }
    joinRoom(client, body) {
        const roomId = String(body?.roomId || '').trim();
        const nickname = String(body?.nickname || '').trim();
        if (!roomId) {
            client.emit('chat:error', { message: 'roomId is required' });
            return;
        }
        client.join(roomId);
        this.presence.join(roomId, {
            clientId: client.id,
            nickname: nickname || 'anonymous',
            joinedAt: Date.now(),
        });
        client.emit('chat:joined', { roomId });
        client.emit('chat:presence', this.presence.list(roomId));
        client.to(roomId).emit('chat:userJoined', {
            roomId,
            nickname: nickname || 'anonymous',
            clientId: client.id,
        });
        this.server.to(roomId).emit('chat:presence', this.presence.list(roomId));
    }
    leaveRoom(client, body) {
        const roomId = String(body?.roomId || '').trim();
        if (!roomId)
            return;
        const before = this.presence.list(roomId);
        const me = before.users.find((u) => u.clientId === client.id);
        client.leave(roomId);
        this.presence.leave(roomId, client.id);
        client.emit('chat:left', { roomId });
        client.to(roomId).emit('chat:userLeft', {
            roomId,
            clientId: client.id,
            nickname: me?.nickname ?? 'anonymous',
            reason: 'leave',
        });
        this.server.to(roomId).emit('chat:presence', this.presence.list(roomId));
        if (this.presence.count(roomId) === 0 && this.rooms.exists(roomId)) {
            this.rooms.delete(roomId);
            this.server.emit('chat:rooms', { rooms: this.rooms.listRooms() });
        }
    }
    sendMessage(client, body) {
        const roomId = String(body?.roomId || '').trim();
        const nickname = String(body?.nickname || '').trim() || 'anonymous';
        const text = String(body?.text || '');
        if (!roomId) {
            client.emit('chat:error', { message: 'roomId is required' });
            return;
        }
        if (!text.trim())
            return;
        const payload = {
            roomId,
            nickname,
            text,
            ts: Date.now(),
            senderClientId: client.id,
        };
        this.server.to(roomId).emit('chat:message', payload);
    }
    audioMessage(client, body) {
        const roomId = String(body?.roomId || '').trim();
        if (!roomId)
            return;
        const payload = {
            roomId,
            nickname: String(body?.nickname || '').trim() || 'anonymous',
            ts: Number(body?.ts) || Date.now(),
            senderClientId: String(body?.senderClientId || client.id),
            type: 'audio',
            audio: {
                url: String(body?.audio?.url || body?.url || ''),
                mimeType: String(body?.audio?.mimeType || body?.mimeType || ''),
                sizeBytes: Number(body?.audio?.sizeBytes || body?.sizeBytes || 0),
                fileName: String(body?.audio?.fileName || body?.fileName || ''),
            },
        };
        if (!payload.audio.url)
            return;
        this.server.to(roomId).emit('chat:message', payload);
    }
};
exports.ChatGateway = ChatGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], ChatGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('chat:listRooms'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "listRooms", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('chat:createRoom'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "createRoom", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('chat:joinRoom'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "joinRoom", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('chat:leaveRoom'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "leaveRoom", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('chat:sendMessage'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "sendMessage", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('chat:audioMessage'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "audioMessage", null);
exports.ChatGateway = ChatGateway = __decorate([
    (0, websockets_1.WebSocketGateway)({ cors: { origin: true, credentials: true } }),
    __metadata("design:paramtypes", [chat_room_service_1.ChatRoomService,
        chat_presence_service_1.ChatPresenceService])
], ChatGateway);
//# sourceMappingURL=chat.gateway.js.map