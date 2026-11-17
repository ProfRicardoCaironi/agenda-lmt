import Badge from "../comuns/Badge";
import DeviceIcon from "../comuns/DeviceIcon";
import deviceVisualTone from "../../utilitarios/deviceTone.js";
import imagemAparelho from "../../utilitarios/imagemAparelho.js";

export default function DeviceCard({ device, onRequest }) {
  const visualTone = deviceVisualTone(device.tone);
  const photo = imagemAparelho(device);
  const needsLocation = !["LMT", "Maker"].includes(device.location);
  const unavailable = device.available === 0 || needsLocation;
  const statusTone = unavailable
    ? needsLocation ? "orange" : "red"
    : device.available < 4
      ? "orange"
      : "green";

  return (
    <article className={`device-card device-card-${visualTone}${photo ? " device-card-has-photo" : ""}`}>
      <div className={`device-visual visual-${visualTone}${photo ? " device-visual-photo" : ""}`}>
        {photo ? (
          <img
            className={`device-photo${device.type === "Notebook" ? " device-photo-landscape" : ""}${device.brand.toLowerCase() === "positivo" ? " device-photo-positive" : ""}`}
            src={photo}
            alt={`${device.brand} ${device.name}`}
          />
        ) : (
          <DeviceIcon type={device.type} name={device.name} />
        )}
        <em>{device.type}</em>
      </div>
      <div className="device-card-body">
        <div className="device-title">
          <div>
            <h3>{device.name}</h3>
            <p>{device.brand} · Local: <strong>{device.location}</strong></p>
          </div>
          <Badge tone={statusTone}>
            {needsLocation ? "Local não classificado" : unavailable ? "Indisponível" : "Disponível"}
          </Badge>
        </div>
        <div className="device-metrics">
          <div>
            <span>Total</span>
            <strong>{device.total}</strong>
          </div>
          <div>
            <span>Disponíveis</span>
            <strong className="available-number">{device.available}</strong>
          </div>
          <div>
            <span>Emprestados</span>
            <strong>{device.total - device.available}</strong>
          </div>
        </div>
        <button
          className="device-action"
          disabled={unavailable}
          onClick={() => onRequest(device)}
        >
          {needsLocation
            ? "Aguardando classificação do acervo"
            : unavailable
              ? "Sem disponibilidade"
              : "Registrar empréstimo"}
          <span>→</span>
        </button>
      </div>
    </article>
  );
}
