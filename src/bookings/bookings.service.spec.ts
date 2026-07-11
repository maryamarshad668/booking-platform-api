import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { BookingsService } from './bookings.service';
import { Booking } from './entities/booking.entity';
import { BookingStatus } from './enums/booking-status.enum';
import { ServicesService } from '../services/services.service';

type MockRepo<T extends object = any> = Partial<Record<keyof Repository<T>, jest.Mock>>;

const createMockRepo = (): MockRepo => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  findAndCount: jest.fn(),
});

describe('BookingsService', () => {
  let service: BookingsService;
  let bookingsRepo: MockRepo<Booking>;
  let servicesService: Partial<Record<keyof ServicesService, jest.Mock>>;

  const mockService = {
    id: 'service-1',
    title: 'Haircut',
    duration: 30,
    price: '20.00',
    isActive: true,
  };

  beforeEach(async () => {
    bookingsRepo = createMockRepo();
    servicesService = { findOne: jest.fn().mockResolvedValue(mockService) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: getRepositoryToken(Booking), useValue: bookingsRepo },
        { provide: ServicesService, useValue: servicesService },
      ],
    }).compile();

    service = module.get(BookingsService);
  });

  const futureDate = () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  };

  const baseDto = () => ({
    customerName: 'John Smith',
    customerEmail: 'john@example.com',
    customerPhone: '+14155552671',
    serviceId: 'service-1',
    bookingDate: futureDate(),
    bookingTime: '10:00',
  });

  describe('create', () => {
    it('throws if the service does not exist', async () => {
      servicesService.findOne!.mockRejectedValue(new NotFoundException());
      await expect(service.create(baseDto())).rejects.toThrow(NotFoundException);
    });

    it('rejects a booking date in the past', async () => {
      const dto = { ...baseDto(), bookingDate: '2020-01-01' };
      await expect(service.create(dto)).rejects.toThrow(BadRequestException);
    });

    it('rejects a duplicate booking for the same service/date/time', async () => {
      bookingsRepo.findOne!.mockResolvedValue({ status: BookingStatus.PENDING });
      await expect(service.create(baseDto())).rejects.toThrow(ConflictException);
    });

    it('allows a new booking when the existing slot was cancelled', async () => {
      bookingsRepo.findOne!.mockResolvedValue({ status: BookingStatus.CANCELLED });
      const dto = baseDto();
      bookingsRepo.create!.mockReturnValue({ ...dto, status: BookingStatus.PENDING });
      bookingsRepo.save!.mockImplementation((b) => Promise.resolve(b));

      const result = await service.create(dto);
      expect(result.status).toBe(BookingStatus.PENDING);
    });

    it('creates a booking with PENDING status when everything is valid', async () => {
      bookingsRepo.findOne!.mockResolvedValue(null);
      const dto = baseDto();
      bookingsRepo.create!.mockReturnValue({ ...dto, status: BookingStatus.PENDING });
      bookingsRepo.save!.mockImplementation((b) => Promise.resolve(b));

      const result = await service.create(dto);
      expect(result.status).toBe(BookingStatus.PENDING);
      expect(bookingsRepo.save).toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    const findBooking = (status: BookingStatus) => {
      bookingsRepo.findOne!.mockResolvedValue({ id: '1', status });
      bookingsRepo.save!.mockImplementation((b) => Promise.resolve(b));
    };

    it('throws NotFoundException if the booking does not exist', async () => {
      bookingsRepo.findOne!.mockResolvedValue(null);
      await expect(
        service.updateStatus('missing', { status: BookingStatus.CONFIRMED }),
      ).rejects.toThrow(NotFoundException);
    });

    it('blocks CANCELLED -> COMPLETED', async () => {
      findBooking(BookingStatus.CANCELLED);
      await expect(
        service.updateStatus('1', { status: BookingStatus.COMPLETED }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks COMPLETED -> CANCELLED', async () => {
      findBooking(BookingStatus.COMPLETED);
      await expect(
        service.updateStatus('1', { status: BookingStatus.CANCELLED }),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows PENDING -> CONFIRMED', async () => {
      findBooking(BookingStatus.PENDING);
      const result = await service.updateStatus('1', { status: BookingStatus.CONFIRMED });
      expect(result.status).toBe(BookingStatus.CONFIRMED);
    });

    it('allows CONFIRMED -> COMPLETED', async () => {
      findBooking(BookingStatus.CONFIRMED);
      const result = await service.updateStatus('1', { status: BookingStatus.COMPLETED });
      expect(result.status).toBe(BookingStatus.COMPLETED);
    });
  });

  describe('cancel', () => {
    it('blocks cancelling an already-completed booking', async () => {
      bookingsRepo.findOne!.mockResolvedValue({ id: '1', status: BookingStatus.COMPLETED });
      await expect(service.cancel('1')).rejects.toThrow(BadRequestException);
    });

    it('cancels a pending booking', async () => {
      bookingsRepo.findOne!.mockResolvedValue({ id: '1', status: BookingStatus.PENDING });
      bookingsRepo.save!.mockImplementation((b) => Promise.resolve(b));
      const result = await service.cancel('1');
      expect(result.status).toBe(BookingStatus.CANCELLED);
    });
  });
});
