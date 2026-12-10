import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const SERVICE_PHOTO_LIMIT = 5 * 1024 * 1024;
export const SERVICE_PHOTO_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
export const servicePhotoDirectory = () => resolve(process.cwd(), 'uploads', 'service-photos');

export function photoExtension(buffer: Buffer): string {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return 'png';
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255)
    return 'jpg';
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'webp';
  throw new BadRequestException('Selecciona una fotografía JPG, PNG o WEBP válida.');
}

export async function saveServicePhoto(file?: {
  buffer: Buffer;
  size: number;
}): Promise<{ imagen: string }> {
  if (!file?.buffer?.length) throw new BadRequestException('Selecciona una fotografía.');
  if (file.size > SERVICE_PHOTO_LIMIT || file.buffer.length > SERVICE_PHOTO_LIMIT)
    throw new BadRequestException('La fotografía no puede superar 5 MB.');
  const extension = photoExtension(file.buffer);
  const name = `${randomUUID()}.${extension}`;
  await mkdir(servicePhotoDirectory(), { recursive: true });
  await writeFile(resolve(servicePhotoDirectory(), name), file.buffer, { flag: 'wx' });
  return { imagen: `/api/publico/servicios/imagenes/${name}` };
}

export function servicePhotoPath(name: string): string {
  if (!SERVICE_PHOTO_NAME.test(name)) throw new NotFoundException('Fotografía no encontrada.');
  return resolve(servicePhotoDirectory(), name);
}
