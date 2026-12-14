import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { CreateRoomDto } from './dto/create-room.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma, Room } from '@prisma/client';
import { REST_ERRORS } from './constants/rest-errors.constants';
import { MailService } from 'src/email/mail.service';
import { ConfigService } from '@nestjs/config/dist/config.service';
import { BookStorage } from './upload/book-storage.service';
import { detectBookKind } from './upload/book-file';

const PIN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; // 36 chars
const PIN_LENGTH = 8;
// 36 * 7 = 252 — bytes 0-251 map uniformly (7 values per char); 252-255 discarded
const PIN_MAX_BYTE = 252;

/**
 * Generates a cryptographically secure PIN of exactly PIN_LENGTH uppercase
 * alphanumeric characters (A-Z, 0-9) using rejection sampling to avoid
 * modulo bias.
 */
export function generatePin(): string {
  let pin = '';
  while (pin.length < PIN_LENGTH) {
    // Request extra bytes so the loop almost never iterates more than once
    const buf = randomBytes((PIN_LENGTH - pin.length) * 2);
    for (let i = 0; i < buf.length && pin.length < PIN_LENGTH; i++) {
      if (buf[i] < PIN_MAX_BYTE) {
        pin += PIN_ALPHABET[buf[i] % PIN_ALPHABET.length];
      }
    }
  }
  return pin;
}

/** Pause before the single retry of the activation email */
export const MAIL_RETRY_DELAY_MS = 1000;

/** Underlines sent when a room loads; the newest ones win */
export const MAX_LOADED_UNDERLINES = 500;

