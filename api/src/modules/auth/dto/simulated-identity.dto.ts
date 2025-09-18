import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class SimulatedIdentityDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value))
  @IsString({ message: 'Требуется ФИО' })
  @MinLength(3, { message: 'ФИО слишком короткое' })
  @MaxLength(256, { message: 'ФИО слишком длинное' })
  fullName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value))
  @IsString()
  @Matches(/^\d{12}$/u, { message: 'Неверный формат ИИН' })
  iin!: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value === 'string' && value.trim() === '') {
      return undefined;
    }

    return value;
  })
  @IsString({ message: 'Некорректный идентификатор департамента' })
  @MaxLength(36, { message: 'Некорректный идентификатор департамента' })
  departmentId?: string;
}
