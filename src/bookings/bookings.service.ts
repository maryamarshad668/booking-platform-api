import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Booking } from './entities/booking.entity';
import { BookingStatus } from './enums/booking-status.enum';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto';
import { FindBookingsDto } from './dto/find-bookings.dto';
import { ServicesService } from '../services/services.service';

// Status transitions that are NOT allowed. Anything not listed here is permitted.
const FORBIDDEN_TRANSITIONS: Partial<Record<BookingStatus, BookingStatus[]>> = {
  [BookingStatus.CANCELLED]: [BookingStatus.COMPLETED, BookingStatus.CONFIRMED],
  [BookingStatus.COMPLETED]: [BookingStatus.PENDING, BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
};

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    private readonly servicesService: ServicesService,
  ) {}

  async create(dto: CreateBookingDto): Promise<Booking> {
    // Rule: booking must belong to an existing service.
    const service = await this.servicesService.findOne(dto.serviceId);

    // Rule: booking dates cannot be in the past.
    this.assertNotInThePast(dto.bookingDate, dto.bookingTime);

    // Bonus rule: prevent duplicate bookings for the same service/date/time,
    // as long as the existing one isn't already cancelled.
    const duplicate = await this.bookingsRepository.findOne({
      where: {
        serviceId: dto.serviceId,
        bookingDate: dto.bookingDate,
        bookingTime: dto.bookingTime,
      },
    });
    if (duplicate && duplicate.status !== BookingStatus.CANCELLED) {
      throw new ConflictException(
        'This service is already booked for the selected date and time.',
      );
    }

    const booking = this.bookingsRepository.create({
      ...dto,
      serviceId: service.id,
      status: BookingStatus.PENDING,
    });

    return this.bookingsRepository.save(booking);
  }

  async findAll(query: FindBookingsDto) {
    const { page = 1, limit = 10, status, search, serviceId } = query;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (serviceId) where.serviceId = serviceId;
    if (search) where.customerName = ILike(`%${search}%`);

    const [data, total] = await this.bookingsRepository.findAndCount({
      where,
      relations: ['service'],
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string): Promise<Booking> {
    const booking = await this.bookingsRepository.findOne({
      where: { id },
      relations: ['service'],
    });
    if (!booking) {
      throw new NotFoundException(`Booking with id "${id}" not found`);
    }
    return booking;
  }

  async updateStatus(id: string, dto: UpdateBookingStatusDto): Promise<Booking> {
    const booking = await this.findOne(id);
    this.assertTransitionAllowed(booking.status, dto.status);
    booking.status = dto.status;
    return this.bookingsRepository.save(booking);
  }

  async cancel(id: string): Promise<Booking> {
    const booking = await this.findOne(id);
    this.assertTransitionAllowed(booking.status, BookingStatus.CANCELLED);
    booking.status = BookingStatus.CANCELLED;
    return this.bookingsRepository.save(booking);
  }

  private assertTransitionAllowed(from: BookingStatus, to: BookingStatus): void {
    if (from === to) return; // no-op transitions are harmless
    const forbidden = FORBIDDEN_TRANSITIONS[from] ?? [];
    if (forbidden.includes(to)) {
      throw new BadRequestException(`Cannot change booking status from ${from} to ${to}`);
    }
  }

  private assertNotInThePast(bookingDate: string, bookingTime: string): void {
    const bookingDateTime = new Date(`${bookingDate}T${bookingTime}:00`);
    if (bookingDateTime.getTime() < Date.now()) {
      throw new BadRequestException('bookingDate/bookingTime cannot be in the past');
    }
  }
}
