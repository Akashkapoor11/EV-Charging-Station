import { IsNumber, IsOptional, IsString, Length, Matches, Min, Max } from 'class-validator';
export class CreateStationDto {
  @IsString() @Length(2, 80) stationCode!: string;
  @IsString() @Length(3, 120) name!: string;
  @IsString() @Length(5, 240) address!: string;
  @IsString() @Length(2, 80) city!: string;
  @IsString() @Length(2, 80) state!: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() @Length(3, 64) timeZone?: string;
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) openingTime?: string;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) closingTime?: string;
}
