import { IsString } from 'class-validator';
export class AssignTicketDto { @IsString() technicianId!: string; }
