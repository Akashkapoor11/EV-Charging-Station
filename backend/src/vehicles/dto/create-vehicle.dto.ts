import { IsNumber, IsString, Length, Min } from 'class-validator';
export class CreateVehicleDto {
  @IsString() @Length(3, 20) registrationNo!: string;
  @IsString() @Length(2, 50) make!: string;
  @IsString() @Length(1, 50) model!: string;
  @IsString() @Length(2, 30) connectorType!: string;
  @IsNumber() @Min(1) batteryCapacityKwh!: number;
}
