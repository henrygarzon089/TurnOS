/**
 * Matriz de trazabilidad REQ → tareas → pruebas → estado (design.md §8, tasks.md "Validación").
 *
 * - Lee specs/requirements.md para listar los REQ-NNN.n (criterios de aceptación).
 * - Lee specs/tasks.md para saber qué tareas citan cada REQ y su estado ([ ], [~], [x]).
 * - Busca en tests/ y supabase/tests/ los nombres de prueba que citan cada CA.
 * - Escribe specs/traceability.md.
 * - Con --hito=N falla (exit 1) si algún CA de los REQ de ese hito no tiene prueba.
 *
 * Uso: pnpm tsx scripts/traceability.ts [--hito=1]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HITOS: Record<string, [number, number][]> = {
  "0": [
    [15, 17],
    [30, 34],
  ],
  "1": [
    [1, 14],
    [33, 33],
  ],
  "2": [[18, 22]],
  "3": [[23, 29]],
  "4": [[35, 35]], // REQ-035 servicios por barbero (ADR-023)
  "5": [[36, 39]], // experiencia del cliente (ADR-025)
  "6": [[40, 43]], // aviso automático por WhatsApp (ADR-027)
  "7": [[44, 48]], // membresía familiar (ADR-030)
  "8": [[49, 54]], // citas a hora fija (ADR-033)
  "9": [[55, 59]], // tarjetas de regalo (ADR-034); "8" es de las citas, en paralelo
  "11": [[60, 64]], // limpieza y bioseguridad (ADR-037); el 10 está reservado
  "12": [[65, 69]], // punto de venta con comisión (ADR-038); 11 y 13 van en paralelo
  "13": [[70, 74]], // inventario de insumos y vitrina (ADR-039)
  "14": [[75, 75]], // rendimiento percibido y medición (ADR-043)
  "15": [[76, 77]], // inicio "Hoy" y menú del dueño (ADR-046)
  "16": [[78, 78]], // sistema visual nuevo (ADR-047)
  "17": [[79, 81]], // modo esencial, un solo negocio (ADR-055) y barbero de otro país (ADR-058)
  "18": [[82, 83]], // cobro y pantallas sin módulos apagados (ADR-060)
  "19": [[84, 84]], // Citas encendido en modo esencial (ADR-062)
  "20": [[85, 90]], // cliente con fotos y paso a paso (ADR-063)
  "21": [[91, 91]], // marca Gamma Club en la app (ADR-065)
  "22": [[92, 95]], // harness de los agentes (ADR-066)
  "23": [[96, 97]], // descripción de los servicios y del negocio (ADR-070)
  "24": [[98, 98]], // descripción de los productos del menú (ADR-072)
  "25": [[99, 99]], // Mi agenda del barbero (ADR-073)
  "26": [[100, 100]], // Importar de Fresha (ADR-076)
  "27": [[101, 101]], // web de Gamma Club en gammaclub.co (ADR-077); el 26 es Fresha, en paralelo
  "28": [[102, 102]], // Trabaja con nosotros (ADR-079)
  "29": [[103, 103]], // Fotos protagonistas, acordeones y menú por categoría (ADR-082)
  "31": [[105, 105]], // Símbolo del manual de marca v2.0 (ADR-084)
};

const req = readFileSync("specs/requirements.md", "utf8");
const tasks = readFileSync("specs/tasks.md", "utf8");

// Criterios: líneas "- REQ-003.5 ..." dentro de requirements.md
const criteria = [...req.matchAll(/^- (REQ-\d{3}\.\d+) /gm)].map((m) => m[1]);
const reqTitles = Object.fromEntries(
  [...req.matchAll(/^### (REQ-\d{3}) · (.+?) — [MD]$/gm)].map((m) => [m[1], m[2]]),
);

// Tareas: bloques "### [x] T-001 · ..." con sus líneas "- REQ: ..."
type Task = { id: string; status: string; reqs: Set<string> };
const taskBlocks = tasks.split(/^### /m).slice(1);
const taskList: Task[] = taskBlocks.map((b) => {
  const head = b.match(/^\[(.)\] (T-\d{3})/);
  const reqs = new Set<string>();
  const reqLine = b.match(/^- REQ: (.+)$/m)?.[1] ?? "";
  for (const m of reqLine.matchAll(/REQ-(\d{3})(?:\.(\d+))?(?:–(\d+)\.(\d+)|–(\d+))?/g)) {
    const base = m[1];
    reqs.add(`REQ-${base}`);
    if (m[2] && m[3] && m[4]) {
      for (let i = Number(m[2]); i <= Number(m[4]); i++) reqs.add(`REQ-${base}.${i}`);
    } else if (m[2] && m[5]) {
      for (let i = Number(m[2]); i <= Number(m[5]); i++) reqs.add(`REQ-${base}.${i}`);
    } else if (m[2]) {
      reqs.add(`REQ-${base}.${m[2]}`);
    }
  }
  return { id: head?.[2] ?? "?", status: head?.[1] ?? " ", reqs };
});

// Pruebas: cualquier archivo bajo tests/ o supabase/tests/ que mencione el CA
const testFiles: string[] = [];
function walk(dir: string) {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e);
    if (statSync(f).isDirectory()) walk(f);
    else if (/\.(tsx?|sql)$/.test(e)) testFiles.push(f);
  }
}
walk("tests");
walk("supabase/tests");
const testIndex = new Map<string, Set<string>>();
for (const f of testFiles) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/REQ-\d{3}(?:\.\d+)?/g)) {
    if (!testIndex.has(m[0])) testIndex.set(m[0], new Set());
    testIndex.get(m[0])!.add(f);
  }
}

const statusLabel: Record<string, string> = { " ": "pendiente", "~": "en curso", x: "hecha" };
const rows: string[] = [];
const missing: string[] = [];
const hitoArg = process.argv.find((a) => a.startsWith("--hito="))?.split("=")[1];
/** --check: solo verifica (no reescribe specs/traceability.md); lo usa la prueba de NFR-009. */
const checkOnly = process.argv.includes("--check");
// Un hito desconocido no tiene REQ: sin esto daría "0 sin prueba" sin revisar nada.
if (hitoArg && !HITOS[hitoArg]) {
  console.error(`traceability: el hito ${hitoArg} no existe en HITOS.`);
  process.exit(1);
}
const inHito = (reqNum: number) =>
  !hitoArg || HITOS[hitoArg].some(([a, b]) => reqNum >= a && reqNum <= b);

