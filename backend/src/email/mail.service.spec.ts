import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailService, RESEND_API_URL } from './mail.service';

const ENV: Record<string, string> = {
  RESEND_API_KEY: 're_test_key',
  RESEND_FROM_EMAIL: 'Subrayado <no-reply@example.com>',
};

function makeConfig(env: Record<string, string> = ENV): ConfigService {
  return {
    getOrThrow: jest.fn((key: string) => {
      if (!(key in env)) throw new Error(`Missing ${key}`);
      return env[key];
    }),
  } as unknown as ConfigService;
}

function makeService(env?: Record<string, string>): MailService {
  const service = new MailService(makeConfig(env));
  service.onModuleInit();
  return service;
}

describe('MailService', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;
  let logError: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('fails at startup when RESEND_API_KEY is missing', () => {
    const service = new MailService(
      makeConfig({ RESEND_FROM_EMAIL: ENV.RESEND_FROM_EMAIL }),
    );
    expect(() => service.onModuleInit()).toThrow('RESEND_API_KEY');
  });

  it('fails at startup when RESEND_FROM_EMAIL is missing', () => {
    const service = new MailService(
      makeConfig({ RESEND_API_KEY: ENV.RESEND_API_KEY }),
    );
    expect(() => service.onModuleInit()).toThrow('RESEND_FROM_EMAIL');
  });

  it('sends the Spanish email through Resend by default', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const service = makeService();

    await service.sendMagicLinkEmail({
      email: 'coord@example.com',
      verifyUrl: 'https://app.example.com/activate?token=abc',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(RESEND_API_URL);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer re_test_key',
      'Content-Type': 'application/json',
    });
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body.from).toBe(ENV.RESEND_FROM_EMAIL);
    expect(body.to).toEqual(['coord@example.com']);
    expect(body.subject).toBe('Activá la sala de lectura');
    expect(body.html).toContain(
      'href="https://app.example.com/activate?token=abc"',
    );
    expect(body.html).toContain('Activar sala');
  });

  it('sends the English email when lang is en', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const service = makeService();

    await service.sendMagicLinkEmail({
      email: 'coord@example.com',
      verifyUrl: 'https://app.example.com/activate?token=abc',
      lang: 'en',
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body.subject).toBe('Activate your reading room');
    expect(body.html).toContain('Activate room');
  });

  it('throws when Resend answers with an error status', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      text: () => Promise.resolve('{"message":"domain not verified"}'),
    });
    const service = makeService();

    await expect(
      service.sendMagicLinkEmail({
        email: 'coord@example.com',
        verifyUrl: 'https://app.example.com/activate?token=abc',
      }),
    ).rejects.toThrow('Resend responded 403');
    expect(logError).toHaveBeenCalled();
  });

  it('throws when the request itself fails', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const service = makeService();

    await expect(
      service.sendMagicLinkEmail({
        email: 'coord@example.com',
        verifyUrl: 'https://app.example.com/activate?token=abc',
      }),
    ).rejects.toThrow('network down');
  });
});
