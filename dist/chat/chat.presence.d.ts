export type ChatUser = {
    clientId: string;
    nickname: string;
    joinedAt: number;
};
export type ChatRoomPresence = {
    roomId: string;
    users: ChatUser[];
};
