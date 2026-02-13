import { Module } from '@nestjs/common';
import { WebrtcGateway } from './webrtc.gateway';
import { MediasoupService } from './mediasoup.service';
import { RoomService } from './room.service';
import { RecordingService } from './recording.service';

@Module({
  providers: [WebrtcGateway, MediasoupService, RoomService, RecordingService],
})
export class WebrtcModule {}
