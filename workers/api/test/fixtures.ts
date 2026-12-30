// Real 24x16 fixtures generated once with Sharp and embedded as base64 so
// Worker tests stay independent of the processor package's native binaries.
// Dimensions are verified with the tiny header parsers below; full decoding is
// covered by services/tools-processor tests and scripts/local-e2e.ts.
export const INPUT_FIXTURES = {
  png: 'iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAYAAAAMJL+VAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAEJElEQVR4nAXBoavqXgDA8ZNekAeDh+Gmk24QYSAG00kGEQZiMJ1kGIOBGEwnGcZgMBZMJxlEGIjBdJJBLgwuCzed9II8GPzYv/H9fT5CCMFA/GIofiPFH0big6mQKPHJQoxZiwlazIiFYi/mGLEkEysqscEKzUVsuYsEJ3a8xIFWGLw48hY5vSgRIvjFIPjNMPiDDD4YBZJp8IkKxiyCCetghg4UcTBnHywxwYos2FAFGhtsuQQJ92CHCw68AkMbHPFBzjso6YMTQsjfDOQfhvIDKSUj+clUjlFywkLOWEuFlnNiuWQvVxi5IZOaSm6xMuEid9zlAScNL3mklTlelrzliV5ahAj/MAg/GIYSGX4yCsdMwwkqnLEIFetwjg6XxOGKfbjBhJos3FKFCTbccQkP3EODC4+8wpw2LPHhiXdo6cMzQqgPBkoyVJ9INWakJkzVDKUUCzVnrZZotSJWG/ZKY9SWTCVUaodVBy7KcFdHnMp5qZJWnfDK8lZnenVFiEgyiD4ZRmNkNGEUzZhGChXNWURL1tEKHW2II80+2mKihCzaUUUHbGS4REfuUY6LSl7RiTay+OjMO7rSRzeE0J8M9JihniD1jJFWTPUcpZcs9Iq13qC1JtZb9jrB6B2ZPlBpg9VHLjrnrkucPvHSllaf8frKW9/o9QMh0jGDdMIwnSFTxSidM02XqHTFIt2wTjU63RKnCft0h0kPZKmhSo/YNOeSltzTEy61vNIzbXrFpzfe6YM+dQhhJgzMjKFRSDNnZJZMzQplNiyMZm22aJMQmx17c8AYQ2aOVCbHmpKLOXE3FmfOvMyV1tzw5sHbOHrzRIhixqBQDIs5slgyKlZMiw2q0CyKLesiQRc74uLAvjCY4khW5FRFiS1OXArLvTjjiiuv4kZbPPCF41086YsvhLCKgZ0ztEukXTGyG6ZWo+yWhU1Y2x3aHoitYW+PGJuT2ZLKnrDWcrFn7vaKszde9kFrHd4+edsvevuNEPWcQb1kWK+Q9YZRrZnWW1SdsKh3rOsDujbE9ZF9nWPqkqw+UdUWW5+51Ffu9Q1XP3jVjrZ+4usv3vU3ff2DEG7JwK0Yug3SaUZuy9QlKLdj4Q6snUG7I7HL2bsS405kzlK5M9Zdubgbd/fAOcfLPWndF95983Y/9M4jRLNi0GwYNhrZbBk1CdNmh2oOLBrDujmim5y4Kdk3J0xjyZozVXPFNjcuzYN743DNk1fzRdt845sf3o2nb/4ihN8w8Jqh3yJ9wsjvmPoDyhsW/sja52hfEvsTe28x/kzmr1T+hvUPLt5x90+c/+Llv2n9D9573v4vvf+HEJ1m0G0Zdgmy2zHqDkw7g+qOLLqcdVeiuxNxZ9l3Z0x3JetuVN0D2zku3ZN794Xrvnl1P7Sdx3d/eXf/6Lv/+B/1eX7uHVsUwAAAAABJRU5ErkJggg==',
  jpg: '/9j/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAQABgDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABwAI/8QAGRAAAQUAAAAAAAAAAAAAAAAAAAYHIzKh/8QAFgEBAQEAAAAAAAAAAAAAAAAABgQI/8QAHhEAAQMEAwAAAAAAAAAAAAAAAAUGIgEDBDEhJDL/2gAMAwEAAhEDEQA/AMSJ1qaw4J6daisOD4nWprDgnJ5qaw4RYalrkJNZ/eZgGnmorDhGy081NYcIYWlKOzUqY/uvSZ//2Q==',
  avif: 'AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAA5waXRtAAAAAAABAAAAImlsb2MAAAAAREAAAQABAAAAAAD6AAEAAAAAAAAAVQAAACNpaW5mAAAAAAABAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAABgAAAAQAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAABdbWRhdBIACgg4EO/sICGg0jJHFMAEEEEEAO5cI+rXg9yXV3iqYyVT6y7TObzK8UhGc36hNUyLVHvCFmKjYSX+7KquK1IqW7yqNP00s8llxlIwhLOy4L64Q6A=',
  tiff: 'SUkqALgAAAD/2P/AABEIABAAGAMBIgACEQEDEQH/xABcAAEBAQAAAAAAAAAAAAAAAAAGAAcQAAIDAAAAAAAAAAAAAAAAAAAEBSIxAQEBAQAAAAAAAAAAAAAAAAAFAwcRAAIBAwUAAAAAAAAAAAAAAAAEIwIGMQMFISIy/9oADAMBAAIRAxEAPwDElILKCdSCyg+UgsoJ1ILKEF3MchGyXT5kAKkFlCNlUgsoQzpudcmpp3TBTIf/2REAAAEDAAEAAAAYAAAAAQEDAAEAAAAQAAAAAgEDAAMAAACaAQAAAwEDAAEAAAAHAAAABgEDAAEAAAAGAAAAEQEEAAEAAAAIAAAAEgEDAAEAAAABAAAAFQEDAAEAAAADAAAAFgEDAAEAAAAAAQAAFwEEAAEAAACwAAAAGgEFAAEAAACKAQAAGwEFAAEAAACSAQAAHAEDAAEAAAABAAAAKAEDAAEAAAACAAAAUwEDAAMAAACgAQAAWwEHAI4AAADWAQAAFAIFAAYAAACmAQAAAAAAADMzywAAAAgAMzPLAAAACAAIAAgACAABAAEAAQAAAAAAAQAAAP8AAAABAAAAgAAAAAEAAAD/AAAAAQAAAIAAAAABAAAA/wAAAAEAAAD/2P/bAEMABgYGBgcGBwgIBwoLCgsKDw4MDA4PFhAREBEQFiIVGRUVGRUiHiQeHB4kHjYqJiYqNj40MjQ+TERETF9aX3x8p//bAEMBBgYGBgcGBwgIBwoLCgsKDw4MDA4PFhAREBEQFiIVGRUVGRUiHiQeHB4kHjYqJiYqNj40MjQ+TERETF9aX3x8p//Z',
} as const;

