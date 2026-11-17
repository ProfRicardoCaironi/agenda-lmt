import { useState } from "react";
import DeviceIcon from "../componentes/comuns/DeviceIcon";
import Icon from "../componentes/comuns/Icon";

export default function MapPage({ rooms = [] }) {
  const [selectedRoomId, setSelectedRoomId] = useState("lab-04");
  const mapRooms = rooms.filter((room) => room.kind !== "Acervo" || room.name === "LMT");
  const selectedRoom = mapRooms.find((room) => room.id === selectedRoomId) || mapRooms[0];
  const inventoryRooms = mapRooms.filter((room) => room.kind === "Acervo");
  const classroomsByBlock = (block) => mapRooms.filter(
    (room) => room.kind === "Sala de aula" && room.block === block,
  );
  const blockLabels = { A: "BLOCO KIDS A", B: "BLOCO KIDS B", C: "BLOCO 1", D: "BLOCO 2" };

  if (!selectedRoom) {
    return <div className="page-content empty-state">Nenhum local cadastrado.</div>;
  }

  const selectedRoomName = nomeSalaNoMapa(selectedRoom);

  return (
    <div className="page-content">
      <div className="page-intro">
        <div>
          <span className="eyebrow">VISÃO GERAL DO CAMPUS</span>
          <h2>Mapa da escola</h2>
          <p>Consulte os aparelhos guardados no LMT e veja o que está em uso nas salas de aula.</p>
        </div>
        <div className="map-legend">
          <span>
            <i className="legend-dot in-use" />
            Acervo LMT
          </span>
          <span>
            <i className="legend-dot free" />
            Salas de aula
          </span>
        </div>
      </div>
      <div className="map-layout">
        <section className="school-map">
          <RoomBlock
            className="block-a"
            label="ACERVO LMT"
            rooms={inventoryRooms}
            selectedRoom={selectedRoom}
            onSelect={(room) => setSelectedRoomId(room.id)}
          />
          <RoomBlock
            className="block-b"
            label={`${blockLabels.A} · SALAS DE AULA`}
            rooms={classroomsByBlock("A")}
            selectedRoom={selectedRoom}
            onSelect={(room) => setSelectedRoomId(room.id)}
          />
          <RoomBlock
            className="block-c"
            label={`${blockLabels.B} · SALAS DE AULA`}
            rooms={classroomsByBlock("B")}
            selectedRoom={selectedRoom}
            onSelect={(room) => setSelectedRoomId(room.id)}
          />
          <RoomBlock
            className="block-d"
            label={`${blockLabels.C} · SALAS DE AULA`}
            rooms={classroomsByBlock("C")}
            selectedRoom={selectedRoom}
            onSelect={(room) => setSelectedRoomId(room.id)}
          />
          <RoomBlock
            className="block-e"
            label={`${blockLabels.D} · SALAS DE AULA`}
            rooms={classroomsByBlock("D")}
            selectedRoom={selectedRoom}
            onSelect={(room) => setSelectedRoomId(room.id)}
          />
        </section>
        <aside className="room-detail">
          <span className="eyebrow">
            {selectedRoom.kind === "Sala de aula" ? `${blockLabels[selectedRoom.block || "A"]} · SALA SELECIONADA` : "ACERVO SELECIONADO"}
          </span>
          <div className="room-detail-title">
            <div className="room-pin"><Icon name={selectedRoom.kind === "Acervo" ? "inventory" : "map"} /></div>
            <div>
              <h3>{selectedRoomName}</h3>
              <p>{selectedRoom.kind}</p>
            </div>
          </div>
          <div className="detail-divider" />
          <span className="detail-label">
            {selectedRoom.kind === "Acervo" ? "DISPONIBILIDADE DO ACERVO" : "APARELHOS EM USO"}
          </span>
          {selectedRoom.kind === "Acervo" ? (
            selectedRoom.devices.map((device) => (
              <div className="used-device" key={device}>
                <span className="mini-device">{device === "Livre" ? <Icon name="check" /> : <DeviceIcon name={device} />}</span>
                <strong>{device}</strong>
              </div>
            ))
          ) : selectedRoom.loans?.length ? (
            selectedRoom.loans.map((loan) => (
              <div className="used-device room-loan" key={loan.id}>
                <span className="mini-device"><DeviceIcon name={loan.device} /></span>
                <div>
                  <strong>{loan.qty} × {loan.device}</strong>
                  <small>Devolução prevista: {loan.returnTime}</small>
                </div>
              </div>
            ))
          ) : (
            <p className="room-empty">
              {selectedRoom.isOccupied
                ? "Há um empréstimo ativo nesta sala. Os dados são restritos ao responsável e à administração."
                : "Nenhum empréstimo ativo nesta sala."}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function RoomBlock({
  className,
  label,
  rooms: blockRooms,
  selectedRoom,
  onSelect,
}) {
  return (
    <div className={`map-block ${className}`}>
      <span className="block-label">{label}</span>
      {blockRooms.map((room) => (
        <button
          type="button"
          key={room.id}
          aria-pressed={selectedRoom.id === room.id}
          className={`room ${selectedRoom.id === room.id ? "selected" : ""} ${room.kind !== "Acervo" && !room.isOccupied ? "free-room" : ""}`}
          onClick={() => onSelect(room)}
        >
          <strong>{nomeSalaNoMapa(room)}</strong>
          <small>
            {room.kind === "Acervo"
              ? room.kind
              : room.isOccupied
                ? "Em uso"
                : "Livre"}
          </small>
        </button>
      ))}
    </div>
  );
}

function nomeSalaNoMapa(room) {
  const blockName = { C: "1", D: "2" }[room.block];
  if (!blockName) return room.name;

  return room.name.replace(/ - Bloco [CD]$/, ` - Bloco ${blockName}`);
}
