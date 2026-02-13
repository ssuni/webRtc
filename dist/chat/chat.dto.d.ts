export type ChatJoinRoomReq = {
    roomId: string;
    nickname?: string;
};
export type ChatLeaveRoomReq = {
    roomId: string;
};
export type ChatSendMessageReq = {
    roomId: string;
    nickname?: string;
    text: string;
    clientId?: string;
};
