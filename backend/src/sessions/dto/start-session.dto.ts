import { IsOptional, IsString } from 'class-validator';
export class StartSessionDto {
  @IsOptional() @IsString() bookingRef?: string;
  @IsOptional() @IsString() chargerId?: string;
  @IsOptional() @IsString() vehicleId?: string;
  @IsOptional() @IsString() ownerUserId?: string;
}
