import { OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
type SocketData = {
    roomId?: string;
    peerId?: string;
};
type TypedSocket = Socket<any, any, any, SocketData>;
import { RoomService } from './room.service';
import { RecordingService } from './recording.service';
import * as dto from './dto';
export declare class WebrtcGateway implements OnGatewayDisconnect {
    private readonly rooms;
    private readonly recording;
    server: Server;
    constructor(rooms: RoomService, recording: RecordingService);
    handleDisconnect(client: TypedSocket): Promise<void>;
    joinRoom(client: TypedSocket, body: dto.JoinRoomReq): Promise<void>;
    getRouterCaps(client: TypedSocket, body?: {
        roomId?: string;
    }): Promise<void>;
    createTransport(client: TypedSocket, body: dto.CreateWebRtcTransportReq): Promise<void>;
    onConnectTransport(client: TypedSocket, body: any): Promise<boolean>;
    produce(client: TypedSocket, body: dto.ProduceReq): Promise<void>;
    getProducers(client: TypedSocket, body?: {
        roomId?: string;
    }): Promise<void>;
    getPeers(client: TypedSocket, body?: {
        roomId?: string;
    }): Promise<void>;
    consume(client: TypedSocket, body: dto.ConsumeReq): Promise<void>;
    startRecording(client: TypedSocket, body: dto.StartRecordingReq): Promise<void>;
    stopRecording(client: TypedSocket, body: dto.StopRecordingReq): Promise<void>;
}
export {};