export type FixtureFormat = keyof typeof INPUT_FIXTURES;

export function fixtureBytes(format: FixtureFormat): Uint8Array {
  return Buffer.from(INPUT_FIXTURES[format], 'base64');
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[start + i] ?? 0);
  return out;
}

export interface ParsedImageHeader {
  format: 'png' | 'jpg' | 'avif' | 'tiff';
  width: number;
  height: number;
}

/** Parses only the container header to confirm output format and dimensions. */
export function parseImageHeader(bytes: Uint8Array): ParsedImageHeader {
  if (bytes.length >= 24 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { format: 'png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue; }
      const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return {
          format: 'jpg',
          height: (bytes[offset + 5] << 8) | bytes[offset + 6],
          width: (bytes[offset + 7] << 8) | bytes[offset + 8],
        };
      }
      offset += 2 + length;
    }
    throw new Error('JPEG SOF marker not found.');
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp') {
    // AVIF stores dimensions in an ispe box (4 size + 4 type + 4 version/flags + width + height).
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let offset = 0; offset + 20 <= bytes.length; offset += 1) {
      if (ascii(bytes, offset + 4, 4) === 'ispe') {
        return { format: 'avif', width: view.getUint32(offset + 12), height: view.getUint32(offset + 16) };
      }
    }
    throw new Error('AVIF ispe box not found.');
  }
  if (bytes.length >= 4 && bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) {
    return { format: 'tiff', width: 0, height: 0 };
  }
  throw new Error('Unrecognized image header.');
}
