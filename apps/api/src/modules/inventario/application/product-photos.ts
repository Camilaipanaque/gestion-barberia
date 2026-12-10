import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const UUID = /^[0-9a-f-]{36}$/i;
const LIMIT = 5 * 1024 * 1024;
const directory = () => resolve(process.cwd(), 'uploads', 'product-photos');

export function productPhotoMime(buffer: Buffer): string {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return 'image/png';
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255)
    return 'image/jpeg';
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp';
  throw new BadRequestException('Selecciona una fotografía JPG, PNG o WEBP válida.');
}

export async function saveProductPhoto(id: string, file?: { buffer: Buffer; size: number }) {
  if (!UUID.test(id)) throw new NotFoundException('Producto no encontrado.');
  if (!file?.buffer?.length) throw new BadRequestException('Selecciona una fotografía.');
  if (file.size > LIMIT || file.buffer.length > LIMIT)
    throw new BadRequestException('La fotografía no puede superar 5 MB.');
  productPhotoMime(file.buffer);
  await mkdir(directory(), { recursive: true });
  const target = resolve(directory(), `${id}.image`);
  const temporary = resolve(directory(), `${id}.${randomUUID()}.tmp`);
  await writeFile(temporary, file.buffer, { flag: 'wx' });
  await rename(temporary, target);
  return { imagen: `/api/publico/productos/${id}/imagen` };
}

export async function readProductPhoto(id: string) {
  if (!UUID.test(id)) throw new NotFoundException('Fotografía no encontrada.');
  try {
    const buffer = await readFile(resolve(directory(), `${id}.image`));
    return { buffer, mime: productPhotoMime(buffer) };
  } catch {
    throw new NotFoundException('Fotografía no encontrada.');
  }
}
