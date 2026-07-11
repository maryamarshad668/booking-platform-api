import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsOptional, IsPhoneNumber, IsString, IsUUID, Matches } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty({ example: 'John Smith' })
  @IsString()
  customerName: string;

  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  customerEmail: string;

  @ApiProperty({ example: '+15551234567' })
  @IsPhoneNumber(undefined, { message: 'customerPhone must be a valid phone number' })
  customerPhone: string;

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({ example: '2026-08-15', description: 'ISO date (YYYY-MM-DD), cannot be in the past' })
  @IsDateString({ strict: true }, { message: 'bookingDate must be a valid date in YYYY-MM-DD format' })
  bookingDate: string;

  @ApiProperty({ example: '14:30', description: '24h time, HH:mm' })
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'bookingTime must be in HH:mm 24h format' })
  bookingTime: string;

  @ApiProperty({ example: 'First-time customer, prefers window seat.', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
