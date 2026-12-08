/**
 * Корневой модуль сервера: контроллеры авторизации, приёма наблюдений,
 * модерации и карты. Модульный монолит — явные границы ответственности
 * без микросервисов (ADR-001).
 */
import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { ObservationsController } from './observations.controller';
import { AdminController } from './admin.controller';
import { MapController } from './map.controller';
import { MiscController } from './misc.controller';

@Module({
  controllers: [AuthController, ObservationsController, AdminController, MapController, MiscController],
})
export class AppModule {}
