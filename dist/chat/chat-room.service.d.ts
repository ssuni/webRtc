import { ChatRoom } from './chat.types';
export declare class ChatRoomService {
    private readonly rooms;
    listRooms(): ChatRoom[];
    exists(roomId: string): boolean;
    get(roomId: string): ChatRoom | undefined;
    delete(roomId: string): boolean;
    createRoom(name: string): ChatRoom;
}
