import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Department, LanguageCode, User, UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEmail, IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

import { Roles } from '../../common/decorators/roles.decorator';
import { AuthService } from '../auth/auth.service';
import { UsersService } from '../users/users.service';

// Админ: DTO краткие (RU-комментарии)
class ListUsersQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  q?: string;

  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

class CreateUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  username!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fullName!: string;

  @IsString()
  @Matches(/^\d{12}$/)
  iin!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsEnum(LanguageCode)
  langPref?: LanguageCode;

  @IsOptional()
  @IsUUID('4')
  departmentId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string; // временный пароль
}

class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fullName?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsEnum(LanguageCode)
  langPref?: LanguageCode;

  @IsOptional()
  @IsUUID('4')
  departmentId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string; // смена пароля
}

class UpsertDepartmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nameRu!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nameKz!: string;
}

type UserListItem = Pick<
  User,
  'id' | 'username' | 'fullName' | 'iin' | 'email' | 'phone' | 'role' | 'langPref' | 'departmentId' | 'lockedUntil'
>;

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller({ path: 'admin', version: '1' })
export class AdminController {
  private readonly logger = new Logger(AdminController.name);

  constructor(private readonly users: UsersService, private readonly auth: AuthService) {}

  @Get('users')
  @ApiOperation({ summary: 'Список пользователей (поиск/фильтр/пагинация)' })
  async listUsers(@Query() query: ListUsersQueryDto): Promise<{
    items: UserListItem[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const res = await this.users.searchUsers({
      q: query.q?.trim() ?? undefined,
      departmentId: query.departmentId,
      role: query.role,
      page,
      pageSize,
    });

    // Логируем только агрегаты, без PII
    this.logger.debug(`admin.users.list total=${res.total} page=${page} size=${pageSize}`);

    return {
      items: res.items.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        iin: u.iin,
        email: u.email,
        phone: u.phone,
        role: u.role,
        langPref: u.langPref,
        departmentId: u.departmentId,
        lockedUntil: u.lockedUntil,
      })),
      total: res.total,
      page,
      pageSize,
    };
  }

  @Post('users')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать пользователя' })
  async createUser(@Body() dto: CreateUserDto): Promise<UserListItem> {
    const passwordHash = dto.password ? await this.auth.hashPassword(dto.password) : null;
    const user = await this.users.createUser({
      username: dto.username,
      fullName: dto.fullName,
      iin: dto.iin,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
      role: dto.role ?? UserRole.EMPLOYEE,
      langPref: dto.langPref ?? LanguageCode.RU,
      departmentId: dto.departmentId ?? null,
      passwordHash,
    });

    this.logger.log(`admin.users.create id=${user.id}`);

    return this.strip(user);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Обновить пользователя (роль/департамент/и т.д.)' })
  async updateUser(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<UserListItem> {
    const passwordHash = dto.password ? await this.auth.hashPassword(dto.password) : undefined;
    const user = await this.users.updateUser(id, {
      fullName: dto.fullName,
      email: dto.email,
      phone: dto.phone,
      role: dto.role,
      langPref: dto.langPref,
      departmentId: dto.departmentId,
      passwordHash,
    });

    this.logger.log(`admin.users.update id=${user.id}`);

    return this.strip(user);
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить пользователя (soft delete)' })
  async deleteUser(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string): Promise<void> {
    await this.users.softDeleteUser(id);
    this.logger.warn(`admin.users.delete id=${id}`);
  }

  @Get('departments')
  @ApiOperation({ summary: 'Список департаментов' })
  async listDepartments(): Promise<Department[]> {
    const items = await this.users.listDepartments();
    this.logger.debug(`admin.departments.list count=${items.length}`);
    return items;
  }

  @Patch('departments/:id')
  @ApiOperation({ summary: 'Создать/обновить департамент' })
  async upsertDepartment(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpsertDepartmentDto,
  ): Promise<Department> {
    const dep = await this.users.upsertDepartment(id, { nameRu: dto.nameRu, nameKz: dto.nameKz });
    this.logger.log(`admin.departments.upsert id=${dep.id}`);
    return dep;
  }

  private strip(u: User): UserListItem {
    return {
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      iin: u.iin,
      email: u.email,
      phone: u.phone,
      role: u.role,
      langPref: u.langPref,
      departmentId: u.departmentId,
      lockedUntil: u.lockedUntil,
    };
  }
}

