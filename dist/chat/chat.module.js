"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatModule = void 0;
const common_1 = require("@nestjs/common");
const chat_gateway_1 = require("./chat.gateway");
const chat_room_service_1 = require("./chat-room.service");
const chat_presence_service_1 = require("./chat-presence.service");
const chat_audio_controller_1 = require("./chat-audio.controller");
const chat_audio_service_1 = require("./chat-audio.service");
const chat_audio_storage_provider_1 = require("./chat-audio.storage.provider");
let ChatModule = class ChatModule {
};
exports.ChatModule = ChatModule;
exports.ChatModule = ChatModule = __decorate([
    (0, common_1.Module)({
        controllers: [chat_audio_controller_1.ChatAudioController],
        providers: [
            chat_gateway_1.ChatGateway,
            chat_room_service_1.ChatRoomService,
            chat_presence_service_1.ChatPresenceService,
            chat_audio_service_1.ChatAudioService,
            chat_audio_storage_provider_1.ChatAudioStorageProvider,
        ],
    })
], ChatModule);
//# sourceMappingURL=chat.module.js.map