import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'crypto';
import { open } from 'fs/promises';
import { diskStorage } from 'multer';
import { tmpdir } from 'os';
import { join } from 'path';
import { REST_ERRORS } from '../constants/rest-errors.constants';

export type BookKind = 'pdf' | 'epub';

export const MAX_BOOK_SIZE = 50 * 1024 * 1024; // 50 MB

/** Bytes read to recognise a file: enough for the PDF header and the ePub mimetype entry */
const SNIFF_BYTES = 4096;
const PDF_HEADER_WINDOW = 1024;
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // "PK\x03\x04"

/**
 * Multer keeps the upload in a temporary file: nothing reaches Cloudinary
 * until the form and the file have been validated. Disk rather than memory
 * so several 50 MB uploads at once cannot exhaust the server's RAM.
 */
export const bookUploadOptions: MulterOptions = {
  storage: diskStorage({
    destination: join(tmpdir(), 'subrayado-uploads'),
    // Never reuse the client's file name on disk
    filename: (_req, _file, callback) => callback(null, randomUUID()),
  }),
  limits: { fileSize: MAX_BOOK_SIZE, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!/\.(pdf|epub)$/i.test(file.originalname)) {
      return callback(
        new BadRequestException(REST_ERRORS.INVALID_FILE_FORMAT),
        false,
      );
    }
    callback(null, true);
  },
};

/**
 * What the file really is, from its first bytes, regardless of its name:
 * a PDF has "%PDF-" within its first 1024 bytes; an ePub is a ZIP archive that declares
 * "application/epub+zip" in its mimetype entry, which the format places
 * at the start of the archive.
 */
export async function detectBookKind(path: string): Promise<BookKind | null> {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(SNIFF_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, SNIFF_BYTES, 0);
    const head = buffer.subarray(0, bytesRead);

    // PDF readers (pdf.js included) accept the header anywhere in the first
    // 1024 bytes, and some generators put bytes before it
    if (head.subarray(0, PDF_HEADER_WINDOW).includes('%PDF-', 0, 'latin1')) {
      return 'pdf';
    }
    if (
      head.subarray(0, 4).equals(ZIP_SIGNATURE) &&
      head.includes('application/epub+zip', 0, 'latin1')
    ) {
      return 'epub';
    }
    return null;
  } finally {
    await handle.close();
  }
}
