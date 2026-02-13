export declare class RoomService {
    private readonly logger;
    private rooms;
    private mediasoupWorker;
    private workerInitPromise;
    private getOrCreateWorker;
    private createRouter;
    getRoom(roomId: string): {
        router: any;
        peers: Map<string, {
            transports: Map<string, any>;
            producers: Map<string, any>;
            consumers: Map<string, any>;
        }>;
    } | undefined;
    getOrCreateRoom(roomId: string): Promise<{
        router: any;
        peers: Map<any, any>;
    }>;
    getOrCreatePeer(room: any, peerId: string): any;
    getRouterRtpCapabilities(roomId: string): Promise<any>;
    createWebRtcTransport(roomId: string, peerId: string): Promise<{
        id: any;
        iceParameters: any;
        iceCandidates: any;
        dtlsParameters: any;
    }>;
    connectTransport(roomId: string, peerId: string, transportId: string, dtlsParameters: any): Promise<boolean>;
    produceAudio(roomId: string, peerId: string, transportId: string, rtpParameters: any): Promise<any>;
    consumeAudio(roomId: string, peerId: string, transportId: string, producerId: string, rtpCapabilities: any): Promise<{
        id: any;
        producerId: string;
        kind: any;
        rtpParameters: any;
    }>;
    listProducers(roomId: string): Promise<{
        producerId: string;
        ownerPeerId: string;
        kind: string;
    }[]>;
    produce(roomId: string, peerId: string, transportId: string, kind: 'audio' | 'video', rtpParameters: any): Promise<{
        producerId: any;
    }>;
    getProducers(roomId: string): Promise<{
        producerId: string;
        ownerPeerId: string;
        kind: string;
    }[]>;
    getPeers(roomId: string): string[];
    consume(roomId: string, peerId: string, transportId: string, producerId: string, rtpCapabilities: any): Promise<{
        id: any;
        producerId: string;
        kind: any;
        rtpParameters: any;
    }>;
    closePeer(roomId: string, peerId: string): void;
}
