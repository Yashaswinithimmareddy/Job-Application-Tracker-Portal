import { IsBoolean, IsDateString, IsOptional, IsString } from 'class-validator';

export class CreateTaskDto {
  @IsString()
  applicationId!: string;

  @IsString()
  title!: string;

  @IsDateString()
  dueAt!: string;
}

export class UpdateTaskDto {
  @IsOptional()
  @IsBoolean()
  done?: boolean;

  @IsOptional()
  @IsString()
  title?: string;
}
