import { validate, ValidationError } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { MAX_HIGHLIGHT_AREAS } from './highlight-area.dto';
import { SendHighlightDto } from './send-highlight.dto';

const validCoord = { pageIndex: 0, left: 10, top: 20, width: 30, height: 5 };

function make(overrides: object = {}): SendHighlightDto {
  return plainToInstance(SendHighlightDto, {
    roomId: 'room-abc',
    page: 0,
    coords: [validCoord],
    ...overrides,
  });
}

// Recursively collects all constraint messages, including from ValidateNested children
function collectErrors(errs: ValidationError[]): string[] {
  return errs.flatMap((e) => [
    ...Object.values(e.constraints ?? {}),
    ...collectErrors(e.children ?? []),
  ]);
}

async function errors(dto: SendHighlightDto) {
  return collectErrors(await validate(dto));
}

describe('SendHighlightDto', () => {
  it('passes validation with a valid payload', async () => {
    expect(await errors(make())).toHaveLength(0);
  });

  it('fails when roomId is missing', async () => {
    const e = await errors(make({ roomId: undefined }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when page is missing', async () => {
    const e = await errors(make({ page: undefined }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when coords array is empty', async () => {
    const e = await errors(make({ coords: [] }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when coords is missing', async () => {
    const e = await errors(make({ coords: undefined }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when a coord has a negative left value', async () => {
    const e = await errors(make({ coords: [{ ...validCoord, left: -1 }] }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when a coord has a negative top value', async () => {
    const e = await errors(make({ coords: [{ ...validCoord, top: -5 }] }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when a coord has width over 100', async () => {
    const e = await errors(make({ coords: [{ ...validCoord, width: 101 }] }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when a coord has height over 100', async () => {
    const e = await errors(
      make({ coords: [{ ...validCoord, height: 100.1 }] }),
    );
    expect(e.length).toBeGreaterThan(0);
  });

  it('fails when content exceeds 1000 characters', async () => {
    const e = await errors(make({ content: 'x'.repeat(1001) }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('passes when content is exactly 1000 characters', async () => {
    expect(await errors(make({ content: 'x'.repeat(1000) }))).toHaveLength(0);
  });

  it('passes when content is omitted (optional)', async () => {
    expect(await errors(make({ content: undefined }))).toHaveLength(0);
  });
  it('fails when coords has more than MAX_HIGHLIGHT_AREAS entries', async () => {
    const coords = Array(MAX_HIGHLIGHT_AREAS + 1).fill(validCoord);
    const e = await errors(make({ coords }));
    expect(e.length).toBeGreaterThan(0);
  });

  it('passes when coords has exactly MAX_HIGHLIGHT_AREAS entries', async () => {
    const coords = Array(MAX_HIGHLIGHT_AREAS).fill(validCoord);
    expect(await errors(make({ coords }))).toHaveLength(0);
  });
});
