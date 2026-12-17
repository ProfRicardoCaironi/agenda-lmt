import React, { useEffect, useRef, useState } from 'react';
import DeviceIcon from '../comuns/DeviceIcon';
import deviceVisualTone from '../../utilitarios/deviceTone.js';
import { criarDataHorarioEscolar, partesHorarioEscolar } from '../../utilitarios/horarioEscolar.js';

function dataAtualParaInput() {
  const { year, month, day } = partesHorarioEscolar(new Date());
  return [year, month, day].map((value) => String(value).padStart(2, '0')).join('-');
}

function horarioAtualParaInput() {
  const { hour, minute } = partesHorarioEscolar(new Date());
  return [hour, minute].map((value) => String(value).padStart(2, '0')).join(':');
}

export default function LoanModal({ device, rooms = [], funcionario, onClose, onConfirm }) {
  const responsavel = (funcionario?.nome || '').trim().toUpperCase();
  const [quantidade, setQuantidade] = useState('1');
  const [erroQuantidade, setErroQuantidade] = useState('');
  const [salaId, setSalaId] = useState('lab-04');
  const [dataReserva, setDataReserva] = useState(dataAtualParaInput);
  const [horaReserva, setHoraReserva] = useState(horarioAtualParaInput);
  const [dataDevolucao, setDataDevolucao] = useState(dataAtualParaInput);
  const [horaDevolucao, setHoraDevolucao] = useState('');
  const [erroHorario, setErroHorario] = useState('');
  const [sucesso, setSucesso] = useState(false);
  const [mensagemSucesso, setMensagemSucesso] = useState('');
  const [erroSolicitacao, setErroSolicitacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const timerRef = useRef(null);
  const visualTone = deviceVisualTone(device?.tone);
  const salasDeAula = rooms.filter((room) => room.kind === 'Sala de aula');
  const salaSelecionadaId = salasDeAula.some((room) => room.id === salaId)
    ? salaId
    : salasDeAula[0]?.id || '';

  useEffect(() => () => clearTimeout(timerRef.current), []);

  if (!device) return null;

  const dataHoje = dataAtualParaInput();

  const handleConfirmar = async () => {
    if (salvando) return;
    if (!responsavel) {
      setErroSolicitacao('Não foi possível identificar o usuário logado.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataReserva) || !/^\d{2}:\d{2}$/.test(horaReserva)) {
      setErroHorario('Informe a data e o horário da reserva.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataDevolucao) || !/^\d{2}:\d{2}$/.test(horaDevolucao)) {
      setErroHorario('Informe a data e o horário previstos para a devolução.');
      return;
    }

    const [anoRes, mesRes, diaRes] = dataReserva.split('-').map(Number);
    const [horaRes, minRes] = horaReserva.split(':').map(Number);
    const dataInicio = criarDataHorarioEscolar({
      year: anoRes,
      month: mesRes,
      day: diaRes,
      hour: horaRes,
      minute: minRes,
    });

    const [ano, mes, dia] = dataDevolucao.split('-').map(Number);
    const [hora, minuto] = horaDevolucao.split(':').map(Number);
    const dataPrevista = criarDataHorarioEscolar({
      year: ano,
      month: mes,
      day: dia,
      hour: hora,
      minute: minuto,
    });

    if (dataPrevista.getTime() <= dataInicio.getTime()) {
      setErroHorario('A devolução prevista deve ser posterior à data e ao horário da reserva.');
      return;
    }
    setErroHorario('');

    const quantidadeSolicitada = Number(quantidade);
    if (
      !Number.isInteger(quantidadeSolicitada) ||
      quantidadeSolicitada < 1 ||
      quantidadeSolicitada > device.available
    ) {
      setErroQuantidade(`Informe uma quantidade entre 1 e ${device.available}.`);
      return;
    }
    setErroQuantidade('');
    if (!salaSelecionadaId) {
      setErroSolicitacao('Cadastre uma sala antes de solicitar um aparelho.');
      return;
    }

    const dadosEmprestimo = {
      deviceId: device.id,
      responsible: responsavel,
      qty: quantidade,
      roomId: salaSelecionadaId,
      startAt: dataInicio.toISOString(),
      returnAt: dataPrevista.toISOString(),
    };

    setErroSolicitacao('');
    setSalvando(true);
    try {
      const result = onConfirm ? await onConfirm(dadosEmprestimo) : null;
      setMensagemSucesso(result?.message || 'Empréstimo registrado com sucesso.');
    } catch (error) {
      setErroSolicitacao(error.message);
      setSalvando(false);
      return;
    }

    setSucesso(true);
    timerRef.current = setTimeout(() => {
      setSucesso(false);
      onClose();
    }, 1500);
  };

  const handleClose = () => {
    if (!salvando) onClose();
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={handleClose} disabled={salvando}>
          ×
        </button>

        {sucesso ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <h2 style={{ color: 'green' }}>✓ Empréstimo registrado!</h2>
            <p>Responsável: <strong>{responsavel}</strong></p>
            <p style={{ fontSize: '0.9rem', color: '#666' }}>{mensagemSucesso}</p>
          </div>
        ) : (
          <>
            <span className="eyebrow">NOVO EMPRÉSTIMO</span>
            <h2>Registrar empréstimo</h2>
            <p className="modal-subtitle">
              Confira seu nome, escolha a sala de aula e as datas de reserva e devolução.
            </p>
            <div className="modal-device">
              <div className={`device-visual visual-${visualTone}`}>
                <DeviceIcon type={device.type} name={device.name} />
              </div>
              <div>
                <strong>{device.name}</strong>
                <small>{device.brand} · {device.available} disponíveis</small>
              </div>
            </div>

            <label>
              Responsável (conta conectada)
              <input
                type="text"
                value={responsavel}
                readOnly
                style={{ backgroundColor: '#f5f6f8', color: '#5f6773', cursor: 'not-allowed' }}
              />
            </label>

            <div className="modal-grid-2">
              <label>
                Quantidade
                <input
                  type="number"
                  value={quantidade}
                  aria-invalid={Boolean(erroQuantidade)}
                  onChange={(e) => {
                    setQuantidade(e.target.value);
                    setErroQuantidade('');
                  }}
                  min="1"
                  max={device.available}
                />
                {erroQuantidade && (
                  <small role="alert" style={{ color: '#c62828' }}>
                    {erroQuantidade}
                  </small>
                )}
              </label>

              <label>
                Sala de aula de utilização
                <select
                  value={salaSelecionadaId}
                  onChange={(event) => setSalaId(event.target.value)}
                  required
                  disabled={salasDeAula.length === 0}
                >
                  {salasDeAula.map((room) => (
                    <option key={room.id} value={room.id}>{room.name}</option>
                  ))}
                </select>
                {salasDeAula.length === 0 && (
                  <small role="alert" style={{ color: '#c62828' }}>
                    Não há salas cadastradas.
                  </small>
                )}
              </label>
            </div>

            <div className="modal-grid-2">
              <label>
                Data da reserva
                <input
                  type="date"
                  min={dataHoje}
                  value={dataReserva}
                  onChange={(e) => {
                    const novaData = e.target.value;
                    setDataReserva(novaData);
                    if (dataDevolucao < novaData) setDataDevolucao(novaData);
                    setErroHorario('');
                  }}
                  required
                />
              </label>

              <label>
                Horário da reserva
                <input
                  type="time"
                  value={horaReserva}
                  onChange={(e) => {
                    setHoraReserva(e.target.value);
                    setErroHorario('');
                  }}
                  required
                />
              </label>
            </div>

            <div className="modal-grid-2">
              <label>
                Data prevista de devolução
                <input
                  type="date"
                  min={dataReserva}
                  value={dataDevolucao}
                  onChange={(e) => {
                    setDataDevolucao(e.target.value);
                    setErroHorario('');
                  }}
                  required
                />
              </label>

              <label>
                Horário previsto de devolução
                <input
                  type="time"
                  min={dataDevolucao === dataReserva ? horaReserva : undefined}
                  value={horaDevolucao}
                  aria-invalid={Boolean(erroHorario)}
                  onChange={(e) => {
                    setHoraDevolucao(e.target.value);
                    setErroHorario('');
                  }}
                  required
                />
              </label>
            </div>

            <small style={{ display: 'block', marginTop: '6px', color: '#707783' }}>
              A devolução deve ser posterior à data e ao horário da reserva.
            </small>
            {erroHorario && (
              <small role="alert" style={{ display: 'block', marginTop: '4px', color: '#c62828' }}>
                {erroHorario}
              </small>
            )}

            {erroSolicitacao && (
              <p className="form-error" role="alert">{erroSolicitacao}</p>
            )}
            <button className="primary-button full-button" onClick={handleConfirmar} disabled={salvando}>
              {salvando ? "Registrando…" : "Registrar empréstimo"} <span>→</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}