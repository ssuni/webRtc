import * as mediasoup from 'mediasoup';
export type JoinRoomReq = {
    roomId: string;
    peerId: string;
};
export type CreateWebRtcTransportReq = {
    roomId: string;
    peerId: string;
    direction: 'send' | 'recv';
};
export type ConnectTransportReq = {
    roomId: string;
    peerId: string;
    transportId: string;
    dtlsParameters: any;
};
export type ProduceReq = {
    roomId: string;
    peerId: string;
    transportId: string;
    kind: 'audio';
    rtpParameters: mediasoup.types.RtpCapabilities;
};
export type ConsumeReq = {
    roomId: string;
    peerId: string;
    transportId: string;
    producerId: string;
    rtpCapabilities: mediasoup.types.RtpCapabilities;
};
export type StartRecordingReq = {
    roomId: string;
    peerId: string;
};
export type StopRecordingReq = {
    roomId: string;
    peerId: string;
};
