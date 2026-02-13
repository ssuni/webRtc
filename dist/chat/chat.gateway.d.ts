import { OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ChatRoomService } from './chat-room.service';
import { ChatPresenceService } from './chat-presence.service';
import type { ChatRoomCreateReq, ChatRoomCreateRes, ChatRoomListRes } from './chat.types';
import type { ChatJoinRoomReq, ChatLeaveRoomReq, ChatSendMessageReq } from './chat.dto';
export declare class ChatGateway implements OnGatewayDisconnect {
    private readonly rooms;
    private readonly presence;
    server: Server;
    constructor(rooms: ChatRoomService, presence: ChatPresenceService);
    handleDisconnect(client: Socket): Promise<void>;
    listRooms(client: Socket): ChatRoomListRes;
    createRoom(client: Socket, body: ChatRoomCreateReq): ChatRoomCreateRes;
    joinRoom(client: Socket, body: ChatJoinRoomReq): void;
    leaveRoom(client: Socket, body: ChatLeaveRoomReq): void;
    sendMessage(client: Socket, body: ChatSendMessageReq): void;
    audioMessage(client: Socket, body: any): void;
}
