import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ChargerStatus } from '@prisma/client';
export class UpdateChargerStatusDto {
  @IsEnum(ChargerStatus) status!: ChargerStatus;
  @IsOptional() @IsString() @MaxLength(240) reason?: string;
}
