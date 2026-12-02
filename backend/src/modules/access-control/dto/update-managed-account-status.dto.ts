import { IsBoolean } from 'class-validator';

export class UpdateManagedAccountStatusDto {
  @IsBoolean()
  activo!: boolean;
}
