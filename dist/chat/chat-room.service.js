"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatRoomService = void 0;
const common_1 = require("@nestjs/common");
let ChatRoomService = class ChatRoomService {
    rooms = new Map();
    listRooms() {
        return Array.from(this.rooms.values())
            .map((r) => ({ ...r, createdAt: Number(r.createdAt) || 0 }))
            .sort((a, b) => b.createdAt - a.createdAt);
    }
    exists(roomId) {
        return this.rooms.has(roomId);
    }
    get(roomId) {
        return this.rooms.get(roomId);
    }
    delete(roomId) {
        return this.rooms.delete(roomId);
    }
    createRoom(name) {
        const trimmed = String(name || '').trim();
        if (!trimmed)
            throw new Error('룸 이름을 입력해 주세요.');
        const id = trimmed;
        if (this.rooms.has(id))
            throw new Error('이미 존재하는 룸입니다.');
        const room = { id, name: trimmed, createdAt: Date.now() };
        this.rooms.set(id, room);
        return room;
    }
};
exports.ChatRoomService = ChatRoomService;
exports.ChatRoomService = ChatRoomService = __decorate([
    (0, common_1.Injectable)()
], ChatRoomService);
//# sourceMappingURL=chat-room.service.js.map