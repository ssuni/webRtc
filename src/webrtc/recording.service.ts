import { Injectable, Logger } from '@nestjs/common';
import { spawn, ChildProcess } from 'child_process';
import * as mediasoup from 'mediasoup';
import { RoomService } from './room.service';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

type RecordingState = {
  roomId: string;
  peerId: string;
  plainTransport: mediasoup.types.PlainTransport;
  consumer: mediasoup.types.Consumer;
  ffmpeg: ChildProcess;
  filePath: string;
  rtpPort: number;
  sdpPath: string;
  statsInterval?: NodeJS.Timeout;
  producerStatsInterval?: NodeJS.Timeout;
  stopping?: Promise<any>;
};

@Injectable()
export class RecordingService {
  private readonly logger = new Logger(RecordingService.name);

  private recordings = new Map<string, RecordingState>(); // key: roomId:peerId
  private nextPort = 50000;

  constructor(private readonly rooms: RoomService) {}

  /**
   * Resolve ffmpeg binary path.
   * - Prefer env FFMPEG_PATH
   * - Otherwise fallback to typical Homebrew locations (macOS)
   * - Otherwise fallback to 'ffmpeg' (PATH)
   */
  private getFfmpegPath(): string {
    const envPath = process.env.FFMPEG_PATH?.trim();
    if (envPath) return envPath;

    const candidates = [
      '/opt/homebrew/bin/ffmpeg',
      '/usr/local/bin/ffmpeg',
      'ffmpeg',
    ];

    for (const p of candidates) {
      if (p === 'ffmpeg') return p;
      try {
        if (fs.existsSync(p)) return p;
      } catch {
        // ignore
      }
    }
    return 'ffmpeg';
  }

  private allocPort(): number {
    const p = this.nextPort;
    this.nextPort += 2; // RTP/RTCP 쌍 대비(여기선 rtcpMux=true로 단순화)
    if (this.nextPort > 50100) this.nextPort = 50000;
    return p;
  }

