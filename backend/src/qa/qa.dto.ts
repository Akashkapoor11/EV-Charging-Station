import { IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, Length, Max, Min, ValidateNested, ArrayMaxSize } from 'class-validator';
import { Type } from 'class-transformer';

export class AnalyzeRequirementsDto {
  @IsString() @Length(3, 120) title!: string;
  @IsString() @Length(10, 10000) userStory!: string;
  @IsArray() @IsString({ each: true }) acceptanceCriteria!: string[];
  @IsOptional() @IsString() businessRules?: string;
  @IsOptional() @IsString() constraints?: string;
}

export class QAEvidenceDto {
  @IsIn(['SCREENSHOT', 'TRACE', 'REPORT', 'OTHER']) type!: 'SCREENSHOT' | 'TRACE' | 'REPORT' | 'OTHER';
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @Length(8, 1000) url!: string;
  @IsOptional() @IsString() @Length(0, 160) label?: string;
}

export class CreateExecutionDto {
  @IsString() @Length(3, 120) title!: string;
  @IsString() @Length(4, 20) status!: string;
  @IsInt() @Min(0) @Max(100000) passed!: number;
  @IsInt() @Min(0) @Max(100000) failed!: number;
  @IsInt() @Min(0) @Max(100000) blocked!: number;
  @IsOptional() @IsString() @Length(0, 4000) errors?: string;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @Length(0, 1000) evidenceUrl?: string;
  @IsOptional() @IsObject() details?: Record<string, unknown>;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => QAEvidenceDto) evidence?: QAEvidenceDto[];
}
