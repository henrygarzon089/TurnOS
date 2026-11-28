/**
 * Íconos de la app y archivos de la marca Gamma Club (REQ-091.8, REQ-105; design §27.4 y §37).
 *
 * Se corre a mano (`pnpm tsx scripts/brand-icons.ts`) y lo que escribe queda en el repo; el build
 * no lo usa. Fuente: el manual de marca v2.0 (docs/marca/README.md), con sus trazos tal cual.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const NAVY = "#14254A";
const CREAM = "#F3F0EA";
const WHITE = "#FFFFFF";
const RED = "#E02B3B";
const RED_ON_NAVY = "#F0394A";

const TILT = "rotate(-12 50 50)";

/**
 * Símbolo completo v2.0 en su caja de 100 × 100: hojas, aro rojo y tornillo. `ground` es el color
 * del fondo, que llevan el tornillo y el filo de la hoja de encima.
 */
function symbol(blade: string, ground: string, ring: string): string {
  return [
    `<g transform="${TILT}">`,
    `<path d="M88 12 L44 54 L47 60 L56 53 Q74 36 88 12 Z" fill="${blade}"/>`,
    `<path d="M12 12 L56 54 L53 60 L44 53 Q26 36 12 12 Z" fill="${blade}" stroke="${ground}" stroke-width="2.5" stroke-linejoin="round"/>`,
    `<path d="M46 59 C37 68 40 80 50 80 C60 80 63 68 54 59" fill="none" stroke="${ring}" stroke-width="6" stroke-linecap="round"/>`,
    `<circle cx="50" cy="49" r="3" fill="${ground}"/>`,
    `</g>`,
  ].join("");
}

/** Versión simplificada v2.0 (≤ 40 px): hojas anchas sin filo y aro grueso. */
function simpleSymbol(blade: string, ring: string): string {
  return [
    `<g transform="${TILT}">`,
    `<path d="M90 8 L42 56 L48 64 L58 54 Q76 36 90 8 Z" fill="${blade}"/>`,
    `<path d="M10 8 L58 56 L52 64 L42 54 Q24 36 10 8 Z" fill="${blade}"/>`,
    `<circle cx="50" cy="74" r="10" fill="none" stroke="${ring}" stroke-width="10"/>`,
    `</g>`,
  ].join("");
}

const svg = (viewBox: string, body: string, label = "Gamma Club") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${label}">${body}</svg>\n`;

/** Ícono en cuadro navy del manual (esquinas 24/100): el símbolo ocupa la caja entera. */
export const ICON_SQUARE_SVG = svg(
  "0 0 100 100",
  `<rect width="100" height="100" rx="24" fill="${NAVY}"/>${symbol(CREAM, NAVY, RED_ON_NAVY)}`,
);

/** Puntos del contorno del símbolo (con medio trazo) antes de inclinarlo. */
function outline(): [number, number][] {
  const pts: [number, number][] = [
    [88, 12],
    [12, 12],
    [44, 54],
    [47, 60],
    [56, 53],
    [56, 54],
    [53, 60],
    [44, 53],
  ];
  // aro: curva de Bézier con medio trazo (3) alrededor de cada punto
  const c = [
    [46, 59],
    [37, 68],
    [40, 80],
    [50, 80],
    [60, 80],
    [63, 68],
    [54, 59],
  ];
  for (const seg of [c.slice(0, 4), c.slice(3, 7)]) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
      const x = k.reduce((a, w, j) => a + w * seg[j][0], 0);
      const y = k.reduce((a, w, j) => a + w * seg[j][1], 0);
      for (let a = 0; a < 8; a++)
        pts.push([x + 3 * Math.cos((a * Math.PI) / 4), y + 3 * Math.sin((a * Math.PI) / 4)]);
    }
  }
  return pts;
}

/** El contorno ya inclinado −12° alrededor de (50,50), como lo dibuja `TILT`. */
function tilted(): [number, number][] {
  const r = (-12 * Math.PI) / 180;
  return outline().map(([x, y]) => [
    50 + (x - 50) * Math.cos(r) - (y - 50) * Math.sin(r),
    50 + (x - 50) * Math.sin(r) + (y - 50) * Math.cos(r),
  ]);
}

/** Centro de la caja que encierra el símbolo inclinado y radio que lo contiene todo. */
const T = tilted();
export const SYMBOL_CENTER = {
  x: (Math.min(...T.map((p) => p[0])) + Math.max(...T.map((p) => p[0]))) / 2,
  y: (Math.min(...T.map((p) => p[1])) + Math.max(...T.map((p) => p[1]))) / 2,
};
export const SYMBOL_RADIUS =
  Math.max(...T.map(([x, y]) => Math.hypot(x - SYMBOL_CENTER.x, y - SYMBOL_CENTER.y))) + 1.25; // + filo

/**
 * Fondo navy a sangre (las esquinas las pone el sistema) y símbolo dentro del círculo de la zona
 * segura: 80 % central, con un margen para que nada roce el borde.
 */
