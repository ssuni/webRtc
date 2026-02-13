import * as fs from 'fs';

/**
 * ffmpeg 바이너리 경로를 찾습니다.
 * - env FFMPEG_PATH 우선
 * - macOS(Homebrew) 기본 경로
 * - 마지막으로 PATH의 'ffmpeg'
 */
export function resolveFfmpegPath(): string {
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
