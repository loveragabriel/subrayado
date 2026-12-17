import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { readdir } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';
import { App } from 'supertest/types';
import { MailService } from 'src/email/mail.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { REST_ERRORS } from './constants/rest-errors.constants';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { BookStorage } from './upload/book-storage.service';
import { CleanupUploadInterceptor } from './upload/cleanup-upload.interceptor';

/**
 * Room creation through real HTTP, Multer, the cleanup interceptor and the
 * same ValidationPipe as main.ts. Cloudinary, SendGrid and the database are
 * fakes: nothing leaves the test.
 */

const UPLOAD_DIR = join(tmpdir(), 'subrayado-uploads');
const PDF = Buffer.from('%PDF-1.4\n%test\n1 0 obj << >> endobj\n%%EOF\n');
const EPUB = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.alloc(26),
  Buffer.from('mimetypeapplication/epub+zip'),
]);
const NOT_A_PDF = Buffer.from('just some text pretending to be a PDF');

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('en-CA');
};

/** The error message Nest puts in the response body */
const messageOf = (res: { body: unknown }) =>
  (res.body as { message?: unknown }).message;

const uploadedFiles = async () => {
  try {
    return await readdir(UPLOAD_DIR);
  } catch {
    return [];
  }
};

describe('POST /rooms', () => {
  let app: INestApplication<App>;
  let storage: { upload: jest.Mock; remove: jest.Mock };
  let mail: { sendMagicLinkEmail: jest.Mock };
  let prisma: {
    room: { create: jest.Mock; delete: jest.Mock };
    magicToken: { deleteMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    storage = {
      upload: jest.fn().mockResolvedValue({
        url: 'https://cdn.test/book.pdf',
        publicId: 'subrayado_books/abc',
      }),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    mail = { sendMagicLinkEmail: jest.fn().mockResolvedValue(undefined) };
    prisma = {
      room: {
        create: jest.fn().mockResolvedValue({ id: 'room-1' }),
        delete: jest.fn().mockResolvedValue({}),
      },
      magicToken: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const config = {
      getOrThrow: jest.fn().mockReturnValue('http://front.test'),
      // No pause before the email retry in tests
      get: jest.fn((key: string) =>
        key === 'MAIL_RETRY_DELAY_MS' ? 0 : undefined,
      ),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [RoomsController],
      providers: [
        RoomsService,
        CleanupUploadInterceptor,
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: mail },
        { provide: ConfigService, useValue: config },
        { provide: BookStorage, useValue: storage },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const create = (
    file: { content: Buffer; name: string } | null,
    fields: Record<string, string> = {},
  ) => {
    const req = request(app.getHttpServer()).post('/rooms');
    const form = {
      title: 'Libro',
      coordinatorEmail: 'coord@example.com',
      ...fields,
    };
    for (const [key, value] of Object.entries(form)) req.field(key, value);
    if (file) req.attach('file', file.content, file.name);
    return req;
  };

  /** Requests return before the cleanup runs; give it a moment */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  /** Only this request's file matters: an earlier test may still be cleaning up */
  const expectNoNewUploads = async (before: string[]) => {
    const leftovers = (await uploadedFiles()).filter(
      (name) => !before.includes(name),
    );
    expect(leftovers).toEqual([]);
  };

  it('creates the room and sends the email for a valid PDF', async () => {
    const before = await uploadedFiles();

    const res = await create({ content: PDF, name: 'libro.pdf' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      message: 'email_sent',
      email: 'coord@example.com',
    });
    expect(storage.upload).toHaveBeenCalledWith(expect.any(String), 'pdf');
    expect(prisma.room.create).toHaveBeenCalledTimes(1);
    expect(mail.sendMagicLinkEmail).toHaveBeenCalledTimes(1);
    await settle();
    await expectNoNewUploads(before);
  });

  it('recognises an ePub by its content', async () => {
    const res = await create({ content: EPUB, name: 'libro.epub' });

    expect(res.status).toBe(201);
    expect(storage.upload).toHaveBeenCalledWith(expect.any(String), 'epub');
  });

  it('uploads nothing when the form is invalid, and cleans up', async () => {
    const before = await uploadedFiles();

    const res = await create(
      { content: PDF, name: 'libro.pdf' },
      { coordinatorEmail: 'no-es-un-mail' },
    );

    expect(res.status).toBe(400);
    expect(storage.upload).not.toHaveBeenCalled();
    await settle();
    await expectNoNewUploads(before);
  });

  it('uploads nothing when the dates are invalid', async () => {
    const res = await create(
      { content: PDF, name: 'libro.pdf' },
      { endDate: tomorrow() },
    );

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe(REST_ERRORS.END_DATE_WITHOUT_START);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('rejects a file renamed to .pdf, without uploading it', async () => {
    const before = await uploadedFiles();

    const res = await create({ content: NOT_A_PDF, name: 'falso.pdf' });

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe(REST_ERRORS.INVALID_FILE_CONTENT);
    expect(storage.upload).not.toHaveBeenCalled();
    await settle();
    await expectNoNewUploads(before);
  });

  it('answers 400, not 500, for a disallowed extension', async () => {
    const res = await create({ content: PDF, name: 'libro.txt' });

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe(REST_ERRORS.INVALID_FILE_FORMAT);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('answers 400 when no file is sent', async () => {
    const res = await create(null);

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe(REST_ERRORS.MISSING_FILE);
  });

  it('retries the email once and succeeds', async () => {
    mail.sendMagicLinkEmail
      .mockRejectedValueOnce(new Error('SendGrid hiccup'))
      .mockResolvedValueOnce(undefined);

    const res = await create({ content: PDF, name: 'libro.pdf' });

    expect(res.status).toBe(201);
    expect(mail.sendMagicLinkEmail).toHaveBeenCalledTimes(2);
    expect(storage.remove).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('undoes the room and the upload when the email fails twice', async () => {
    mail.sendMagicLinkEmail.mockRejectedValue(new Error('SendGrid down'));

    const res = await create({ content: PDF, name: 'libro.pdf' });

    expect(res.status).toBe(503);
    expect(messageOf(res)).toBe(REST_ERRORS.EMAIL_SEND_FAILED);
    expect(mail.sendMagicLinkEmail).toHaveBeenCalledTimes(2);
    expect(prisma.magicToken.deleteMany).toHaveBeenCalledWith({
      where: { roomId: 'room-1' },
    });
    expect(prisma.room.delete).toHaveBeenCalledWith({
      where: { id: 'room-1' },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith('subrayado_books/abc', 'pdf');
  });

  it('still removes the upload and answers 503 when the undo fails', async () => {
    mail.sendMagicLinkEmail.mockRejectedValue(new Error('SendGrid down'));
    prisma.$transaction.mockRejectedValue(new Error('database down'));

    const res = await create({ content: PDF, name: 'libro.pdf' });

    expect(res.status).toBe(503);
    expect(messageOf(res)).toBe(REST_ERRORS.EMAIL_SEND_FAILED);
    expect(storage.remove).toHaveBeenCalledWith('subrayado_books/abc', 'pdf');
  });

  it('accepts a PDF whose header comes after a few leading bytes', async () => {
    const res = await create({
      content: Buffer.concat([Buffer.from('\r\n\x00junk'), PDF]),
      name: 'libro.pdf',
    });

    expect(res.status).toBe(201);
    expect(storage.upload).toHaveBeenCalledWith(expect.any(String), 'pdf');
  });

  it('removes the upload when saving the room fails', async () => {
    prisma.room.create.mockRejectedValue(new Error('database down'));

    const res = await create({ content: PDF, name: 'libro.pdf' });

    expect(res.status).toBe(500);
    expect(storage.remove).toHaveBeenCalledWith('subrayado_books/abc', 'pdf');
    expect(mail.sendMagicLinkEmail).not.toHaveBeenCalled();
  });

  it('creates the room and its activation token in one write', async () => {
    await create({ content: PDF, name: 'libro.pdf' });

    const [args] = prisma.room.create.mock.calls[0] as [
      { data: { bookUrl: string; magicToken: { create: { email: string } } } },
    ];
    expect(args.data.bookUrl).toBe('https://cdn.test/book.pdf');
    expect(args.data.magicToken.create.email).toBe('coord@example.com');
  });
});
