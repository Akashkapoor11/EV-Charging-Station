import { IsDateString, IsString } from 'class-validator';
export class CreateBookingDto {
  @IsString() vehicleId!: string;
  @IsString() chargerId!: string;
  @IsDateString() startAt!: string;
  @IsDateString() endAt!: string;
}
