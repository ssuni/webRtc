"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatPresenceService = void 0;
const common_1 = require("@nestjs/common");
let ChatPresenceService = class ChatPresenceService {
    presence = new Map();
    join(roomId, user) {
        if (!this.presence.has(roomId))
            this.presence.set(roomId, new Map());
        const room = this.presence.get(roomId);
        if (!room)
            return;
        room.set(user.clientId, user);
    }
    leave(roomId, clientId) {
        const room = this.presence.get(roomId);
        if (!room)
            return;
        room.delete(clientId);
        if (room.size === 0)
            this.presence.delete(roomId);
    }
    list(roomId) {
        const room = this.presence.get(roomId);
        const users = room
            ? Array.from(room.values()).sort((a, b) => a.joinedAt - b.joinedAt)
            : [];
        return { roomId, users };
    }
    leaveAll(clientId) {
        for (const [roomId, room] of this.presence.entries()) {
            room.delete(clientId);
            if (room.size === 0)
                this.presence.delete(roomId);
        }
    }
    removeClientEverywhere(clientId) {
        const removed = [];
        for (const [roomId, room] of this.presence.entries()) {
            const user = room.get(clientId);
            if (!user)
                continue;
            room.delete(clientId);
            removed.push({ roomId, user });
            if (room.size === 0)
                this.presence.delete(roomId);
        }
        return removed;
    }
    count(roomId) {
        const room = this.presence.get(roomId);
        return room ? room.size : 0;
    }
};
exports.ChatPresenceService = ChatPresenceService;
exports.ChatPresenceService = ChatPresenceService = __decorate([
    (0, common_1.Injectable)()
], ChatPresenceService);
//# sourceMappingURL=chat-presence.service.js.map