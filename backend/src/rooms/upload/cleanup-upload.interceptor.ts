import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Request } from 'express';
import { rm } from 'fs/promises';
import { Observable, finalize } from 'rxjs';

/**
 * Deletes the temporary upload once the request ends, whether it succeeded
 * or failed (validation errors included: pipes run inside interceptors).
 * Must be listed after FileInterceptor so the file is already on req.
 */
@Injectable()
export class CleanupUploadInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CleanupUploadInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      finalize(() => {
        const path = request.file?.path;
        if (!path) return;
        rm(path, { force: true }).catch((error: unknown) =>
          this.logger.warn(`Could not delete temporary upload ${path}`, error),
        );
      }),
    );
  }
}
