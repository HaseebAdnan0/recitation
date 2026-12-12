// Writes ZIP files without compressing them, for files such as PNGs that are compressed already.

export interface ZipEntry {
  name: string;
  data: Uint8Array<ArrayBuffer>;
}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
const ZIP_VERSION = 20;
const UTF8_NAMES = 0x0800;
/** 1 January 1980, the earliest date a ZIP can hold. */
const NO_DATE = 0x0021;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

type Field = [bytes: 2 | 4, value: number];

function record(fields: Field[]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [bytes]) => sum + bytes, 0)));
  let offset = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
    offset += bytes;
  }
  return new Uint8Array(view.buffer);
}

export function zipFiles(entries: ZipEntry[]): Blob {
  const files: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const { name, data } of entries) {
    const fileName = new TextEncoder().encode(name);
    const shared: Field[] = [
      [2, ZIP_VERSION],
      [2, UTF8_NAMES],
      [2, 0],
      [2, 0],
      [2, NO_DATE],
      [4, crc32(data)],
      [4, data.length],
      [4, data.length],
      [2, fileName.length],
      [2, 0],
    ];
    const local = record([[4, LOCAL_HEADER], ...shared]);
    const central = record([
      [4, CENTRAL_HEADER],
      [2, ZIP_VERSION],
      ...shared,
      [2, 0],
      [2, 0],
      [2, 0],
      [4, 0],
      [4, offset],
    ]);
    files.push(local, fileName, data);
    directory.push(central, fileName);
    offset += local.length + fileName.length + data.length;
    directorySize += central.length + fileName.length;
  }
  const end = record([
    [4, END_RECORD],
    [2, 0],
    [2, 0],
    [2, entries.length],
    [2, entries.length],
    [4, directorySize],
    [4, offset],
    [2, 0],
  ]);
  return new Blob([...files, ...directory, end], { type: "application/zip" });
}
