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

test('CA-2: sobreposição parcial na mesma sala devolve 409', () => {
  // Dado que o lab-1 já tem reserva das 14h às 16h
  const existente = criarReserva([], pedido(), AGORA);
  assert.equal(existente.status, 201);
  // Quando outra pessoa pede o lab-1 das 15h às 17h
  const r = criarReserva([existente.reserva], pedido({
    inicio: '2026-12-01T15:00:00-03:00',
    fim: '2026-12-01T17:00:00-03:00',
    responsavel: 'prof.bruno',
  }), AGORA);
  // Então recebo 409 com a mensagem do conflito e nada é criado
  assert.equal(r.status, 409);
  assert.equal(r.reserva, undefined);
  assert.match(r.erro, /conflito/i);
});

test('CA-2: reserva por dentro de outra na mesma sala devolve 409', () => {
  // Dado que o lab-1 já tem reserva das 14h às 16h
  const existente = criarReserva([], pedido(), AGORA);
  assert.equal(existente.status, 201);
  // Quando outra pessoa pede o lab-1 das 14h30 às 15h30 (por dentro da existente)
  const r = criarReserva([existente.reserva], pedido({
    inicio: '2026-12-01T14:30:00-03:00',
    fim: '2026-12-01T15:30:00-03:00',
    responsavel: 'prof.bruno',
  }), AGORA);
  // Então recebo 409 com a mensagem do conflito e nada é criado
  assert.equal(r.status, 409);
  assert.equal(r.reserva, undefined);
  assert.match(r.erro, /conflito/i);
});

test('CA-2: horário encostado (16h–18h depois de 14h–16h) não é conflito', () => {
  // Dado que o lab-1 já tem reserva das 14h às 16h
  const existente = criarReserva([], pedido(), AGORA);
  assert.equal(existente.status, 201);
  // Quando outra pessoa pede o lab-1 das 16h às 18h (encostado no fim)
  const r = criarReserva([existente.reserva], pedido({
    inicio: '2026-12-01T16:00:00-03:00',
    fim: '2026-12-01T18:00:00-03:00',
    responsavel: 'prof.bruno',
  }), AGORA);
  // Então a reserva é criada normalmente
  assert.equal(r.status, 201);
  assert.ok(r.reserva);
});

test('CA-2: outra sala no mesmo horário não é conflito', () => {
  // Dado que o lab-1 já tem reserva das 14h às 16h
  const existente = criarReserva([], pedido(), AGORA);
  assert.equal(existente.status, 201);
  // Quando outra pessoa pede o lab-2 das 14h às 16h
  const r = criarReserva([existente.reserva], pedido({
    sala: 'lab-2',
    responsavel: 'prof.bruno',
  }), AGORA);
  // Então a reserva é criada normalmente
  assert.equal(r.status, 201);
  assert.ok(r.reserva);
});

// ---------------------------------------------------------------------------
// SPEC-002 · Cancelar reserva (testes de regra; a rota HTTP fica em app.test.js)
// ---------------------------------------------------------------------------

const reservaParaCancelar = (extra = {}) => ({
  id: 1,
  ...pedido(),
  status: 'ativa',
  ...extra,
});

// A função `cancelarReserva` será exportada por src/reservas.js quando a SPEC-002
// for implementada. O import dinâmico mantém os testes atuais rodando enquanto
// os novos ficam vermelhos por falta da função.
async function obterCancelarReserva() {
  const mod = await import('../src/reservas.js');
  assert.equal(typeof mod.cancelarReserva, 'function', 'src/reservas.js deve exportar cancelarReserva');
  return mod.cancelarReserva;
}

test('RN-7: reserva criada nasce com status ativa', () => {
  const r = criarReserva([], pedido(), AGORA);
  assert.equal(r.status, 201);
  assert.equal(r.reserva.status, 'ativa');
});

test('CA-2: horário de reserva cancelada volta a ficar livre', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const criada = criarReserva([], pedido(), AGORA);
  assert.equal(criada.status, 201);

  // Asserção de controle (L-01): sem o conflito da SPEC-001 este teste não pode
  // ficar verde por acidente.
  const conflito = criarReserva([criada.reserva], pedido({ responsavel: 'prof.bruno' }), AGORA);
  assert.equal(conflito.status, 409);

  const cancelada = cancelarReserva([criada.reserva], String(criada.reserva.id), 'prof.ana', AGORA);
  assert.equal(cancelada.status, 200);
  assert.equal(cancelada.reserva.status, 'cancelada');

  const depois = criarReserva([cancelada.reserva], pedido({ responsavel: 'prof.bruno' }), AGORA);
  assert.equal(depois.status, 201);
});

