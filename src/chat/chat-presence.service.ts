import { Injectable } from '@nestjs/common';
import type { ChatRoomPresence, ChatUser } from './chat.presence';

@Injectable()
export class ChatPresenceService {
  private readonly presence: Map<string, Map<string, ChatUser>> = new Map();

  join(roomId: string, user: ChatUser) {
    if (!this.presence.has(roomId)) this.presence.set(roomId, new Map());
    const room = this.presence.get(roomId);
    if (!room) return;
    room.set(user.clientId, user);
  }

  leave(roomId: string, clientId: string) {
    const room = this.presence.get(roomId);
    if (!room) return;
    room.delete(clientId);
    if (room.size === 0) this.presence.delete(roomId);
  }

  list(roomId: string): ChatRoomPresence {
    const room = this.presence.get(roomId);
    const users = room
      ? Array.from(room.values()).sort((a, b) => a.joinedAt - b.joinedAt)
      : [];
    return { roomId, users };
  }

  leaveAll(clientId: string) {
    for (const [roomId, room] of this.presence.entries()) {
      room.delete(clientId);
      if (room.size === 0) this.presence.delete(roomId);
    }
  }

  /**
   * clientId가 어떤 룸에 있었는지 찾아서 {roomId, user} 목록을 반환하고 제거합니다.
   * - disconnect(새로고침/탭 종료) 상황에서 사용
   */
  removeClientEverywhere(
    clientId: string,
  ): Array<{ roomId: string; user: ChatUser }> {
    const removed: Array<{ roomId: string; user: ChatUser }> = [];

    for (const [roomId, room] of this.presence.entries()) {
      const user = room.get(clientId);
      if (!user) continue;

      room.delete(clientId);
      removed.push({ roomId, user });

      if (room.size === 0) this.presence.delete(roomId);
    }

    return removed;
  }

  count(roomId: string): number {
    const room = this.presence.get(roomId);
    return room ? room.size : 0;
  }
}
