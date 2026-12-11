import { IsIn, IsString, Length } from 'class-validator';
export class CreateTicketDto {
  @IsString() chargerId!: string;
  @IsString() @Length(8, 1000) description!: string;
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) priority!: string;
}