/** Room fields that anyone with the room link may see */
export const PUBLIC_ROOM_FIELDS = {
  id: true,
  title: true,
  accessPin: true,
  bookUrl: true,
  startDate: true,
  endDate: true,
} as const satisfies Prisma.RoomSelect;

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
    private config: ConfigService,
    private bookStorage: BookStorage,
  ) {}

  async create(
    createRoomDto: CreateRoomDto,
    file: Express.Multer.File,
  ): Promise<{ message: string; email: string }> {
    // Compare YYYY-MM-DD strings in local timezone — avoids UTC parsing shifting dates by one day
    const todayStr = new Date().toLocaleDateString('en-CA');

    if (createRoomDto.startDate) {
      const startStr = createRoomDto.startDate.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr)) {
        throw new BadRequestException(REST_ERRORS.INVALID_START_DATE);
      }
      if (startStr < todayStr) {
        throw new BadRequestException(REST_ERRORS.START_DATE_IN_PAST);
      }

      if (createRoomDto.endDate) {
        const endStr = createRoomDto.endDate.slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
          throw new BadRequestException(REST_ERRORS.INVALID_END_DATE);
        }
        if (endStr <= startStr) {
          throw new BadRequestException(REST_ERRORS.END_DATE_BEFORE_START);
        }
      }
    } else if (createRoomDto.endDate) {
      throw new BadRequestException(REST_ERRORS.END_DATE_WITHOUT_START);
    }

    // Only now, with the form valid, look at the file and upload it
    const kind = await detectBookKind(file.path);
    if (!kind) {
      throw new BadRequestException(REST_ERRORS.INVALID_FILE_CONTENT);
    }
    const book = await this.bookStorage.upload(file.path, kind);

    const token = randomBytes(32).toString('hex');
    let roomId: string;
    try {
      // Room and activation token together: never one without the other
      const room = await this.prisma.room.create({
        data: {
          title: createRoomDto.title,
          bookUrl: book.url,
          bookPublicId: book.publicId,
          accessPin: generatePin(),
          adminToken: randomBytes(32).toString('hex'),
          startDate: createRoomDto.startDate
            ? new Date(createRoomDto.startDate)
            : null,
          endDate: createRoomDto.endDate
            ? new Date(createRoomDto.endDate)
            : null,
          magicToken: {
            create: {
              email: createRoomDto.coordinatorEmail,
              token,
              expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 min
            },
          },
        },
        select: { id: true },
      });
      roomId = room.id;
    } catch (error) {
      await this.bookStorage.remove(book.publicId, kind);
      throw error;
    }

    const verifyUrl = `${this.config.getOrThrow<string>('FRONTEND_URL')}/activate?token=${token}`;
    try {
      await this.sendWithRetry(() =>
        this.mailService.sendMagicLinkEmail({
          email: createRoomDto.coordinatorEmail,
          verifyUrl,
          lang: createRoomDto.lang,
        }),
      );
    } catch {
      // Without the email nobody can activate the room: undo it all so the
      // coordinator can simply try again
      try {
        await this.prisma.$transaction([
          this.prisma.magicToken.deleteMany({ where: { roomId } }),
          this.prisma.room.delete({ where: { id: roomId } }),
        ]);
      } catch (error) {
        // Keep going: the upload must still go and the client still needs
        // the real reason, not this secondary failure
        this.logger.error(`Could not undo room ${roomId}`, error);
      }
      await this.bookStorage.remove(book.publicId, kind);
      throw new ServiceUnavailableException(REST_ERRORS.EMAIL_SEND_FAILED);
    }

    return { message: 'email_sent', email: createRoomDto.coordinatorEmail };
  }

  /** One retry after a short pause: SendGrid failures are often transient */
  private async sendWithRetry(send: () => Promise<void>): Promise<void> {
    try {
      await send();
    } catch {
      const delay = Number(
        this.config.get('MAIL_RETRY_DELAY_MS') ?? MAIL_RETRY_DELAY_MS,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
      await send();
    }
  }

  async verifyMagicToken(
    token: string,
  ): Promise<{ adminToken: string; roomId: string }> {
    const magicToken = await this.prisma.magicToken.findUnique({
      where: { token },
      include: { room: true },
    });

    if (!magicToken) {
      throw new NotFoundException(REST_ERRORS.INVALID_TOKEN);
    }
    if (magicToken.used) {
      throw new BadRequestException(REST_ERRORS.TOKEN_ALREADY_USED);
    }
    if (magicToken.expiresAt < new Date()) {
      throw new BadRequestException(REST_ERRORS.TOKEN_EXPIRED);
    }

    await this.prisma.$transaction([
      this.prisma.room.update({
        where: { id: magicToken.roomId },
        data: { verified: true },
      }),
      this.prisma.magicToken.update({
        where: { token },
        data: { used: true },
      }),
    ]);

    return {
      adminToken: magicToken.room.adminToken!,
      roomId: magicToken.roomId,
    };
  }

  async createHighlight(data: {
    roomId: string;
    page: number;
    coords: unknown;
    content?: string;
  }) {
    return this.prisma.highlight.create({
      data: {
        roomId: data.roomId,
        page: data.page,
        coords: data.coords as Prisma.InputJsonValue,
        content: data.content,
      },
    });
  }

  /**
   * Anyone with the PIN can call this, so it returns only what joining needs:
   * the room id. The room itself loads afterwards through findOne.
   */
  async findByPin(pin: string): Promise<{ id: string } | null> {
    return this.prisma.room.findUnique({
      where: { accessPin: pin.toUpperCase() },
      select: { id: true },
    });
  }

  /**
   * Anyone with the room link can call this, so it returns only what the room
   * page shows. Kept out on purpose: coordinatorEmail (personal data),
   * bookPublicId (internal Cloudinary id), members, the glossaries table
   * (glossary words already come in highlights) and bookkeeping fields.
   */
  async findOne(id: string) {
    const room = await this.prisma.room.findUnique({
      where: { id },
      select: PUBLIC_ROOM_FIELDS,
    });
    if (!room) return null;
    return { ...room, highlights: await this.findRoomHighlights(id) };
  }

  /**
   * The newest MAX_LOADED_UNDERLINES underlines plus every glossary word, in
   * the order they were created. The cap used to keep the oldest 500, so in a
   * busy room new highlights vanished on reload; glossary words are never
   * capped so the glossary and its duplicate check stay complete.
   */
  private async findRoomHighlights(roomId: string) {
    const [underlines, glossary] = await Promise.all([
      this.prisma.highlight.findMany({
        where: { roomId, type: { not: 'glossary' } },
        // id is autoincrement: insertion order without createdAt ties
        orderBy: { id: 'desc' },
        take: MAX_LOADED_UNDERLINES,
      }),
      this.prisma.highlight.findMany({
        where: { roomId, type: 'glossary' },
      }),
    ]);
    return [...underlines, ...glossary].sort((a, b) => a.id - b.id);
  }

  async findOneWithToken(id: string) {
    return this.prisma.room.findUnique({
      where: { id },
      select: {
        id: true,
        adminToken: true,
      },
    });
  }

  async addWordToGlossary(data: {
    term: string;
    roomId: string;
    page: number;
    coords: unknown;
  }) {
    const coordsJson = data.coords as Prisma.InputJsonValue;
    return this.prisma.$transaction(async (tempPrisma) => {
      const highlight = await tempPrisma.highlight.create({
        data: {
          content: data.term,
          type: 'glossary',
          page: data.page,
          coords: coordsJson,
          roomId: data.roomId,
        },
      });
      await tempPrisma.glossary.create({
        data: {
          term: data.term,
          page: data.page,
          coords: coordsJson,
          roomId: data.roomId,
        },
      });
      return highlight;
    });
  }

  async findByAdminToken(adminToken: string): Promise<Room | null> {
    if (!adminToken) return null;

    return this.prisma.room.findUnique({
      where: { adminToken },
    });
  }
}
