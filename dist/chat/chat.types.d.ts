export type ChatRoom = {
    id: string;
    name: string;
    createdAt: number;
};
export type ChatRoomCreateReq = {
    name: string;
};
export type ChatRoomCreateRes = {
    room: ChatRoom;
};
export type ChatRoomListRes = {
    rooms: ChatRoom[];
};
