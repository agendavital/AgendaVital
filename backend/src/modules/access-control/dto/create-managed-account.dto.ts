import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateManagedAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombres!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  apellidos!: string;

  @IsEmail()
  @MaxLength(254)
  correo!: string;

  @IsIn(['HR', 'CLINIC'])
  rol!: 'HR' | 'CLINIC';

  @IsOptional()
  @IsInt()
  @Min(1)
  empresaId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  clinicaId?: number;
}