for (const ca of criteria) {
  const reqId = ca.split(".")[0];
  const reqNum = Number(reqId.slice(4));
  const tasksFor = taskList.filter((t) => t.reqs.has(reqId) || t.reqs.has(ca));
  const tests = [...(testIndex.get(ca) ?? [])];
  const done = tasksFor.length > 0 && tasksFor.every((t) => t.status === "x");
  const state = tests.length === 0 ? "sin prueba" : done ? "cubierto" : "prueba escrita";
  if (tests.length === 0 && inHito(reqNum)) missing.push(ca);
  rows.push(
    `| ${ca} | ${reqTitles[reqId] ?? ""} | ${tasksFor.map((t) => `${t.id} (${statusLabel[t.status]})`).join(", ") || "—"} | ${
      tests.map((t) => t.replace(/^.*\//, "")).join(", ") || "—"
    } | ${state} |`,
  );
}

const out = `# Matriz de trazabilidad

> Generada por \`scripts/traceability.ts\` el ${new Date().toISOString().slice(0, 10)}.
> Estado: **cubierto** = tareas hechas y prueba existente · **prueba escrita** = prueba existe, tarea sin cerrar · **sin prueba** = falta.

| CA | Requisito | Tareas | Pruebas | Estado |
|---|---|---|---|---|
${rows.join("\n")}
`;
if (!checkOnly) writeFileSync("specs/traceability.md", out);
console.log(
  `traceability: ${criteria.length} criterios, ${missing.length} sin prueba${hitoArg ? ` en el hito ${hitoArg}` : ""}.`,
);
if (hitoArg && missing.length) {
  console.error(missing.join("\n"));
  process.exit(1);
}
