/**
 * Símbolo de Gamma Club (REQ-091.7, REQ-105; design §27.3 y §37; manual v2.0 en docs/marca/): una
 * tijera abierta inclinada −12° cuyo aro rojo cierra la letra γ; el aro es el único acento rojo y
 * el tornillo y el filo de la hoja de encima van del color del fondo. SVG en el código y colores
 * solo de tokens (REQ-078.1). Bajo 40 px va la versión simplificada del manual.
 */
type Variant = "positivo" | "negativo";

/** blade = hojas; ground = partes del color del fondo (tornillo y filo); ring = aro rojo. */
const LOOK: Record<
  Variant,
  { blade: string; groundFill: string; groundStroke: string; ring: string }
> = {
  positivo: {
    blade: "fill-brand",
    groundFill: "fill-card",
    groundStroke: "stroke-card",
    ring: "stroke-accent",
  },
  negativo: {
    blade: "fill-surface",
    groundFill: "fill-brand",
    groundStroke: "stroke-brand",
    ring: "stroke-accent-mark",
  },
};

export function GammaMark({
  variant = "positivo",
  size,
  decorative = false,
  className = "",
}: {
  variant?: Variant;
  /** Lado en px. */
  size: number;
  /** Va junto al nombre escrito: el lector de pantalla no lo repite. */
  decorative?: boolean;
  className?: string;
}) {
  const look = LOOK[variant];
  const simple = size < 40;
  const a11y = decorative
    ? ({ "aria-hidden": true } as const)
    : ({ role: "img", "aria-label": "Gamma Club" } as const);
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      data-gamma-mark=""
      data-variant={variant}
      data-version={simple ? "simplificado" : "completo"}
      className={`shrink-0 ${className}`}
      {...a11y}
    >
      <g transform="rotate(-12 50 50)">
        {simple ? (
          <>
            <path
              d="M90 8 L42 56 L48 64 L58 54 Q76 36 90 8 Z"
              data-part="hoja"
              className={look.blade}
            />
            <path
              d="M10 8 L58 56 L52 64 L42 54 Q24 36 10 8 Z"
              data-part="hoja"
              className={look.blade}
            />
            <circle cx="50" cy="74" r="10" fill="none" strokeWidth="10" className={look.ring} />
          </>
        ) : (
          <>
            <path
              d="M88 12 L44 54 L47 60 L56 53 Q74 36 88 12 Z"
              data-part="hoja"
              className={look.blade}
            />
            <path
              d="M12 12 L56 54 L53 60 L44 53 Q26 36 12 12 Z"
              data-part="hoja"
              className={`${look.blade} ${look.groundStroke}`}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="M46 59 C37 68 40 80 50 80 C60 80 63 68 54 59"
              data-part="aro"
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              className={look.ring}
            />
            <circle cx="50" cy="49" r="3" data-part="tornillo" className={look.groundFill} />
          </>
        )}
      </g>
    </svg>
  );
}

/** Nombre escrito de la marca: Montserrat 600, mayúsculas, espaciado 0,3 em (manual, pág. 07). */
export function GammaWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-semibold tracking-[0.3em] uppercase ${className}`}>GAMMA CLUB</span>
  );
}
