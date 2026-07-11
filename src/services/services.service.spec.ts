import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ServicesService } from './services.service';
import { Service } from './entities/service.entity';

type MockRepo = Partial<Record<keyof Repository<Service>, jest.Mock>>;

describe('ServicesService', () => {
  let service: ServicesService;
  let repo: MockRepo;

  beforeEach(async () => {
    repo = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
      findAndCount: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [ServicesService, { provide: getRepositoryToken(Service), useValue: repo }],
    }).compile();

    service = module.get(ServicesService);
  });

  it('throws NotFoundException when the service does not exist', async () => {
    repo.findOne!.mockResolvedValue(null);
    await expect(service.findOne('missing-id')).rejects.toThrow(NotFoundException);
  });

  it('converts numeric price to a string before persisting (decimal column)', async () => {
    repo.create!.mockImplementation((data) => data);
    repo.save!.mockImplementation((data) => Promise.resolve(data));

    const result = await service.create({
      title: 'Massage',
      duration: 60,
      price: 50,
    } as any);

    expect(result.price).toBe('50');
  });

  it('paginates findAll results', async () => {
    repo.findAndCount!.mockResolvedValue([[{ id: '1' }], 1]);
    const result = await service.findAll({ page: 1, limit: 10 });
    expect(result.meta.total).toBe(1);
    expect(result.meta.totalPages).toBe(1);
    expect(result.data).toHaveLength(1);
  });
});
