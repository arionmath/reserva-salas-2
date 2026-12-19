// Testes das regras de reserva. Cada teste cita o critério de aceite (CA) da SPEC que ele prova.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarReserva } from '../src/reservas.js';

const AGORA = new Date('2026-12-01T08:00:00-03:00');
const pedido = (extra = {}) => ({
  sala: 'lab-1',
  inicio: '2026-12-01T14:00:00-03:00',
  fim: '2026-12-01T16:00:00-03:00',
  responsavel: 'prof.ana',
  ...extra,
});

test('CA-1: sala livre é reservada', () => {
  const r = criarReserva([], pedido(), AGORA);
  assert.equal(r.status, 201);
  assert.equal(r.reserva.sala, 'lab-1');
  assert.equal(r.reserva.responsavel, 'prof.ana');
});

test('campo obrigatório ausente devolve 400 dizendo qual falta', () => {
  const r = criarReserva([], pedido({ responsavel: '' }), AGORA);
  assert.equal(r.status, 400);
  assert.match(r.erro, /responsavel/);
});

test('sala inexistente devolve 404', () => {
  const r = criarReserva([], pedido({ sala: 'sala-que-nao-existe' }), AGORA);
  assert.equal(r.status, 404);
});

test('fim antes do início devolve 400', () => {
  const r = criarReserva([], pedido({ fim: '2026-12-01T13:00:00-03:00' }), AGORA);
  assert.equal(r.status, 400);
});

test('CA-3: reserva que começa no passado devolve 400', () => {
  // Dado que agora são 08h e a sala está livre
  const existentes = [];
  // Quando peço uma reserva que começou às 07h
  const r = criarReserva(existentes, pedido({ inicio: '2026-12-01T07:00:00-03:00' }), AGORA);
  // Então recebo 400 e nada é criado
  assert.equal(r.status, 400);
  assert.equal(r.reserva, undefined);
});

test('CA-3: início exatamente agora é aceito (borda)', () => {
  // Dado que agora são 08h — a SPEC decidiu que só é passado se inicio < agora
  const r = criarReserva([], pedido({ inicio: '2026-12-01T08:00:00-03:00', fim: '2026-12-01T10:00:00-03:00' }), AGORA);
  // Então a reserva é criada
  assert.equal(r.status, 201);
});

test('CA-3: mensagem do erro no passado informa a hora atual', () => {
  // Dado que agora são 08h
  const r = criarReserva([], pedido({ inicio: '2026-12-01T07:00:00-03:00' }), AGORA);
  // Então a mensagem diz a hora atual e o que fazer
  assert.equal(r.status, 400);
  assert.match(r.erro, /Hora atual: 08:00/);
  assert.match(r.erro, /agora ou depois/i);
});

test('CA-5: reserva de exatamente 4 horas é aceita (borda)', () => {
  const r = criarReserva([], pedido({
    inicio: '2026-12-01T14:00:00-03:00',
    fim: '2026-12-01T18:00:00-03:00',
  }), AGORA);
  assert.equal(r.status, 201);
});

test('CA-5: 4h00m01s já é recusada (precisão em segundos)', () => {
  const r = criarReserva([], pedido({
    inicio: '2026-12-01T14:00:00-03:00',
    fim: '2026-12-01T18:00:01-03:00',
  }), AGORA);
  assert.equal(r.status, 400);
  assert.equal(r.reserva, undefined);
});

test('CA-5: reserva com mais de 4 horas devolve 400 dizendo o limite', () => {
  const r = criarReserva([], pedido({
    inicio: '2026-12-01T14:00:00-03:00',
    fim: '2026-12-01T18:01:00-03:00',
  }), AGORA);
  assert.equal(r.status, 400);
  assert.match(r.erro, /4 horas/);
  assert.equal(r.reserva, undefined);
});

// Lab 3: escreva aqui os testes do CA-2 ANTES de mexer em src/reservas.js.
