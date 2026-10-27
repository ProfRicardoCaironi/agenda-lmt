const tonsVisuais = new Set(["blue", "red", "dark", "green", "purple", "orange"]);
const tonsDescritivos = {
  azul: "blue",
  preto: "dark",
  preta: "dark",
  cinza: "dark",
};

export default function deviceVisualTone(tone) {
  const normalizedTone = String(tone || "").trim().toLocaleLowerCase("pt-BR");
  if (tonsVisuais.has(normalizedTone)) return normalizedTone;

  const descriptiveTone = normalizedTone.split(/[\s-]/)[0];
  return tonsDescritivos[descriptiveTone] || "blue";
}
