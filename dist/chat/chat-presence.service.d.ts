import type { ChatRoomPresence, ChatUser } from './chat.presence';
export declare class ChatPresenceService {
    private readonly presence;
    join(roomId: string, user: ChatUser): void;
    leave(roomId: string, clientId: string): void;
    list(roomId: string): ChatRoomPresence;
    leaveAll(clientId: string): void;
    removeClientEverywhere(clientId: string): Array<{
        roomId: string;
        user: ChatUser;
    }>;
    count(roomId: string): number;
}
