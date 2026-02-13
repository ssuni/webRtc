import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ChatRoomService } from './chat-room.service';
import { ChatPresenceService } from './chat-presence.service';
import type {
  ChatRoomCreateReq,
  ChatRoomCreateRes,
  ChatRoomListRes,
} from './chat.types';
import type {
  ChatJoinRoomReq,
  ChatLeaveRoomReq,
  ChatSendMessageReq,
} from './chat.dto';

// webRtc gateway와 동일한 socket.io 서버(포트/네임스페이스 동일)에서 chat 이벤트만 추가
@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class ChatGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly rooms: ChatRoomService,
    private readonly presence: ChatPresenceService,
  ) {}

  async handleDisconnect(client: Socket) {
    // disconnect(새로고침/탭 종료)에서도 어떤 룸에서 나갔는지 알 수 있도록 presence에서 추적 후 broadcast
    const removed = this.presence.removeClientEverywhere(client.id);

    for (const { roomId, user } of removed) {
      client.to(roomId).emit('chat:userLeft', {
        roomId,
        clientId: client.id,
        nickname: user.nickname,
        reason: 'disconnect',
      });
      this.server.to(roomId).emit('chat:presence', this.presence.list(roomId));

      // ✅ 인원 0명이면 룸 삭제 + 룸 목록 갱신
      if (this.presence.count(roomId) === 0 && this.rooms.exists(roomId)) {
        this.rooms.delete(roomId);
        this.server.emit('chat:rooms', { rooms: this.rooms.listRooms() });
      }
    }
  }

  @SubscribeMessage('chat:listRooms')
  listRooms(@ConnectedSocket() client: Socket) {
    const rooms = this.rooms.listRooms();
    const payload: ChatRoomListRes = { rooms };

    client.emit('chat:rooms', payload);
    return payload;
  }

  @SubscribeMessage('chat:createRoom')
  createRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: ChatRoomCreateReq,
  ) {
    const room = this.rooms.createRoom(body?.name);
    const createdPayload: ChatRoomCreateRes = { room };

    // 생성자에게 응답
    client.emit('chat:roomCreated', createdPayload);

    // 전체에 브로드캐스트(로비 목록 갱신용)
    const listPayload: ChatRoomListRes = { rooms: this.rooms.listRooms() };
    this.server.emit('chat:rooms', listPayload);

    return createdPayload;
  }

  @SubscribeMessage('chat:joinRoom')
  joinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: ChatJoinRoomReq,
  ) {
    const roomId = String(body?.roomId || '').trim();
    const nickname = String(body?.nickname || '').trim();
    if (!roomId) {
      client.emit('chat:error', { message: 'roomId is required' });
      return;
    }

    client.join(roomId);

    // presence 기록
    this.presence.join(roomId, {
      clientId: client.id,
      nickname: nickname || 'anonymous',
      joinedAt: Date.now(),
    });

    // 본인에게 join ack + 현재 참여자 목록
    client.emit('chat:joined', { roomId });
    client.emit('chat:presence', this.presence.list(roomId));

    // 다른 참가자 및 전체에 presence 갱신 broadcast
    client.to(roomId).emit('chat:userJoined', {
      roomId,
      nickname: nickname || 'anonymous',
      clientId: client.id,
    });
    this.server.to(roomId).emit('chat:presence', this.presence.list(roomId));
  }

  @SubscribeMessage('chat:leaveRoom')
  leaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: ChatLeaveRoomReq,
  ) {
    const roomId = String(body?.roomId || '').trim();
    if (!roomId) return;

    // leave 전에 user 정보 확보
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

    // ✅ 인원 0명이면 룸 삭제 + 룸 목록 갱신
    if (this.presence.count(roomId) === 0 && this.rooms.exists(roomId)) {
      this.rooms.delete(roomId);
      this.server.emit('chat:rooms', { rooms: this.rooms.listRooms() });
    }
  }

  @SubscribeMessage('chat:sendMessage')
  sendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: ChatSendMessageReq,
  ) {
    const roomId = String(body?.roomId || '').trim();
    const nickname = String(body?.nickname || '').trim() || 'anonymous';
    const text = String(body?.text || '');

    if (!roomId) {
      client.emit('chat:error', { message: 'roomId is required' });
      return;
    }
    if (!text.trim()) return;

    const payload = {
      roomId,
      nickname,
      text,
      ts: Date.now(),
      senderClientId: client.id,
    };

    // 본인 포함 룸 전체 브로드캐스트
    this.server.to(roomId).emit('chat:message', payload);
  }

  @SubscribeMessage('chat:audioMessage')
  audioMessage(@ConnectedSocket() client: Socket, @MessageBody() body: any) {
    const roomId = String(body?.roomId || '').trim();
    if (!roomId) return;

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

    if (!payload.audio.url) return;

    this.server.to(roomId).emit('chat:message', payload);
  }
}
