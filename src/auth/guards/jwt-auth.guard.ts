import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Attach with @UseGuards(JwtAuthGuard) to any controller/route that requires
 * a valid `Authorization: Bearer <token>` header. On success it populates
 * `request.user` (see JwtStrategy#validate).
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
