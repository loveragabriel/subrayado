import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseWsExceptionFilter, WsException } from '@nestjs/websockets';
import type { RoomSocket } from '../types/socket.types';
import { WS_ERRORS } from '../constants/ws-errors.constants';

/**
 * Sends WsExceptions on the same `error` event the gateway already uses,
 * instead of Nest's default `exception` event, so clients have one channel.
 */
@Catch(WsException)
export class WsErrorFilter extends BaseWsExceptionFilter {
  catch(exception: WsException, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<RoomSocket>();
    const error = exception.getError();
    client.emit(
      'error',
      typeof error === 'object' && error !== null && 'code' in error
        ? (error as { code: string; message: string })
        : WS_ERRORS.INVALID_PAYLOAD,
    );
  }
}
