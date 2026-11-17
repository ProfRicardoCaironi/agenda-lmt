import imagemPositivo from "../img/positivo-ruim.jpeg";
import imagemRedmi11 from "../img/redmi-11.jpeg";
import imagemRedmi12 from "../img/redmi-12.jpeg";
import imagemDellTagBranca from "../img/dell-tag-branco.jpeg";
import imagemDellTagPreta from "../img/dell-tag-preto.jpeg";

export default function imagemAparelho(device) {
  const identificacao = `${device.name} ${device.brand}`.toLocaleLowerCase("pt-BR");
  if (identificacao.includes("dell - a")) return imagemDellTagPreta;
  if (identificacao.includes("dell - b")) return imagemDellTagBranca;
  if (identificacao.includes("positivo")) return imagemPositivo;
  if (/redmi\D*11/.test(identificacao)) return imagemRedmi11;
  if (/redmi\D*12/.test(identificacao)) return imagemRedmi12;
  return null;
}
