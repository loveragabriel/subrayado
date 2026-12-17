import { Module } from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { RoomsController } from './rooms.controller';
import { PrismaService } from 'src/prisma/prisma.service';
import { RoomsGateway } from './gateway';
import { MailModule } from 'src/email/mail.module';
import { BookStorage } from './upload/book-storage.service';

@Module({
  imports: [MailModule],
  controllers: [RoomsController],
  providers: [RoomsService, PrismaService, RoomsGateway, BookStorage],
})
export class RoomsModule {}
