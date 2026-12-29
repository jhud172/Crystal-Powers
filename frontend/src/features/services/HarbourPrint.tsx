import type { ReactNode } from "react";

// Fictional sample artwork retains its ink colours across all five appearances.
export function printInks(revised: boolean) {
  return revised
    ? { ink: "#25285c", paper: "#f4d5d2", highlight: "#f4f2c8", mid: "#7c73bc" }
    : { ink: "#104249", paper: "#ffedc8", highlight: "#f7623b", mid: "#30a895" };
}

export function PrintSheet({ name, revised, children }: { name: string; revised: boolean; children: ReactNode }) {
  const { ink, paper } = printInks(revised);
  return <svg viewBox="0 0 160 226" role="img"
    aria-label={name + (revised ? " proof 2 in indigo and pink" : " proof 1 in teal and orange")}>
    <rect width="160" height="226" fill={paper} />
    {children}
    <text x="80" y="208" textAnchor="middle" fontFamily="Georgia, serif" fontSize="27" fill={ink}>{name}</text>
  </svg>;
}

export function HarbourPrint({ revised = false }: { revised?: boolean }) {
  const { ink, paper, highlight, mid } = printInks(revised);
  return <PrintSheet name="Harbour" revised={revised}>
    <rect x="10" y="10" width="140" height="167" fill={revised ? ink : "#ffba7e"} />
    <circle cx="99" cy="72" r="40" fill={highlight} />
    <path d="M10 94L40 78L61 90L91 81L106 87L150 69V177H10Z" fill={mid} />
    <path d="M10 113L49 102L74 106L93 102L150 110V177H10Z" fill={ink} />
    <path d="M96 63V131H55ZM100 82L126 131H100ZM53 135H132L119 144H67Z" fill={paper} />
    <path d="M24 153H68M82 153H130M50 160H112M31 166H81" stroke={mid} strokeWidth="2" />
  </PrintSheet>;
}
