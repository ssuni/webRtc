import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { ChatRoomService } from './chat-room.service';
import { ChatPresenceService } from './chat-presence.service';
import { ChatAudioController } from './chat-audio.controller';
import { ChatAudioService } from './chat-audio.service';
import { ChatAudioStorageProvider } from './chat-audio.storage.provider';

@Module({
  controllers: [ChatAudioController],
  providers: [
    ChatGateway,
    ChatRoomService,
    ChatPresenceService,
    ChatAudioService,
    ChatAudioStorageProvider,
  ],
})
export class ChatModule {}
