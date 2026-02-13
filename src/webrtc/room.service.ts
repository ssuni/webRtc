import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class RoomService {
  private readonly logger = new Logger(RoomService.name);

  // roomId -> { router, peers: Map<peerId, PeerState> }
  private rooms = new Map<
    string,
    {
      router: any;
      peers: Map<
        string,
        {
          transports: Map<string, any>;
          producers: Map<string, any>;
          consumers: Map<string, any>;
        }
      >;
    }
  >();

  // -----------------------------
  // mediasoup bootstrap (self-contained)
  // -----------------------------
  private mediasoupWorker: any | null = null;
  private workerInitPromise: Promise<any> | null = null;

  private async getOrCreateWorker() {
    if (this.mediasoupWorker) return this.mediasoupWorker;
    if (this.workerInitPromise) return this.workerInitPromise;

    this.workerInitPromise = (async () => {
      // Lazy-load to avoid import/type issues

      const mediasoup = require('mediasoup');

      const worker = await mediasoup.createWorker({
        logLevel: process.env.MEDIASOUP_LOG_LEVEL || 'warn',
        logTags: ['info', 'ice', 'dtls', 'rtp', 'srtp', 'rtcp'],
        rtcMinPort: Number(process.env.MEDIASOUP_RTC_MIN_PORT || 40000),
        rtcMaxPort: Number(process.env.MEDIASOUP_RTC_MAX_PORT || 49999),
      });

      worker.on('died', () => {
        this.logger.error('[mediasoup] worker died, exiting in 2s...');
        setTimeout(() => process.exit(1), 2000);
      });

      this.mediasoupWorker = worker;
      this.logger.log('[mediasoup] worker created');
      return worker;
    })();

    return this.workerInitPromise;
  }

  private async createRouter() {
    const worker = await this.getOrCreateWorker();

    // Minimal codecs for this project (audio-only). Add video codecs if you need video.
    const mediaCodecs = [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
    ];

    const router = await worker.createRouter({ mediaCodecs });
    this.logger.log('[mediasoup] router created');
    return router;
  }

  // -----------------------------
  // Room / Peer helpers
  // -----------------------------
  getRoom(roomId: string) {
    return this.rooms.get(roomId);
  }

  async getOrCreateRoom(roomId: string) {
    const existing = this.rooms.get(roomId);
    if (existing) return existing;

    const router = await this.createRouter();

    const room = {
      router,
      peers: new Map(),
    };

    this.rooms.set(roomId, room);
    return room;
  }

  getOrCreatePeer(room: any, peerId: string) {
    let peer = room.peers.get(peerId);
    if (peer) return peer;

    peer = {
      transports: new Map<string, any>(),
      producers: new Map<string, any>(),
      consumers: new Map<string, any>(),
    };

    room.peers.set(peerId, peer);
    return peer;
  }

  // -----------------------------
  // Public APIs used by Gateway
  // -----------------------------

  /**
   * Return router RTP capabilities for the room.
   */
  async getRouterRtpCapabilities(roomId: string) {
    const room = await this.getOrCreateRoom(roomId);
    return room.router.rtpCapabilities;
  }

  /**
   * Create a WebRTC transport for a peer (send/recv).
   */
  async createWebRtcTransport(roomId: string, peerId: string) {
    const room = await this.getOrCreateRoom(roomId);
    const peer = this.getOrCreatePeer(room, peerId);

    // IMPORTANT:
    // - `announcedIp` MUST be reachable from the client.
    // - On mobile over LAN, defaulting to 127.0.0.1 will break ICE (client will try to reach itself).
    // - Prefer explicit ANNOUNCED_IP, otherwise auto-detect a LAN IPv4.
    //   (If you are behind NAT across networks, you typically need TURN. For same Wi‑Fi LAN, this is enough.)

    const os = require('os');

    const envAnnounced =
      process.env.ANNOUNCED_IP && process.env.ANNOUNCED_IP.trim()
        ? process.env.ANNOUNCED_IP.trim()
        : '';

    const detectedLanIp = (() => {
      try {
        const ifaces = os.networkInterfaces?.() || {};
        for (const name of Object.keys(ifaces)) {
          for (const net of ifaces[name] || []) {
            // Prefer IPv4, non-internal (LAN) addresses like 192.168.x.x / 10.x.x.x
            if (
              net &&
              net.family === 'IPv4' &&
              !net.internal &&
              typeof net.address === 'string'
            ) {
              return net.address;
            }
          }
        }
      } catch {
        // ignore
      }
      return '';
    })();

    const announcedIp = envAnnounced || detectedLanIp || '127.0.0.1';

    if (!envAnnounced) {
      this.logger.warn(
        `[createWebRtcTransport] ANNOUNCED_IP is not set. Auto-detected announcedIp=${announcedIp}. ` +
          `If clients cannot connect (ICE failed), set ANNOUNCED_IP explicitly to your server's LAN IP (e.g., 192.168.x.x).`,
      );
    }

    if (announcedIp === '127.0.0.1') {
      this.logger.warn(
        `[createWebRtcTransport] announcedIp is 127.0.0.1. This ONLY works for same-machine localhost clients. ` +
          `For phones/other PCs on the same Wi‑Fi, set ANNOUNCED_IP to the server LAN IP (e.g., 192.168.x.x).`,
      );
    }

    const transport = await room.router.createWebRtcTransport({
      // Bind to all interfaces, but advertise a reachable IP to the browser via announcedIp.
      listenIps: [{ ip: '0.0.0.0', announcedIp }],
      enableUdp: true,
      enableTcp: true,
      preferUdp: true,
      // If you need initial bitrate tuning, set it here
      // initialAvailableOutgoingBitrate: 600000,
    });

    peer.transports.set(transport.id, transport);

    this.logger.log(
      `[createWebRtcTransport] room=${roomId} peer=${peerId} transport=${transport.id} listenIp=${transport?.tuple?.localIp || 'n/a'} announcedIp=${announcedIp || 'none'} iceCandidates=${transport.iceCandidates?.length ?? 0}`,
    );

    try {
      const cands = (transport.iceCandidates || []).map((c: any) => ({
        protocol: c.protocol,
        ip: c.ip,
        port: c.port,
        type: c.type,
      }));
      this.logger.log(
        `[createWebRtcTransport] iceCandidates detail room=${roomId} peer=${peerId} transport=${transport.id} ` +
          `candidates=${JSON.stringify(cands)}`,
      );
    } catch {
      // ignore
    }

    // Attach debug logs similar to what you showed
    transport.on('icestatechange', (iceState: any) => {
      this.logger.log(
        `[transport] iceStateChange room=${roomId} peer=${peerId} transport=${transport.id} iceState=${iceState}`,
      );
    });

    transport.on('dtlsstatechange', (dtlsState: any) => {
      this.logger.log(
        `[transport] dtlsStateChange room=${roomId} peer=${peerId} transport=${transport.id} dtlsState=${dtlsState}`,
      );
    });

    transport.on('iceselectedtuplechange', (tuple: any) => {
      const local =
        tuple?.localIp && tuple?.localPort
          ? `${tuple.localIp}:${tuple.localPort}`
          : 'n/a';
      const remote =
        tuple?.remoteIp && tuple?.remotePort
          ? `${tuple.remoteIp}:${tuple.remotePort}`
          : 'n/a';
      const protocol = tuple?.protocol || 'n/a';
      this.logger.log(
        `[transport] iceSelectedTuple room=${roomId} peer=${peerId} transport=${transport.id} local=${local} remote=${remote} protocol=${protocol}`,
      );
    });

    transport.on('close', () => {
      this.logger.log(
        `[transport] close room=${roomId} peer=${peerId} transport=${transport.id}`,
      );
      peer.transports.delete(transport.id);
    });

    // Return params the client needs to create transports (NO wrapping)
    return {
      id: transport.id,
      iceParameters: transport.iceParameters,
      iceCandidates: transport.iceCandidates,
      dtlsParameters: transport.dtlsParameters,
    };
  }

  /**
   * Connect an existing transport with DTLS parameters from the client.
   */
  async connectTransport(
    roomId: string,
    peerId: string,
    transportId: string,
    dtlsParameters: any,
  ) {
    const room = await this.getOrCreateRoom(roomId);
    const peer = this.getOrCreatePeer(room, peerId);

    const transport = peer.transports.get(transportId);
    if (!transport) throw new Error(`Transport not found: ${transportId}`);

    this.logger.log(
      `[connectTransport] room=${roomId} peer=${peerId} transport=${transportId} dtlsFingerprints=${dtlsParameters?.fingerprints?.[0]?.algorithm || 'n/a'}:${dtlsParameters?.fingerprints?.[0]?.value?.slice?.(0, 8) || ''}...`,
    );

    await transport.connect({ dtlsParameters });

    this.logger.log(
      `[connectTransport] room=${roomId} peer=${peerId} transport=${transportId} dtls=connected`,
    );

    // These are often still `new` at connect time; they change after ICE/DTLS completes.
    this.logger.log(
      `[connectTransport] state room=${roomId} peer=${peerId} transport=${transportId} iceState=${transport.iceState} dtlsState=${transport.dtlsState}`,
    );

    return true;
  }

  /**
   * Back-compat: gateway expects `produceAudio()`.
   */
  async produceAudio(
    roomId: string,
    peerId: string,
    transportId: string,
    rtpParameters: any,
  ) {
    const res = await this.produce(
      roomId,
      peerId,
      transportId,
      'audio',
      rtpParameters,
    );
    return res.producerId;
  }

  /**
   * Back-compat: gateway expects `consumeAudio()`.
   */
  async consumeAudio(
    roomId: string,
    peerId: string,
    transportId: string,
    producerId: string,
    rtpCapabilities: any,
  ) {
    return this.consume(
      roomId,
      peerId,
      transportId,
      producerId,
      rtpCapabilities,
    );
  }

  /**
   * Back-compat: gateway expects `listProducers()`.
   */
  listProducers(roomId: string) {
    return this.getProducers(roomId);
  }

  /**
   * Create a producer on a send transport.
   */
  async produce(
    roomId: string,
    peerId: string,
    transportId: string,
    kind: 'audio' | 'video',
    rtpParameters: any,
  ) {
    const room = await this.getOrCreateRoom(roomId);
    const peer = this.getOrCreatePeer(room, peerId);

    const transport = peer.transports.get(transportId);
    if (!transport) throw new Error(`Transport not found: ${transportId}`);

    const producer = await transport.produce({ kind, rtpParameters });
    peer.producers.set(producer.id, producer);

    this.logger.log(
      `[produce${kind === 'audio' ? 'Audio' : 'Video'}] room=${roomId} peer=${peerId} transport=${transportId} producer=${producer.id}`,
    );

    producer.on('close', () => {
      this.logger.log(
        `[producer] close room=${roomId} peer=${peerId} producer=${producer.id}`,
      );
      peer.producers.delete(producer.id);
    });

    return { producerId: producer.id };
  }

  /**
   * List all producers in a room.
   */
  async getProducers(roomId: string) {
    const room = await this.getOrCreateRoom(roomId);
    const list: Array<{
      producerId: string;
      ownerPeerId: string;
      kind: string;
    }> = [];

    for (const [ownerPeerId, p] of room.peers.entries()) {
      for (const prod of p.producers.values()) {
        list.push({ producerId: prod.id, ownerPeerId, kind: prod.kind });
      }
    }

    return list;
  }

  /**
   * List all peers currently in a room.
   * (Used for UI: show who is in the room)
   */
  getPeers(roomId: string): string[] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    return Array.from(room.peers.keys());
  }

  /**
   * Create a consumer for a producer using a recv transport.
   */
  async consume(
    roomId: string,
    peerId: string,
    transportId: string,
    producerId: string,
    rtpCapabilities: any,
  ) {
    const room = await this.getOrCreateRoom(roomId);
    const peer = this.getOrCreatePeer(room, peerId);

    const transport = peer.transports.get(transportId);
    if (!transport) throw new Error(`Transport not found: ${transportId}`);

    if (!room.router.canConsume({ producerId, rtpCapabilities })) {
      throw new Error(
        `Cannot consume producer=${producerId} with given rtpCapabilities`,
      );
    }

    const consumer = await transport.consume({
      producerId,
      rtpCapabilities,
      paused: false,
    });

    peer.consumers.set(consumer.id, consumer);

    consumer.on('transportclose', () => {
      peer.consumers.delete(consumer.id);
    });

    consumer.on('producerclose', () => {
      peer.consumers.delete(consumer.id);
      try {
        consumer.close();
      } catch {}
    });

    return {
      id: consumer.id,
      producerId,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters,
    };
  }

  /**
   * Cleanup peer resources.
   */
  closePeer(roomId: string, peerId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const peer = room.peers.get(peerId);
    if (!peer) return;

    for (const c of peer.consumers.values()) {
      try {
        c.close();
      } catch {}
    }
    peer.consumers.clear();

    for (const p of peer.producers.values()) {
      try {
        p.close();
      } catch {}
    }
    peer.producers.clear();

    for (const t of peer.transports.values()) {
      try {
        t.close();
      } catch {}
    }
    peer.transports.clear();

    room.peers.delete(peerId);

    // Optional: delete room when empty
    if (room.peers.size === 0) {
      this.rooms.delete(roomId);
    }
  }
}
