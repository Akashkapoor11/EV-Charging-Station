import { IsEmail, IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { RoleCode } from '@prisma/client';

export class CreateUserDto {
  @IsString() @Length(2, 80) name!: string;
  @IsEmail() email!: string;
  @IsString() @Length(10, 72) password!: string;
  @IsEnum(RoleCode) roleCode!: RoleCode;
  @IsOptional() @IsString() @Matches(/^[+]?[0-9\-\s]{7,20}$/) phone?: string;
}
