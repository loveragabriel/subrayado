import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SendMagicLinkDto } from 'src/email/dto/send-magic-link.dto';

/** Resend's send endpoint (HTTPS, no SMTP) */
export const RESEND_API_URL = 'https://api.resend.com/emails';

/** Give up on a hung request instead of keeping the HTTP request open */
export const RESEND_TIMEOUT_MS = 10_000;

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private apiKey: string;
  private fromEmail: string;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.apiKey = this.config.getOrThrow<string>('RESEND_API_KEY');
    this.fromEmail = this.config.getOrThrow<string>('RESEND_FROM_EMAIL');
  }

  async sendMagicLinkEmail(dto: SendMagicLinkDto): Promise<void> {
    const lang = dto.lang ?? 'es';
    const subject =
      lang === 'en'
        ? 'Activate your reading room'
        : 'Activá la sala de lectura';

    const html =
      lang === 'en'
        ? `<h2>Your room is ready</h2>
           <p>Click to activate it:</p>
           <a href="${dto.verifyUrl}">Activate room</a>
           <p>This link expires in 15 minutes.</p>`
        : `<h2>Sala lista</h2>
           <p>Hacé click para activarla:</p>
           <a href="${dto.verifyUrl}">Activar sala</a>
           <p>Este link expira en 15 minutos.</p>`;

    try {
      const response = await fetch(RESEND_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.fromEmail,
          to: [dto.email],
          subject,
          html,
        }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      });

      // Resend reports errors with a status code, not an exception: turn them
      // into one so callers (and the room rollback) see the failure
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(
          `Resend responded ${response.status}${detail ? `: ${detail}` : ''}`,
        );
      }
    } catch (error) {
      this.logger.error('Failed to send magic link email', error);
      throw error;
    }
  }
}
