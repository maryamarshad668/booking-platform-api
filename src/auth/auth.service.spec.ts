import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: Partial<Record<keyof UsersService, jest.Mock>>;
  let jwtService: Partial<Record<keyof JwtService, jest.Mock>>;
  let configService: Partial<Record<keyof ConfigService, jest.Mock>>;

  beforeEach(async () => {
    usersService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      setRefreshTokenHash: jest.fn(),
    };
    jwtService = {
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
      verifyAsync: jest.fn(),
    };
    configService = {
      get: jest.fn((key: string, fallback?: unknown) => fallback ?? `mock-${key}`),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  describe('register', () => {
    it('throws ConflictException if email already in use', async () => {
      usersService.findByEmail!.mockResolvedValue({ id: '1', email: 'a@b.com' });
      await expect(
        service.register({ email: 'a@b.com', password: 'password123' }),
      ).rejects.toThrow(ConflictException);
    });

    it('hashes the password, issues a token pair, and stores the refresh token hash', async () => {
      usersService.findByEmail!.mockResolvedValue(null);
      usersService.create!.mockImplementation((email, passwordHash) =>
        Promise.resolve({ id: 'user-1', email, passwordHash }),
      );

      const result = await service.register({ email: 'a@b.com', password: 'password123' });

      expect(usersService.create).toHaveBeenCalled();
      const [, hashedPassword] = usersService.create!.mock.calls[0];
      expect(hashedPassword).not.toBe('password123'); // must be hashed, not plaintext
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.refreshToken).toBe('signed.jwt.token');
      expect(usersService.setRefreshTokenHash).toHaveBeenCalledWith(
        'user-1',
        expect.any(String),
      );
    });
  });

  describe('login', () => {
    it('throws UnauthorizedException if user does not exist', async () => {
      usersService.findByEmail!.mockResolvedValue(null);
      await expect(
        service.login({ email: 'missing@b.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if password is wrong', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 10);
      usersService.findByEmail!.mockResolvedValue({ id: '1', email: 'a@b.com', passwordHash });

      await expect(
        service.login({ email: 'a@b.com', password: 'wrong-password' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('returns a token pair on valid credentials', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 10);
      usersService.findByEmail!.mockResolvedValue({ id: '1', email: 'a@b.com', passwordHash });

      const result = await service.login({ email: 'a@b.com', password: 'correct-password' });
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.refreshToken).toBe('signed.jwt.token');
      expect(result.user).toEqual({ id: '1', email: 'a@b.com' });
    });
  });

  describe('refresh', () => {
    it('throws UnauthorizedException if the token fails signature/expiry verification', async () => {
      jwtService.verifyAsync!.mockRejectedValue(new Error('jwt expired'));
      await expect(service.refresh({ refreshToken: 'bad.token' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws ForbiddenException if the user has no stored refresh token hash', async () => {
      jwtService.verifyAsync!.mockResolvedValue({ sub: 'user-1', email: 'a@b.com' });
      usersService.findById!.mockResolvedValue({ id: 'user-1', refreshTokenHash: null });
      await expect(service.refresh({ refreshToken: 'some.token' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('throws ForbiddenException if the token does not match the stored hash', async () => {
      const storedHash = await bcrypt.hash('a-different-refresh-token', 10);
      jwtService.verifyAsync!.mockResolvedValue({ sub: 'user-1', email: 'a@b.com' });
      usersService.findById!.mockResolvedValue({ id: 'user-1', refreshTokenHash: storedHash });

      await expect(service.refresh({ refreshToken: 'presented.token' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rotates and returns a new token pair when the refresh token is valid', async () => {
      const presentedToken = 'valid.refresh.token';
      const storedHash = await bcrypt.hash(presentedToken, 10);
      jwtService.verifyAsync!.mockResolvedValue({ sub: 'user-1', email: 'a@b.com' });
      usersService.findById!.mockResolvedValue({
        id: 'user-1',
        email: 'a@b.com',
        refreshTokenHash: storedHash,
      });

      const result = await service.refresh({ refreshToken: presentedToken });
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.refreshToken).toBe('signed.jwt.token');
    });
  });

  describe('logout', () => {
    it('clears the stored refresh token hash', async () => {
      await service.logout('user-1');
      expect(usersService.setRefreshTokenHash).toHaveBeenCalledWith('user-1', null);
    });
  });
});
