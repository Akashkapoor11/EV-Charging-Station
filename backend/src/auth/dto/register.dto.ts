import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class RegisterDto {
  @IsString() @Length(2, 80) name!: string;
  @IsEmail() @MaxLength(160) email!: string;
  @IsString() @Length(10, 72) password!: string;
  @IsOptional() @IsString() @Matches(/^[+]?[0-9\-\s]{7,20}$/) phone?: string;
}
