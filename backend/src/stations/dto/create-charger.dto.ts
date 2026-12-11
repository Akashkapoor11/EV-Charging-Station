import { IsNumber, IsString, Length, Min, Max } from 'class-validator';
export class CreateChargerDto {
  @IsString() @Length(2, 50) chargerCode!: string;
  @IsString() @Length(2, 30) connectorType!: string;
  @IsNumber() @Min(1) @Max(500) powerKw!: number;
}
