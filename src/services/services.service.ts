import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Service } from './entities/service.entity';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { FindServicesDto } from './dto/find-services.dto';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly servicesRepository: Repository<Service>,
  ) {}

  create(dto: CreateServiceDto): Promise<Service> {
    // `price` is stored as a `decimal` column, which TypeORM maps to a string
    // to avoid floating point rounding issues, so we convert it explicitly.
    const service = this.servicesRepository.create({ ...dto, price: dto.price.toString() });
    return this.servicesRepository.save(service);
  }

  async findAll(query: FindServicesDto) {
    const { page = 1, limit = 10, search, isActive } = query;

    const where: Record<string, unknown> = {};
    if (search) {
      where.title = ILike(`%${search}%`);
    }
    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    const [data, total] = await this.servicesRepository.findAndCount({
      where,
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<Service> {
    const service = await this.servicesRepository.findOne({ where: { id } });
    if (!service) {
      throw new NotFoundException(`Service with id "${id}" not found`);
    }
    return service;
  }

  async update(id: string, dto: UpdateServiceDto): Promise<Service> {
    const service = await this.findOne(id);
    const { price, ...rest } = dto;
    Object.assign(service, rest);
    if (price !== undefined) {
      service.price = price.toString();
    }
    return this.servicesRepository.save(service);
  }

  async remove(id: string): Promise<void> {
    const service = await this.findOne(id);
    await this.servicesRepository.remove(service);
  }
}