  private ensureDir(dir: string) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  private safeUnlink(filePath: string) {
    try {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
  }

  /**
   * Spawn ffmpeg and ensure spawn errors (ENOENT, permission, etc.) do not crash the process.
   * Returns the child process once 'spawn' event fires, or throws if spawn fails.
   */
  private async spawnFfmpegOrThrow(args: string[]): Promise<ChildProcess> {
    const ffmpegPath = this.getFfmpegPath();

    return await new Promise<ChildProcess>((resolve, reject) => {
      const cp = spawn(ffmpegPath, args, {
        env: process.env,
        // stdin: pipe (for graceful quit), stdout: ignore, stderr: pipe
        stdio: ['pipe', 'ignore', 'pipe'],
      });

      // IMPORTANT: if ffmpeg binary is missing, this emits 'error' (e.g., ENOENT)
      cp.once('error', (err) => reject(err));

      // 'spawn' fires when the child process has successfully spawned
      cp.once('spawn', () => resolve(cp));
    });
  }

  async startRecording(roomId: string, peerId: string) {
    const room = this.rooms.getRoom(roomId);
    if (!room) throw new Error('Room not found');

    // peer가 보낸 audio producer를 하나 골라 녹음 (audio producer만)
    const peer = room.peers.get(peerId);
    if (!peer) throw new Error('Peer not found');

    const audioProducer = Array.from(peer.producers.values()).find(
      (p) => p.kind === 'audio',
    ) as mediasoup.types.Producer | undefined;

    if (!audioProducer) {
      throw new Error(
        'No audio producer to record (peer has not produced audio yet)',
      );
    }

    const key = `${roomId}:${peerId}`;
    if (this.recordings.has(key)) {
      throw new Error('Already recording');
    }

    // 1) plain transport 생성 (서버 내부에서 RTP를 특정 포트로 송출)
    const rtpPort = this.allocPort();

    const plainTransport = await room.router.createPlainTransport({
      listenIp: '127.0.0.1', // FFmpeg를 같은 서버에서 받는다고 가정
      rtcpMux: true,
      comedia: false,
    });

    // connect() 는 "ffmpeg가 받을 포트"로 보내도록 설정
    await plainTransport.connect({
      ip: '127.0.0.1',
      port: rtpPort,
    });
    this.logger.debug(
      `Recording RTP will be sent to 127.0.0.1:${rtpPort} (plain tuple=${JSON.stringify(plainTransport.tuple)})`,
    );

    // 2) producer를 plain transport로 consume (server-side consumer)
    const consumer = await plainTransport.consume({
      producerId: audioProducer.id,
      rtpCapabilities: room.router.rtpCapabilities,
      paused: true,
    });
    this.logger.debug(
      `producer paused=${audioProducer.paused} kind=${audioProducer.kind} id=${audioProducer.id}`,
    );
    this.logger.debug(
      `consumer created id=${consumer.id} paused=${consumer.paused} kind=${consumer.kind}`,
    );
    // consumer stats (store interval so we can clear it)
    const statsInterval = setInterval(async () => {
      try {
        const stats = await consumer.getStats();
        const first = Array.isArray(stats) ? stats[0] : stats;
        this.logger.debug(`[recording-stats] ${JSON.stringify(first)}`);
      } catch (e) {
        this.logger.debug(`[recording-stats] error=${String(e?.message || e)}`);
      }
    }, 2000);
    const producerStatsInterval = setInterval(async () => {
      try {
        const pStats = await audioProducer.getStats();
        const first = Array.isArray(pStats) ? pStats[0] : pStats;
        this.logger.debug(`[producer-stats] ${JSON.stringify(first)}`);
        const arr = Array.isArray(pStats)
          ? pStats
          : (pStats as any)?.values
            ? Array.from((pStats as any).values())
            : [];
        this.logger.debug(
          `[producer-stats-raw] len=${arr.length} data=${JSON.stringify(arr)}`,
        );
      } catch (e) {
        this.logger.debug(`[producer-stats] error=${String(e?.message || e)}`);
      }
    }, 2000);
    const clearStats = () => {
      try {
        clearInterval(statsInterval);
      } catch {}
      try {
        clearInterval(producerStatsInterval);
      } catch {}
    };

    consumer.on('transportclose', clearStats);
    consumer.on('producerclose', clearStats);
    // some mediasoup versions emit 'close'
    consumer.on?.('close', clearStats);

    // 3) FFmpeg로 RTP 수신 → 파일 저장
    const dir = path.join(process.cwd(), 'recordings');
    this.ensureDir(dir);

    const fileName = `${roomId}_${peerId}_${randomUUID()}.ogg`;
    const filePath = path.join(dir, fileName);

    // SDP 생성에 필요한 codec 확인
    const codec = consumer.rtpParameters.codecs?.[0];
    if (!codec) {
      // cleanup before throwing
      try {
        consumer.close();
      } catch {}
      try {
        plainTransport.close();
      } catch {}
      throw new Error('Consumer has no codecs in rtpParameters');
    }

    const sdp = this.buildAudioSdp({
      ip: '127.0.0.1',
      port: rtpPort,
      payloadType: codec.payloadType,
      clockRate: codec.clockRate,
      channels: codec.channels ?? 2,
    });

    const sdpPath = path.join(dir, `${roomId}_${peerId}_${randomUUID()}.sdp`);
    fs.writeFileSync(sdpPath, sdp);
    this.logger.debug(`SDP m=audio port=${rtpPort} sdpPath=${sdpPath}`);
    // FFmpeg command: RTP(Opus) -> OGG
    const args = [
      '-hide_banner',
      '-loglevel',
      'info',
      // For RTP->OGG copy, do not force genpts; let ffmpeg use RTP timestamps.
      // '-fflags', '+genpts',
      // Allow waiting for RTP (microseconds). 20s
      '-rw_timeout',
      '20000000',
      '-protocol_whitelist',
      'file,udp,rtp',
      '-f',
      'sdp',
      '-i',
      sdpPath,
      '-c:a',
      'copy',
      '-y',
      filePath,
    ];

    let ffmpeg: ChildProcess;

    this.logger.debug(
      `[ffmpeg] spawn: ${this.getFfmpegPath()} ${args.join(' ')}`,
    );

    try {
      ffmpeg = await this.spawnFfmpegOrThrow(args);
      try {
        await consumer.resume();
        this.logger.debug(`consumer.resume() ok consumerId=${consumer.id}`);
      } catch (e) {
        this.logger.warn(
          `consumer.resume() failed consumerId=${consumer.id} err=${String(e?.message || e)}`,
        );
        this.logger.warn(
          `Failed to resume consumer for recording: ${String(e?.message || e)}`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`FFmpeg failed to start: ${msg}`);

      // cleanup
      this.safeUnlink(sdpPath);
      try {
        consumer.close();
      } catch {}
      try {
        plainTransport.close();
      } catch {}

      throw new Error(
        `FFmpeg failed to start (install ffmpeg / fix PATH / set FFMPEG_PATH). Detail: ${msg}`,
      );
    }

    // stderr logging (optional)
    if (ffmpeg.stderr) {
      ffmpeg.stderr.on('data', (_data) => {
        // 필요하면 아래 주석 해제
        this.logger.debug(`[ffmpeg] ${_data.toString()}`);
      });
    }

    // IMPORTANT: handle process error so it never becomes unhandled
    ffmpeg.on('error', (e) => {
      this.logger.error(
        `FFmpeg process error: ${String((e as any)?.message || e)}`,
      );
    });

    // cleanup SDP when ffmpeg exits
    ffmpeg.once('close', (code, signal) => {
      this.safeUnlink(sdpPath);
      this.logger.warn(
        `[ffmpeg] exited code=${code}, signal=${signal} filePath=${filePath}`,
      );
    });

    this.recordings.set(key, {
      roomId,
      peerId,
      plainTransport,
      consumer,
      ffmpeg,
      filePath,
      rtpPort,
      sdpPath,
      statsInterval,
      producerStatsInterval,
    });

    return {
      filePath,
      ffmpegPath: this.getFfmpegPath(),
      rtpPort,
    };
  }

  async stopRecording(roomId: string, peerId: string) {
    const key = `${roomId}:${peerId}`;
    const rec = this.recordings.get(key);

    // ✅ 멱등 처리: 이미 멈춰있으면 에러 X
    if (!rec) {
      return { alreadyStopped: true };
    }

    // If a stop is already in progress, await it to avoid sending q/SIGINT multiple times.
    if (rec.stopping) {
      return await rec.stopping;
    }

    rec.stopping = (async () => {
      // Stop stats timers first (they can keep logging after shutdown)
      try {
        if (rec.statsInterval) clearInterval(rec.statsInterval);
      } catch {}
      try {
        if (rec.producerStatsInterval) clearInterval(rec.producerStatsInterval);
      } catch {}

      const waitForFfmpegClose = (timeoutMs: number) =>
        new Promise<boolean>((resolve) => {
          // If already exited, resolve immediately
          if (rec.ffmpeg.exitCode !== null || rec.ffmpeg.signalCode !== null) {
            return resolve(true);
          }

          const t = setTimeout(() => {
            cleanup();
            resolve(false);
          }, timeoutMs);

          const cleanup = () => {
            clearTimeout(t);
            rec.ffmpeg.off('close', onClose);
            rec.ffmpeg.off('exit', onExit);
          };

          const onClose = () => {
            cleanup();
            resolve(true);
          };

          const onExit = () => {
            // Some platforms fire 'exit' earlier; we still treat it as done.
            cleanup();
            resolve(true);
          };

          rec.ffmpeg.once('close', onClose);
          rec.ffmpeg.once('exit', onExit);
        });

      const isAlive = () =>
        rec.ffmpeg.exitCode === null && rec.ffmpeg.signalCode === null;

      // --- FFmpeg graceful shutdown (avoid 0-byte / trailer-missing files) ---
      try {
        const pid = rec.ffmpeg.pid;
        this.logger.debug(
          `[RecordingService] stopRecording: ffmpeg pid=${pid} filePath=${rec.filePath}`,
        );

        // IMPORTANT: Do NOT close mediasoup consumer/plainTransport before ffmpeg exits.
        // Closing them first can cause ffmpeg demux timeouts and delay trailer write.

        // 1) try graceful quit via stdin: 'q' (works only if stdin is piped)
        if (rec.ffmpeg.stdin && !rec.ffmpeg.stdin.destroyed) {
          try {
            this.logger.debug(
              '[RecordingService] [ffmpeg] sending q\\n to stdin for graceful exit',
            );
            rec.ffmpeg.stdin.write('q\n');
          } catch (e) {
            this.logger.warn(
              `[RecordingService] [ffmpeg] stdin write failed: ${String(e?.message || e)}`,
            );
          }
        } else {
          this.logger.debug(
            '[RecordingService] [ffmpeg] stdin not available; will use signals',
          );
        }

        // 2) wait a bit for ffmpeg to flush headers/trailer
        let closed = await waitForFfmpegClose(2500);

        // 3) if still alive, SIGINT then wait
        if (!closed && isAlive()) {
          try {
            this.logger.debug('[RecordingService] [ffmpeg] sending SIGINT');
            rec.ffmpeg.kill('SIGINT');
          } catch {}
          closed = await waitForFfmpegClose(4000);
        }

        // 4) last resort SIGKILL
        if (!closed && isAlive()) {
          try {
            this.logger.warn(
              '[RecordingService] [ffmpeg] still alive -> SIGKILL',
            );
            rec.ffmpeg.kill('SIGKILL');
          } catch {}
          await waitForFfmpegClose(2000);
        }
      } catch (e) {
        this.logger.warn(
          `[RecordingService] stopRecording: ffmpeg shutdown error=${String(e?.message || e)}`,
        );
      }

      // Now it is safe to close mediasoup resources.
      try {
        rec.consumer.close();
      } catch {}
      try {
        rec.plainTransport.close();
      } catch {}

      // Ensure SDP is removed
      this.safeUnlink(rec.sdpPath);

      // Stat AFTER ffmpeg close to avoid transient 0 bytes.
      try {
        const st = fs.statSync(rec.filePath);
        this.logger.debug(
          `[RecordingService] Recording file size bytes=${st.size} path=${rec.filePath}`,
        );
      } catch (e) {
        this.logger.warn(
          `Recording file stat failed: ${String(e?.message || e)}`,
        );
      }

      this.recordings.delete(key);
      return { filePath: rec.filePath, alreadyStopped: false };
    })();

    return await rec.stopping;
  }

  private buildAudioSdp(opts: {
    ip: string;
    port: number;
    payloadType: number;
    clockRate: number;
    channels: number;
  }) {
    // 아주 기본적인 Opus RTP SDP
    return [
      'v=0',
      `o=- 0 0 IN IP4 ${opts.ip}`,
      's=mediasoup-audio-record',
      `c=IN IP4 ${opts.ip}`,
      't=0 0',
      `m=audio ${opts.port} RTP/AVP ${opts.payloadType}`,
      `a=rtpmap:${opts.payloadType} opus/${opts.clockRate}/${opts.channels}`,
      'a=recvonly',
      '',
    ].join('\n');
  }
}