test('CA-3: cancelar id inexistente devolve 404', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const r = cancelarReserva([], '999', 'prof.ana', AGORA);
  assert.equal(r.status, 404);
  assert.equal(r.erro, 'reserva não encontrada');
  assert.equal(r.reserva, undefined);
});

test('CA-4: responsável diferente recebe 403 e a reserva continua ativa', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar();
  const antes = JSON.parse(JSON.stringify([reserva]));

  const r = cancelarReserva([reserva], '1', 'prof.bruno', AGORA);
  assert.equal(r.status, 403);
  assert.equal(r.erro, 'apenas o responsável pode cancelar');
  assert.equal(r.reserva, undefined);
  assert.deepEqual([reserva], antes);
});

test('RN-2: comparação de responsável é exata (Prof.Ana ≠ prof.ana)', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar();

  for (const responsavel of ['Prof.Ana', 'prof.ana ']) {
    const r = cancelarReserva([reserva], '1', responsavel, AGORA);
    assert.equal(r.status, 403, `responsável ${JSON.stringify(responsavel)} não deveria casar`);
    assert.equal(r.erro, 'apenas o responsável pode cancelar');
  }
  assert.equal(reserva.status, 'ativa');
});

test('CA-5: cancelar reserva já cancelada devolve 409 e mantém o status', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar({ status: 'cancelada' });
  const antes = JSON.parse(JSON.stringify([reserva]));

  const r = cancelarReserva([reserva], '1', 'prof.ana', AGORA);
  assert.equal(r.status, 409);
  assert.equal(r.erro, 'reserva já cancelada');
  assert.deepEqual([reserva], antes);
});

test('CA-6: reserva com início no passado devolve 409 e não muda', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar({
    inicio: '2026-12-01T07:00:00-03:00',
    fim: '2026-12-01T09:00:00-03:00',
  });
  const antes = JSON.parse(JSON.stringify([reserva]));

  const r = cancelarReserva([reserva], '1', 'prof.ana', AGORA);
  assert.equal(r.status, 409);
  assert.equal(r.erro, 'reserva já iniciada não pode ser cancelada');
  assert.deepEqual([reserva], antes);
});

test('CA-10: início exatamente agora devolve 409 e a reserva continua ativa', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar({
    inicio: '2026-12-01T08:00:00-03:00',
    fim: '2026-12-01T10:00:00-03:00',
  });
  const antes = JSON.parse(JSON.stringify([reserva]));

  // Assimetria proposital com a criação: na criação, início == agora é aceito
  // (SPEC-001 CA-3); no cancelamento, início == agora já conta como iniciada.
  const r = cancelarReserva([reserva], '1', 'prof.ana', AGORA);
  assert.equal(r.status, 409);
  assert.equal(r.erro, 'reserva já iniciada não pode ser cancelada');
  assert.deepEqual([reserva], antes);
});

test('CA-9: id com formato inválido devolve 400 e não altera reservas', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar();
  const antes = JSON.parse(JSON.stringify([reserva]));

  for (const id of ['abc', '0', '-1', '1.5', '01', '']) {
    const r = cancelarReserva([reserva], id, 'prof.ana', AGORA);
    assert.equal(r.status, 400, `id ${JSON.stringify(id)} deveria ser inválido`);
    assert.equal(r.erro, 'id inválido');
    assert.equal(r.reserva, undefined);
    assert.deepEqual([reserva], antes);
  }
});

test('RN-9: responsável ausente prevalece sobre id inválido (400)', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar();

  const r = cancelarReserva([reserva], 'abc', '', AGORA);
  assert.equal(r.status, 400);
  assert.equal(r.erro, 'responsavel é obrigatório');
});

test('RN-9: id inexistente prevalece sobre responsável errado (404)', async () => {
  const cancelarReserva = await obterCancelarReserva();

  const r = cancelarReserva([], '999', 'prof.bruno', AGORA);
  assert.equal(r.status, 404);
  assert.equal(r.erro, 'reserva não encontrada');
});

test('RN-9: reserva cancelada prevalece sobre já iniciada (409)', async () => {
  const cancelarReserva = await obterCancelarReserva();
  const reserva = reservaParaCancelar({
    status: 'cancelada',
    inicio: '2026-12-01T07:00:00-03:00',
    fim: '2026-12-01T09:00:00-03:00',
  });

  const r = cancelarReserva([reserva], '1', 'prof.ana', AGORA);
  assert.equal(r.status, 409);
  assert.equal(r.erro, 'reserva já cancelada');
});
