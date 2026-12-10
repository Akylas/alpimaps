#!/usr/bin/env node
// The pattern sprites of color e-ink (eink-color.mss). Massif's are dark grey with a partial alpha, and a tint
// (`polygon-pattern-fill`) multiplies that grey: a green tint of it is nearly black. So each is redrawn here in
// its color, alpha kept, as dev_assets/styles/massif/icons/pattern-<name>-eink-color.png.
// `node scripts/massif-eink-color-sprites.mjs` rewrites them from the package's sprites.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

// the hues of eink-color.mss: green for what grows, blue for water and ice, orange for the fields and the sand, rust for the rock
const GREEN = '#1f9a45';
const BLUE = '#1f5fc4';
const ORANGE = '#f08a00';
const RUST = '#9a3412';

// [name of the output, Massif's sprite, color]
export const SPRITES = [
    ['wood', 'wood', GREEN],
    ['scrub', 'scrub', GREEN],
    ['grass', 'grass', GREEN],
    ['park', 'park', GREEN],
    ['golf', 'pitch', GREEN],
    ['vineyard', 'vineyard', GREEN],
    ['orchard', 'orchard', GREEN],
    ['cemetery', 'cemetery', GREEN],
    ['farmland', 'farmland', ORANGE],
    ['sand', 'sand', ORANGE],
    ['rock', 'rock', RUST],
    ['wetland', 'wetland', BLUE],
    ['glacier', 'glacier', BLUE],
    ['pitch', 'pitch', BLUE],
    ['water', 'water', BLUE]
];

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** An 8-bit RGBA PNG: its size and its pixels, four bytes each. */
export function decodePng(buffer) {
    let width = 0;
    let height = 0;
    const data = [];
    for (let offset = SIGNATURE.length; offset < buffer.length; ) {
        const length = buffer.readUInt32BE(offset);
        const type = buffer.toString('latin1', offset + 4, offset + 8);
        const chunk = buffer.subarray(offset + 8, offset + 8 + length);
        if (type === 'IHDR') {
            width = chunk.readUInt32BE(0);
            height = chunk.readUInt32BE(4);
            if (chunk[8] !== 8 || chunk[9] !== 6 || chunk[12] !== 0) {
                throw new Error('massif-eink-color-sprites: only 8-bit RGBA PNGs, not interlaced');
            }
        } else if (type === 'IDAT') {
            data.push(chunk);
        }
        offset += length + 12;
    }
    const raw = inflateSync(Buffer.concat(data));
    const stride = width * 4;
    const pixels = Buffer.alloc(stride * height);
    for (let row = 0; row < height; row++) {
        const filter = raw[row * (stride + 1)];
        for (let index = 0; index < stride; index++) {
            const value = raw[row * (stride + 1) + 1 + index];
            const left = index >= 4 ? pixels[row * stride + index - 4] : 0;
            const up = row ? pixels[(row - 1) * stride + index] : 0;
            const upLeft = row && index >= 4 ? pixels[(row - 1) * stride + index - 4] : 0;
            const paeth = () => {
                const estimate = left + up - upLeft;
                const [distLeft, distUp, distUpLeft] = [left, up, upLeft].map((neighbor) => Math.abs(estimate - neighbor));
                return distLeft <= distUp && distLeft <= distUpLeft ? left : distUp <= distUpLeft ? up : upLeft;
            };
            pixels[row * stride + index] = (value + [0, left, up, (left + up) >> 1, paeth()][filter]) & 255;
        }
    }
    return { width, height, pixels };
}

function encodePng({ width, height, pixels }) {
    const chunk = (type, content) => {
        const body = Buffer.concat([Buffer.from(type, 'latin1'), content]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(body));
        const length = Buffer.alloc(4);
        length.writeUInt32BE(content.length);
        return Buffer.concat([length, body, crc]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6, 0, 0, 0], 8);
    const rows = Buffer.alloc((width * 4 + 1) * height);
    for (let row = 0; row < height; row++) {
        pixels.copy(rows, row * (width * 4 + 1) + 1, row * width * 4, (row + 1) * width * 4);
    }
    return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** `buffer` is a PNG: the same, every pixel the `hex` color, its alpha kept. */
export function recolorPng(buffer, hex) {
    const image = decodePng(buffer);
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
    for (let index = 0; index < image.pixels.length; index += 4) {
        image.pixels.set([red, green, blue], index);
    }
    return encodePng(image);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    for (const [name, source, hex] of SPRITES) {
        const sprite = readFileSync(join(root, `node_modules/@massif-maps/styles/cartocss-iconfont/icons/pattern-${source}.png`));
        writeFileSync(join(root, `dev_assets/styles/massif/icons/pattern-${name}-eink-color.png`), recolorPng(sprite, hex));
    }
}
