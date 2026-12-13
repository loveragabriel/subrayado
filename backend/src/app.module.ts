import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RoomsModule } from './rooms/rooms.module';
import { PrismaModule } from './prisma/prisma.module';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          // Env vars arrive as strings; the throttler storage needs numbers
          ttl: Number(config.get('THROTTLE_TTL', 60000)),
          limit: Number(config.get('THROTTLE_LIMIT', 20)),
        },
      ],
    }),
    RoomsModule,
    PrismaModule,
  ],
  providers: [
    // Applies to HTTP routes only: Nest does not run global guards on gateways
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
