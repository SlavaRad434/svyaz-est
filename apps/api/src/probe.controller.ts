import { Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';

const MAX_DOWNLOAD_BYTES = 30 * 1024 * 1024;

@Controller('probe')
export class ProbeController {
  @Get('download')
  download(@Query('bytes') bytesQuery: string | undefined, @Res() res: Response): void {
    const requested = Number(bytesQuery ?? DOWNLOAD_DEFAULT_BYTES);
    const bytes = Math.max(1, Math.min(MAX_DOWNLOAD_BYTES, Number.isFinite(requested) ? requested : 0));
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.alloc(bytes));
  }

  @Post('upload')
  upload(@Req() req: Request, @Res() res: Response): void {
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
    });
    req.on('end', () => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ bytes: total });
    });
    req.on('error', () => {
      res.status(400).json({ error: 'UPLOAD_FAILED' });
    });
  }

  @Get('ping')
  ping(@Res() res: Response): void {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ nonce: randomBytes(8).toString('hex'), t: Date.now() });
  }
}

const DOWNLOAD_DEFAULT_BYTES = 1000;
