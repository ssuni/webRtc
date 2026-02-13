import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

type SocketData = {
  roomId?: string;
  peerId?: string;
};

type TypedSocket = Socket<any, any, any, SocketData>;

import { RoomService } from './room.service';
import { RecordingService } from './recording.service';
import * as dto from './dto';

@WebSocketGateway({
  cors: { origin: true, credentials: true },
})
export class WebrtcGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly rooms: RoomService,
    private readonly recording: RecordingService,
  ) {}

  async handleDisconnect(client: TypedSocket) {
    const roomId = client.data.roomId;
    const peerId = client.data.peerId;
    if (roomId && peerId) {
      await this.rooms.closePeer(roomId, peerId);
      client.leave(roomId);
      this.server.to(roomId).emit('peerLeft', { peerId });
    }
  }

  @SubscribeMessage('joinRoom')
  async joinRoom(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: dto.JoinRoomReq,
  ) {
    const { roomId, peerId } = body;
    client.data.roomId = roomId;
    client.data.peerId = peerId;

    await this.rooms.getOrCreateRoom(roomId);
    this.rooms.getOrCreatePeer(this.rooms.getRoom(roomId)!, peerId);

    client.join(roomId);
    client.emit('joined', { roomId, peerId });

    // 다른 참가자에게 알림
    client.to(roomId).emit('peerJoined', { peerId });
  }

  @SubscribeMessage('getRouterRtpCapabilities')
  async getRouterCaps(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body?: { roomId?: string },
  ) {
    const roomId = body?.roomId ?? client.data.roomId;
    if (!roomId) {
      client.emit('routerRtpCapabilitiesError', { message: 'Room not found' });
      return;
    }

    try {
      const caps = await this.rooms.getRouterRtpCapabilities(roomId);
      client.emit('routerRtpCapabilities', caps);
    } catch (e) {
      client.emit('routerRtpCapabilitiesError', {
        message: String(e?.message || e),
      });
    }
  }

  @SubscribeMessage('createWebRtcTransport')
  async createTransport(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: dto.CreateWebRtcTransportReq,
  ) {
    const { roomId, peerId, direction } = body; // ✅ direction 선언

    // ✅ RoomService가 아직 2개 인자만 받으니 direction은 넘기지 않음
    const params = await this.rooms.createWebRtcTransport(roomId, peerId);

    // ✅ 응답에는 direction을 포함해서 프론트가 send/recv 구분 가능

    client.emit('webRtcTransportCreated', params);
  }

  @SubscribeMessage('connectTransport')
  async onConnectTransport(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: any,
  ) {
    const { roomId, peerId, transportId, dtlsParameters } = body;

    await this.rooms.connectTransport(
      roomId,
      peerId,
      transportId,
      dtlsParameters,
    );

    // ✅ keep legacy event-based flow for the current React client (once('transportConnected'))
    client.emit('transportConnected', { transportId });

    // ✅ also supports socket.io ack if the client sends a callback
    return true;
  }
  // @SubscribeMessage('connectTransport')
  // async connectTransport(
  //   @ConnectedSocket() client: TypedSocket,
  //   @MessageBody() body: dto.ConnectTransportReq,
  // ) {
  //   const { roomId, peerId, transportId, dtlsParameters } = body;
  //   await this.rooms.connectTransport(
  //     roomId,
  //     peerId,
  //     transportId,
  //     dtlsParameters,
  //   );
  //   client.emit('transportConnected', { transportId });
  // }

  @SubscribeMessage('produce')
  async produce(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: dto.ProduceReq,
  ) {
    const { roomId, peerId, transportId, rtpParameters } = body;
    const producerId = await this.rooms.produceAudio(
      roomId,
      peerId,
      transportId,
      rtpParameters,
    );

    // 본인에게 응답
    client.emit('produced', { producerId });

    // 다른 피어들에게 새 producer 알림 (이걸로 consume 트리거)
    client
      .to(roomId)
      .emit('newProducer', { producerId, peerId, kind: 'audio' });
  }

  @SubscribeMessage('getProducers')
  async getProducers(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body?: { roomId?: string },
  ) {
    const roomId = body?.roomId ?? client.data.roomId;
    if (!roomId) {
      client.emit('producers', []);
      return;
    }

    const list = await this.rooms.listProducers(roomId);
    client.emit('producers', list);
  }

  @SubscribeMessage('getPeers')
  async getPeers(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body?: { roomId?: string },
  ) {
    const roomId = body?.roomId ?? client.data.roomId;
    if (!roomId) {
      client.emit('peers', { peers: [] });
      return;
    }

    const peers = this.rooms.getPeers(roomId);
    client.emit('peers', { peers });
  }

  @SubscribeMessage('consume')
  async consume(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: dto.ConsumeReq,
  ) {
    const { roomId, peerId, transportId, producerId, rtpCapabilities } = body;
    const consumerParams = await this.rooms.consumeAudio(
      roomId,
      peerId,
      transportId,
      producerId,
      rtpCapabilities,
    );
    client.emit('consumed', consumerParams);
  }

  @SubscribeMessage('startRecording')
  async startRecording(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: dto.StartRecordingReq,
  ) {
    const { roomId, peerId } = body;

    try {
      const result = await this.recording.startRecording(roomId, peerId);
      client.emit('recordingStarted', result);
    } catch (e) {
      client.emit('recordingError', {
        message: String(e?.message || e),
      });
    }
  }

  @SubscribeMessage('stopRecording')
  async stopRecording(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() body: dto.StopRecordingReq,
  ) {
    const { roomId, peerId } = body;

    try {
      const result = await this.recording.stopRecording(roomId, peerId);
      client.emit('recordingStopped', result);
    } catch (e) {
      client.emit('recordingError', {
        message: String(e?.message || e),
      });
    }
  }
}