export function fullBleedSvg(size: number, safeFraction = 0.74): string {
  const scale = ((size * safeFraction) / 2 / SYMBOL_RADIUS).toFixed(4);
  const tx = (size / 2 - SYMBOL_CENTER.x * Number(scale)).toFixed(2);
  const ty = (size / 2 - SYMBOL_CENTER.y * Number(scale)).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${NAVY}"/><g transform="translate(${tx},${ty}) scale(${scale})">${symbol(CREAM, NAVY, RED_ON_NAVY)}</g></svg>`;
}

/** Versión simplificada en cuadro navy (esquinas 22/100), para el favicon. */
const FAVICON_SVG = svg(
  "0 0 100 100",
  `<rect width="100" height="100" rx="22" fill="${NAVY}"/>${simpleSymbol(CREAM, RED_ON_NAVY)}`,
);

/** Logo principal: símbolo arriba, nombre y descriptor abajo (manual, pág. 04). */
function mainLogo(bg: string, blade: string, ring: string, name: string, tag: string): string {
  return svg(
    "0 0 400 300",
    `<rect width="400" height="300" fill="${bg}"/><g transform="translate(150,30)">${symbol(blade, bg, ring)}</g>` +
      `<text x="203" y="190" text-anchor="middle" font-family="Montserrat, sans-serif" font-weight="600" font-size="30" letter-spacing="9" fill="${name}">GAMMA CLUB</text>` +
      `<text x="201" y="220" text-anchor="middle" font-family="Montserrat, sans-serif" font-weight="400" font-size="12" letter-spacing="4" fill="${tag}">CUIDADO PERSONAL PREMIUM</text>`,
    "Gamma Club, cuidado personal premium",
  );
}

/**
 * Archivos de docs/marca/logos/ (REQ-105.4). Los símbolos sueltos no traen fondo: el tornillo y
 * el filo van del fondo para el que están hechos (blanco o navy).
 */
export const LOGO_FILES: Record<string, string> = {
  "simbolo-positivo.svg": svg("0 0 100 100", symbol(NAVY, WHITE, RED)),
  "simbolo-negativo.svg": svg("0 0 100 100", symbol(CREAM, NAVY, RED_ON_NAVY)),
  "simbolo-mono-navy.svg": svg("0 0 100 100", symbol(NAVY, WHITE, NAVY)),
  "simbolo-mono-blanco.svg": svg("0 0 100 100", symbol(WHITE, NAVY, WHITE)),
  "icono-cuadro-navy.svg": ICON_SQUARE_SVG,
  "icono-cuadro-crema.svg": svg(
    "0 0 100 100",
    `<rect width="100" height="100" rx="24" fill="${CREAM}"/>${symbol(NAVY, CREAM, RED)}`,
  ),
  "icono-simplificado.svg": FAVICON_SVG,
  "logo-principal-positivo.svg": mainLogo(WHITE, NAVY, RED, NAVY, "#4A4F5C"),
  "logo-principal-negativo.svg": mainLogo(NAVY, CREAM, RED_ON_NAVY, WHITE, "#D5DBE8"),
};

async function png(svg: string, size: number): Promise<Buffer> {
  return sharp(Buffer.from(svg), { density: 72 * Math.max(1, size / 100) })
    .resize(size, size)
    .png()
    .toBuffer();
}

/** ICO con entradas PNG (las aceptan todos los navegadores actuales). */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

async function main() {
  const root = process.cwd();
  const icons = join(root, "public/icons");
  const out: [string, Buffer][] = [
    [join(icons, "icon-192.png"), await png(ICON_SQUARE_SVG, 192)],
    [join(icons, "icon-512.png"), await png(ICON_SQUARE_SVG, 512)],
    [join(icons, "icon-512-maskable.png"), await png(fullBleedSvg(512), 512)],
    // iPhone redondea las esquinas y no acepta transparencia: fondo a sangre
    [join(icons, "apple-touch-icon.png"), await png(fullBleedSvg(180, 0.8), 180)],
    [join(root, "docs/marca/logos/logo-negocio-256.png"), await png(ICON_SQUARE_SVG, 256)],
    [
      join(root, "src/app/favicon.ico"),
      ico([
        { size: 16, data: await png(FAVICON_SVG, 16) },
        { size: 32, data: await png(FAVICON_SVG, 32) },
        { size: 48, data: await png(ICON_SQUARE_SVG, 48) },
      ]),
    ],
  ];
  for (const [name, body] of Object.entries(LOGO_FILES))
    out.push([join(root, "docs/marca/logos", name), Buffer.from(body)]);
  for (const [path, data] of out) {
    writeFileSync(path, data);
    console.log(`brand-icons: ${path.replace(root + "/", "")} (${data.length} bytes)`);
  }
}

if (process.argv[1]?.endsWith("brand-icons.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
