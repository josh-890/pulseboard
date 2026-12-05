import { useId } from "react";
import { cn } from "@/lib/utils";
import { poseFigureGeometry, type EmShape, type FigureShape, type PoseFigure as PoseFigureData } from "@/lib/pose-figure";

export type PoseFigureProps = {
  figure: PoseFigureData;
  className?: string;
  title?: string;
  /** Parts stressed on this tile (head, torso, lArm …) — drawn in the accent colour */
  emphasis?: readonly string[];
};

/** The emphasis colour: depth already speaks through opacity, so emphasis speaks through hue */
const EM_CLASS = "text-sky-600 dark:text-sky-400";

/**
 * A pose figure (2026-12-05): the standard pictogram drawn from a sketch's traced
 * points — in the text colour, so it follows light and dark. Each layer is cut by the
 * gap around the layers above it (a front arm stays visible across the body); pussy and
 * anus are cut out of the figure where they lie on it, drawn filled where they do not.
 */
export function PoseFigure({ figure, className, title, emphasis }: PoseFigureProps) {
  const uid = useId().replace(/:/g, "");
  const g = poseFigureGeometry(figure, emphasis);
  const box = { maskUnits: "userSpaceOnUse" as const, x: 0, y: 0, width: g.size, height: g.size };
  return (
    <svg
      viewBox={`0 0 ${g.size} ${g.size}`}
      className={cn("block", className)}
      data-testid="pose-figure"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        {g.layers.map((layer, i) =>
          i < g.layers.length - 1 ? (
            <mask key={layer.name} id={`${uid}-${layer.name}`} {...box}>
              <rect width={g.size} height={g.size} fill="white" />
              {g.layers.slice(i + 1).flatMap((above) => above.shapes.map((s, k) => <Shape key={`${above.name}-${k}`} shape={s} grow={g.gap} color="black" />))}
            </mask>
          ) : null,
        )}
        {g.cutMarks.length > 0 && (
          <mask id={`${uid}-marks`} {...box}>
            <rect width={g.size} height={g.size} fill="white" />
            {g.cutMarks.map((s, k) => (
              <Shape key={k} shape={s} grow={0} color="black" />
            ))}
          </mask>
        )}
      </defs>
      <g mask={g.cutMarks.length > 0 ? `url(#${uid}-marks)` : undefined}>
        {g.layers.map((layer, i) => (
          <g key={layer.name} opacity={layer.opacity} mask={i < g.layers.length - 1 ? `url(#${uid}-${layer.name})` : undefined} data-layer={layer.name}>
            {layer.shapes.map((s, k) => (
              <Shape key={k} shape={s} grow={0} color="currentColor" className={(s as EmShape).em ? EM_CLASS : undefined} />
            ))}
          </g>
        ))}
      </g>
      {g.fillMarks.map((s, k) => (
        <Shape key={`m${k}`} shape={s} grow={0} color="currentColor" />
      ))}
    </svg>
  );
}

function Shape({ shape, grow, color, className }: { shape: FigureShape; grow: number; color: string; className?: string }) {
  if (shape.kind === "circle") return <circle cx={shape.c[0]} cy={shape.c[1]} r={shape.r + grow} fill={color} className={className} data-em={className ? "true" : undefined} />;
  const d = shape.points.map((p) => p.join(",")).join(" ");
  const common = { stroke: color, strokeWidth: shape.width + 2 * grow, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, className, "data-em": className ? "true" : undefined };
  return shape.closed ? <polygon points={d} fill={color} {...common} /> : <polyline points={d} fill="none" {...common} />;
}
