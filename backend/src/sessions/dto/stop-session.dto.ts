import { IsNumber, Min } from 'class-validator';
export class StopSessionDto {
  @IsNumber() @Min(0.01) energyKwh!: number;
}
