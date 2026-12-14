import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  NotFoundException,
  BadRequestException,
  UseInterceptors,
  UploadedFile,
  Query,
} from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { FileInterceptor } from '@nestjs/platform-express/multer/interceptors/file.interceptor';
import { bookUploadOptions } from './upload/book-file';
import { CleanupUploadInterceptor } from './upload/cleanup-upload.interceptor';
import { Throttle } from '@nestjs/throttler';
import { CreateRoomDto } from './dto/create-room.dto';
import { REST_ERRORS } from './constants/rest-errors.constants';
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  @Throttle({
    default: {
      ttl: parseInt(process.env.THROTTLE_TTL ?? '60000', 10),
      limit: parseInt(process.env.THROTTLE_ROOMS_LIMIT ?? '5', 10),
    },
  })
  // FileInterceptor first, so the cleanup interceptor sees the temporary file
  @UseInterceptors(
    FileInterceptor('file', bookUploadOptions),
    CleanupUploadInterceptor,
  )
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: CreateRoomDto,
  ) {
    if (!file) {
      throw new BadRequestException(REST_ERRORS.MISSING_FILE);
    }
    return this.roomsService.create(body, file);
  }

  @Get('join/:pin')
  async joinRoom(@Param('pin') pin: string) {
    const room = await this.roomsService.findByPin(pin);
    if (!room) {
      throw new NotFoundException(`${REST_ERRORS.ROOM_NOT_FOUND} ${pin}`);
    }
    return room;
  }

  @Get('verify')
  async verifyMagicToken(@Query('token') token: string) {
    if (!token) {
      throw new NotFoundException(REST_ERRORS.INVALID_TOKEN);
    }
    return this.roomsService.verifyMagicToken(token);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const room = await this.roomsService.findOne(id);
    // Returning null made Nest answer 200 with an empty body
    if (!room) {
      throw new NotFoundException(REST_ERRORS.ROOM_ID_NOT_FOUND);
    }
    return room;
  }
}
