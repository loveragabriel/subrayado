import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'crypto';
import { BookKind } from './book-file';

export interface StoredBook {
  url: string;
  publicId: string;
}

const FOLDER = 'subrayado_books';

/** Cloudinary keeps PDFs as images (so they can be served as PDF) and ePubs as raw files */
const resourceType = (kind: BookKind) => (kind === 'epub' ? 'raw' : 'image');

/** Where uploaded books live: wraps Cloudinary so the rest of the app (and tests) need not */
@Injectable()
export class BookStorage {
  private readonly logger = new Logger(BookStorage.name);
  private configured = false;

  constructor(private readonly config: ConfigService) {}

  private ensureConfigured() {
    if (this.configured) return;
    cloudinary.config({
      cloud_name: this.config.getOrThrow<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.config.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: this.config.getOrThrow<string>('CLOUDINARY_API_SECRET'),
    });
    this.configured = true;
  }

  async upload(localPath: string, kind: BookKind): Promise<StoredBook> {
    this.ensureConfigured();
    const result = await cloudinary.uploader.upload(localPath, {
      folder: FOLDER,
      // Random id: the client's file name never ends up in the public URL
      public_id: randomUUID(),
      resource_type: resourceType(kind),
      ...(kind === 'pdf' ? { format: 'pdf' } : {}),
    });
    return { url: result.secure_url, publicId: result.public_id };
  }

  /** Best effort: a failure is logged, never thrown, so it cannot hide the original error */
  async remove(publicId: string, kind: BookKind): Promise<void> {
    try {
      this.ensureConfigured();
      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType(kind),
        invalidate: true,
      });
    } catch (error) {
      this.logger.error(`Could not delete ${publicId} from Cloudinary`, error);
    }
  }
}
