import { Injectable } from '@nestjs/common';
import { ChatRoom } from './chat.types';

@Injectable()
export class ChatRoomService {
  private readonly rooms = new Map<string, ChatRoom>();

  listRooms(): ChatRoom[] {
    return Array.from(this.rooms.values())
      .map((r) => ({ ...r, createdAt: Number((r as any).createdAt) || 0 }))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  exists(roomId: string): boolean {
    return this.rooms.has(roomId);
  }

  get(roomId: string): ChatRoom | undefined {
    return this.rooms.get(roomId);
  }

  delete(roomId: string): boolean {
    return this.rooms.delete(roomId);
  }

  createRoom(name: string): ChatRoom {
    const trimmed = String(name || '').trim();
    if (!trimmed) throw new Error('룸 이름을 입력해 주세요.');

    const id = trimmed; // 지금은 name === id 로 간단히
    if (this.rooms.has(id)) throw new Error('이미 존재하는 룸입니다.');

    const room: ChatRoom = { id, name: trimmed, createdAt: Date.now() };
    this.rooms.set(id, room);
    return room;
  }
}
