import { RoomsGateway } from './gateway';
import { RoomsService } from './rooms.service';
import { WS_ERRORS } from './constants/ws-errors.constants';
import type { RoomSocket } from './types/socket.types';
import type { SendHighlightDto } from './dto/send-highlight.dto';
import type { AddWordDto } from './dto/add-word.dto';

const coords = [{ pageIndex: 0, left: 1, top: 1, width: 1, height: 1 }];

function makeClient(rooms: string[]) {
  return {
    id: 'socket-1',
    rooms: new Set(rooms),
    emit: jest.fn(),
  } as unknown as RoomSocket & { emit: jest.Mock };
}

describe('RoomsGateway', () => {
  let gateway: RoomsGateway;
  let service: {
    createHighlight: jest.Mock;
    addWordToGlossary: jest.Mock;
  };
  let roomEmit: jest.Mock;
  let serverTo: jest.Mock;

  beforeEach(() => {
    service = {
      createHighlight: jest.fn().mockResolvedValue({ id: 1 }),
      addWordToGlossary: jest.fn().mockResolvedValue({ id: 2 }),
    };
    gateway = new RoomsGateway(service as unknown as RoomsService);
    roomEmit = jest.fn();
    serverTo = jest.fn().mockReturnValue({ emit: roomEmit });
    gateway.server = { to: serverTo } as unknown as RoomsGateway['server'];
  });

  describe('handleSendHighlight', () => {
    const data: SendHighlightDto = { roomId: 'room-a', page: 0, coords };

    it('rejects a client that has not joined the room', async () => {
      const client = makeClient(['socket-1', 'room-b']);
      await gateway.handleSendHighlight(data, client);
      expect(client.emit).toHaveBeenCalledWith('error', WS_ERRORS.NOT_IN_ROOM);
      expect(service.createHighlight).not.toHaveBeenCalled();
      expect(roomEmit).not.toHaveBeenCalled();
    });

    it('saves and broadcasts for a member of the room', async () => {
      const client = makeClient(['socket-1', 'room-a']);
      await gateway.handleSendHighlight(data, client);
      expect(service.createHighlight).toHaveBeenCalledWith(data);
      expect(serverTo).toHaveBeenCalledWith('room-a');
      expect(roomEmit).toHaveBeenCalledWith('receivedHighlight', { id: 1 });
    });
  });

  describe('handleAddWord', () => {
    const data: AddWordDto = {
      roomId: 'room-a',
      term: 'word',
      page: 0,
      coords,
    };

    it('rejects a client that has not joined the room', async () => {
      const client = makeClient(['socket-1']);
      await gateway.handleAddWord(data, client);
      expect(client.emit).toHaveBeenCalledWith('error', WS_ERRORS.NOT_IN_ROOM);
      expect(service.addWordToGlossary).not.toHaveBeenCalled();
    });

    it('saves and broadcasts for a member of the room', async () => {
      const client = makeClient(['socket-1', 'room-a']);
      await gateway.handleAddWord(data, client);
      expect(service.addWordToGlossary).toHaveBeenCalledWith(data);
      expect(roomEmit).toHaveBeenCalledWith('newGlossaryEntry', { id: 2 });
    });
  });

  describe('handleJoinRoom', () => {
    it('rejects a non-string room id', async () => {
      const client = makeClient(['socket-1']);
      await gateway.handleJoinRoom({ $ne: '' } as unknown as string, client);
      expect(client.emit).toHaveBeenCalledWith(
        'error',
        WS_ERRORS.INVALID_PAYLOAD,
      );
    });
  });
});
