import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

describe('RoomsController', () => {
  let controller: RoomsController;
  let service: { findOne: jest.Mock };

  beforeEach(async () => {
    service = { findOne: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RoomsController],
      providers: [{ provide: RoomsService, useValue: service }],
    }).compile();

    controller = module.get<RoomsController>(RoomsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findOne', () => {
    it('returns the room when it exists', async () => {
      const room = { id: 'room-a', title: 'Libro' };
      service.findOne.mockResolvedValue(room);
      await expect(controller.findOne('room-a')).resolves.toBe(room);
    });

    it('throws NotFoundException when the room does not exist', async () => {
      service.findOne.mockResolvedValue(null);
      await expect(controller.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
