import { Test, TestingModule } from '@nestjs/testing';
import {
  MAX_LOADED_UNDERLINES,
  RoomsService,
  generatePin,
} from './rooms.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { MailService } from 'src/email/mail.service';
import { ConfigService } from '@nestjs/config';
import { BookStorage } from './upload/book-storage.service';

describe('RoomsService', () => {
  let service: RoomsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: PrismaService, useValue: {} },
        { provide: MailService, useValue: {} },
        { provide: ConfigService, useValue: {} },
        { provide: BookStorage, useValue: {} },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});

describe('generatePin', () => {
  it('produces a PIN that is exactly 8 characters long', () => {
    const pin = generatePin();
    expect(pin).toHaveLength(8);
  });

  it('produces a PIN containing only uppercase alphanumeric characters (A-Z, 0-9)', () => {
    const pin = generatePin();
    expect(pin).toMatch(/^[A-Z0-9]{8}$/);
  });

  it('produces different PINs on consecutive calls (randomness check)', () => {
    const pin1 = generatePin();
    const pin2 = generatePin();
    expect(pin1).not.toBe(pin2);
  });

  it('all characters come from the allowed alphabet across many samples', () => {
    const allowed = /^[A-Z0-9]+$/;
    for (let i = 0; i < 200; i++) {
      expect(generatePin()).toMatch(allowed);
    }
  });
});

describe('RoomsService room loading', () => {
  const ROOM = { id: 'room-1', title: 'Libro' };
  let service: RoomsService;
  let prisma: {
    room: { findUnique: jest.Mock };
    highlight: { findMany: jest.Mock };
  };

  const underline = (id: number) => ({
    id,
    type: 'underline',
    roomId: 'room-1',
  });
  const word = (id: number) => ({ id, type: 'glossary', roomId: 'room-1' });

  beforeEach(async () => {
    prisma = {
      room: { findUnique: jest.fn() },
      highlight: { findMany: jest.fn() },
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: {} },
        { provide: ConfigService, useValue: {} },
        { provide: BookStorage, useValue: {} },
      ],
    }).compile();
    service = module.get<RoomsService>(RoomsService);
  });

  it('asks for the newest underlines, capped, and every glossary word', async () => {
    prisma.room.findUnique.mockResolvedValue(ROOM);
    prisma.highlight.findMany.mockResolvedValue([]);

    await service.findOne('room-1');

    expect(prisma.highlight.findMany).toHaveBeenCalledWith({
      where: { roomId: 'room-1', type: { not: 'glossary' } },
      orderBy: { id: 'desc' },
      take: MAX_LOADED_UNDERLINES,
    });
    expect(prisma.highlight.findMany).toHaveBeenCalledWith({
      where: { roomId: 'room-1', type: 'glossary' },
    });
  });

  it('returns underlines and glossary words merged in creation order', async () => {
    prisma.room.findUnique.mockResolvedValue(ROOM);
    prisma.highlight.findMany
      .mockResolvedValueOnce([underline(9), underline(7), underline(4)]) // newest first
      .mockResolvedValueOnce([word(2), word(8)]);

    const room = await service.findOne('room-1');

    expect(room?.highlights.map((h) => h.id)).toEqual([2, 4, 7, 8, 9]);
  });

  it('returns null without loading highlights when the room does not exist', async () => {
    prisma.room.findUnique.mockResolvedValue(null);

    expect(await service.findOne('missing')).toBeNull();
    expect(prisma.highlight.findMany).not.toHaveBeenCalled();
  });

  it('returns only the room id when looking a room up by PIN', async () => {
    prisma.room.findUnique.mockResolvedValue({ id: 'room-1' });

    const room = await service.findByPin('abcd1234');

    expect(room).toEqual({ id: 'room-1' });
    expect(prisma.room.findUnique).toHaveBeenCalledWith({
      where: { accessPin: 'ABCD1234' },
      select: { id: true },
    });
    expect(prisma.highlight.findMany).not.toHaveBeenCalled();
  });

  it('selects only the public room fields', async () => {
    prisma.room.findUnique.mockResolvedValue(ROOM);
    prisma.highlight.findMany.mockResolvedValue([]);

    await service.findOne('room-1');

    const [args] = prisma.room.findUnique.mock.calls[0] as [
      { select: Record<string, unknown> },
    ];
    expect(Object.keys(args.select).sort()).toEqual(
      ['accessPin', 'bookUrl', 'endDate', 'id', 'startDate', 'title'].sort(),
    );
    for (const hidden of [
      'coordinatorEmail',
      'adminToken',
      'bookPublicId',
      'members',
      'glossaries',
    ]) {
      expect(args.select).not.toHaveProperty(hidden);
    }
  });
});
