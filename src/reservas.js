// Regras de reserva de salas (SPEC-001).
// Funções puras: recebem os dados e devolvem um resultado { status, reserva | erro }.
// Não leem relógio nem banco por conta própria, por isso são fáceis de testar.
import { salaExiste } from './salas.js';

const CAMPOS_OBRIGATORIOS = ['sala', 'inicio', 'fim', 'responsavel'];
const DURACAO_MAXIMA_SEGUNDOS = 4 * 60 * 60;

// Hora atual em -03:00 (fuso da faculdade, sem horário de verão) no formato HH:mm.
function horaAtualEmFortaleza(agora) {
  const local = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  const hh = String(local.getUTCHours()).padStart(2, '0');
  const mm = String(local.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function filtrarPorSala(reservas, sala) {
  if (!sala) return reservas;
  return reservas.filter((r) => r.sala === sala);
}

function dataValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [ano, mes, dia] = texto.split('-').map(Number);
  if (ano < 1 || mes < 1 || mes > 12 || dia < 1) return false;
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  const diasDoMes = [31, bissexto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return dia <= diasDoMes[mes - 1];
}

function diaEmFortaleza(iso) {
  const local = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000);
  const ano = String(local.getUTCFullYear()).padStart(4, '0');
  const mes = String(local.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(local.getUTCDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function consultarAgenda(reservas, sala, data) {
  if (!sala) return { status: 400, erro: 'sala é obrigatória' };
  if (!dataValida(data)) return { status: 400, erro: 'data inválida: use AAAA-MM-DD' };

  const lista = reservas
    .filter((r) => r.sala === sala && r.status === 'ativa' && diaEmFortaleza(r.inicio) === data)
    .sort((a, b) => new Date(a.inicio).getTime() - new Date(b.inicio).getTime() || a.id - b.id);
  return { status: 200, reservas: lista };
}

export function cancelarReserva(reservas, id, responsavel, agora = new Date()) {
  if (responsavel === undefined || responsavel === null || responsavel === '') {
    return { status: 400, erro: 'responsavel é obrigatório' };
  }
  const idTexto = typeof id === 'string' ? id : String(id);
  if (!/^[1-9][0-9]*$/.test(idTexto)) return { status: 400, erro: 'id inválido' };

  const reserva = reservas.find((r) => String(r.id) === idTexto);
  if (!reserva) return { status: 404, erro: 'reserva não encontrada' };
  if (reserva.responsavel !== responsavel) return { status: 403, erro: 'apenas o responsável pode cancelar' };
  if (reserva.status === 'cancelada') return { status: 409, erro: 'reserva já cancelada' };
  if (new Date(reserva.inicio) <= agora) {
    return { status: 409, erro: 'reserva já iniciada não pode ser cancelada' };
  }
  return { status: 200, reserva: { ...reserva, status: 'cancelada' } };
}

/**
 * Tenta criar uma reserva.
 * @param {Array} reservas  reservas que já existem
 * @param {object} pedido   { sala, inicio, fim, responsavel } com datas em ISO 8601
 * @param {Date} agora      momento atual (injetado para o teste controlar o tempo)
 */
export function criarReserva(reservas, pedido, agora = new Date()) {
  const faltando = CAMPOS_OBRIGATORIOS.filter((campo) => !pedido?.[campo]);
  if (faltando.length) return { status: 400, erro: `Campos obrigatórios: ${faltando.join(', ')}` };

  if (!salaExiste(pedido.sala)) return { status: 404, erro: `Sala não encontrada: ${pedido.sala}` };

  const inicio = new Date(pedido.inicio);
  const fim = new Date(pedido.fim);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) {
    return { status: 400, erro: 'Datas inválidas: use ISO 8601, ex.: 2026-12-01T14:00:00-03:00' };
  }
  if (fim <= inicio) return { status: 400, erro: 'O fim precisa ser depois do início' };

  if (inicio < agora) {
    return {
      status: 400,
      erro: `Reserva no passado: o início precisa ser agora ou depois. Hora atual: ${horaAtualEmFortaleza(agora)}`,
    };
  }

  const duracaoSegundos = Math.floor((fim.getTime() - inicio.getTime()) / 1000);
  if (duracaoSegundos > DURACAO_MAXIMA_SEGUNDOS) {
    return { status: 400, erro: 'Duração máxima: 4 horas' };
  }

  // CA-2 (SPEC-001): conflito de horário na mesma sala é recusado com 409.
  const conflito = reservas.some((r) => {
    if (r.sala !== pedido.sala || r.status === 'cancelada') return false;
    const outroInicio = new Date(r.inicio);
    const outroFim = new Date(r.fim);
    return inicio <= outroFim && fim > outroInicio;

  });
  if (conflito) {
    return {
      status: 409,
      erro: 'Conflito de horário: a sala já está reservada nesse período; escolha outro horário ou sala',
    };
  }

  const reserva = {
    id: reservas.length + 1,
    sala: pedido.sala,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    responsavel: pedido.responsavel,
    status: 'ativa',
  };
  return { status: 201, reserva };
}
