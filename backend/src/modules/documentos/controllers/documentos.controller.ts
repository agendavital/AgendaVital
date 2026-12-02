import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../../../auth/JwtAuthGuard';
import { Permissions } from '../../../auth/permissions.decorator';
import { PermissionsGuard } from '../../../auth/permissions.guard';
import { RolesGuard } from '../../../auth/roles.guard';
import { DocumentosService } from '../services/documentos.service';
import { ReviewDocumentDto } from '../dto/review-document.dto';

type AuthenticatedRequest = Request & { user: { sub: number; role: string } };

@Controller('documents')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class DocumentosController {
  constructor(private readonly service: DocumentosService) {}

  @Get()
  @Permissions('documents:read')
  findAll(@Req() request: AuthenticatedRequest) {
    return this.service.findAll(request.user.sub, request.user.role);
  }

  @Get('options')
  @Permissions('documents:read')
  getOptions(@Req() request: AuthenticatedRequest) {
    return this.service.getOptions(request.user.sub, request.user.role);
  }

  @Post()
  @Permissions('documents:read')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10_000_000 } }),
  )
  upload(
    @Req() request: AuthenticatedRequest,
    @UploadedFile()
    file:
      | {
          originalname: string;
          mimetype: string;
          buffer: Buffer;
          size: number;
        }
      | undefined,
    @Body('processId') processId: string,
    @Body('typeDocumentId') typeDocumentId: string,
    @Body('expiresAt') expiresAt?: string,
  ) {
    return this.service.upload(
      request.user.sub,
      request.user.role,
      { processId, typeDocumentId, expiresAt },
      file,
    );
  }

  @Get(':documentId/download')
  @Permissions('documents:read')
  async download(
    @Param('documentId') documentId: string,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.service.download(
      documentId,
      request.user.sub,
      request.user.role,
    );
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return file.buffer;
  }

  @Patch(':documentId/review')
  @Permissions('documents:read')
  review(
    @Param('documentId') documentId: string,
    @Body() input: ReviewDocumentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.review(
      documentId,
      input,
      request.user.sub,
      request.user.role,
    );
  }
}
