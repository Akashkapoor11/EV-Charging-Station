import { IsDateString } from 'class-validator';
export class RescheduleBookingDto {
  @IsDateString() startAt!: string;
  @IsDateString() endAt!: string;
}
