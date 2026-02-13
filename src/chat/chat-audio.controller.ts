import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
  Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ChatAudioService } from './chat-audio.service';

type UploadedMemoryFile = {
  originalname: string;
  buffer: Buffer;
  mimetype: string;
};

@Controller('chat/audio')
export class ChatAudioController {
  constructor(private readonly audio: ChatAudioService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: unknown,
    @Body() body: { roomId?: string; nickname?: string; clientId?: string },
  ) {
    const f = file as UploadedMemoryFile | undefined;
    if (!f?.buffer) throw new BadRequestException('file is required');
    const roomId = String(body?.roomId || '').trim();
    if (!roomId) throw new BadRequestException('roomId is required');

    const nickname = String(body?.nickname || '').trim() || 'anonymous';
    const clientId = String(body?.clientId || '').trim();

    const saved = await this.audio.saveUploadedAudio({
      roomId,
      nickname,
      clientId,
      originalName: f.originalname,
      buffer: f.buffer,
      mimeType: f.mimetype,
    });

    return saved;
  }
}
