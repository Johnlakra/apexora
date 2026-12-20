export const brand = {
  night: "#000E25",
  navy: "#0A1F44",
  navy2: "#13305F",
  gold: "#C9A45C",
  gold2: "#E7CF9A",
  ivory: "#FBF7EE",
  sand: "#F2EADB",
  ink: "#0D1B33",
  muted: "#4E5A70",
  soft: "#B9C2D3",
  line: "#E3D7BE",
} as const;
export type BrandColor = keyof typeof brand;
