import { IsDateString, IsNumber, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
export class CreateTariffDto {
  @IsString() @Length(2, 80) name!: string;
  @IsNumber() @Min(0) baseRatePerKwh!: number;
  @IsNumber() @Min(0) peakRatePerKwh!: number;
  @IsNumber() @Min(0) idleFeePerMinute!: number;
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) peakStartTime!: string;
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) peakEndTime!: string;
  @IsOptional() @IsString() @Length(3, 3) currency?: string;
  @IsOptional() @IsDateString() effectiveFrom?: string;
}
