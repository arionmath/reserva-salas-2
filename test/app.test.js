// Teste de ponta a ponta da API: sobe o servidor numa porta livre e faz requisições de verdade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../src/app.js';

let servidor;
let base;

before(async () => {
  servidor = createServer(criarApp({ agora: () => new Date('2026-12-01T08:00:00-03:00') }));
  await new Promise((ok) => servidor.listen(0, ok));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

test('GET /salas lista as salas', async () => {
  const resp = await fetch(`${base}/salas`);
  assert.equal(resp.status, 200);
  const salas = await resp.json();
  assert.ok(salas.length >= 1);
});

test('POST /reservas cria e GET /reservas mostra a reserva', async () => {
  const criar = await fetch(`${base}/reservas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sala: 'auditorio', inicio: '2026-12-02T09:00:00-03:00', fim: '2026-12-02T11:00:00-03:00', responsavel: 'prof.bruno' }),
  });
  assert.equal(criar.status, 201);
  const lista = await (await fetch(`${base}/reservas`)).json();
  assert.ok(lista.some((r) => r.responsavel === 'prof.bruno'));
});

test('JSON inválido devolve 400', async () => {
  const resp = await fetch(`${base}/reservas`, { method: 'POST', body: '{isso não é json' });
  assert.equal(resp.status, 400);
});

test('CA-4: GET /reservas?sala=lab-1 devolve só as reservas do lab-1', async () => {
  const pedir = (corpo) =>
    fetch(`${base}/reservas`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });

  // Dado uma reserva no lab-1 e outra no lab-2
  await pedir({ sala: 'lab-1', inicio: '2026-12-03T09:00:00-03:00', fim: '2026-12-03T10:00:00-03:00', responsavel: 'prof.filtro-lab1' });
  await pedir({ sala: 'lab-2', inicio: '2026-12-03T09:00:00-03:00', fim: '2026-12-03T10:00:00-03:00', responsavel: 'prof.filtro-lab2' });

  // Quando filtro pelo lab-1
  const resp = await fetch(`${base}/reservas?sala=lab-1`);
  assert.equal(resp.status, 200);
  const lista = await resp.json();

  // Então só vêm reservas do lab-1
  assert.ok(lista.length >= 1);
  assert.ok(lista.every((r) => r.sala === 'lab-1'));
  assert.ok(lista.some((r) => r.responsavel === 'prof.filtro-lab1'));
  assert.ok(!lista.some((r) => r.responsavel === 'prof.filtro-lab2'));
});

test('CA-4: sala sem reservas devolve lista vazia', async () => {
  const resp = await fetch(`${base}/reservas?sala=sala-inexistente`);
  assert.equal(resp.status, 200);
  assert.deepEqual(await resp.json(), []);
});

// ---------------------------------------------------------------------------
// Helpers para SPEC-002 e SPEC-003: servidor isolado por teste, relógio mutável
// ---------------------------------------------------------------------------

async function comAppNova(fn, agoraInicial = '2030-03-01T08:00:00-03:00') {
  let agora = new Date(agoraInicial);
  const s = createServer(criarApp({ agora: () => new Date(agora.getTime()) }));
  await new Promise((ok) => s.listen(0, ok));
  const url = `http://localhost:${s.address().port}`;
  try {
    return await fn({
      url,
      definirAgora: (iso) => { agora = new Date(iso); },
    });
  } finally {
    await new Promise((ok) => s.close(ok));
  }
}

const corpoReserva = (extra = {}) => ({
  sala: 'lab-1',
  inicio: '2030-03-11T09:00:00-03:00',
  fim: '2030-03-11T10:00:00-03:00',
  responsavel: 'prof.ana',
  ...extra,
});

const postReservaHttp = (url, extra = {}) =>
  fetch(`${url}/reservas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(corpoReserva(extra)),
  });

async function criarReservaHttp(url, extra = {}) {
  const resp = await postReservaHttp(url, extra);
  assert.equal(resp.status, 201);
  return resp.json();
}

const cancelarHttp = (url, id, responsavel = 'prof.ana') =>
  fetch(`${url}/reservas/${id}?responsavel=${encodeURIComponent(responsavel)}`, { method: 'DELETE' });

async function getHttp(url, caminho) {
  const resp = await fetch(`${url}${caminho}`);
  return { status: resp.status, body: await resp.json() };
}

// ---------------------------------------------------------------------------
// SPEC-002 · Cancelar reserva (critérios observáveis pela rota HTTP)
// ---------------------------------------------------------------------------

test('RN-7: reserva criada nasce com status ativa', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    assert.equal(criada.status, 'ativa');
    const { status, body } = await getHttp(url, '/reservas');
    assert.equal(status, 200);
    assert.ok(body.some((r) => r.id === criada.id && r.status === 'ativa'));
  });
});

test('CA-1: responsável cancela reserva futura e recebe 200 com status cancelada', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    const resp = await cancelarHttp(url, criada.id);
    assert.equal(resp.status, 200);
    const cancelada = await resp.json();
    assert.equal(cancelada.id, criada.id);
    assert.equal(cancelada.sala, criada.sala);
    assert.equal(cancelada.inicio, criada.inicio);
    assert.equal(cancelada.fim, criada.fim);
    assert.equal(cancelada.responsavel, criada.responsavel);
    assert.equal(cancelada.status, 'cancelada');
  });
});

test('CA-7: DELETE sem responsavel devolve 400', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    for (const caminho of [`/reservas/${criada.id}`, `/reservas/${criada.id}?responsavel=`]) {
      const resp = await fetch(`${url}${caminho}`, { method: 'DELETE' });
      assert.equal(resp.status, 400, `DELETE ${caminho}`);
      assert.deepEqual(await resp.json(), { erro: 'responsavel é obrigatório' });
    }
    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'ativa');
  });
});

test('CA-8: reserva cancelada aparece em GET /reservas e em ?sala= com status cancelada', async () => {
  await comAppNova(async ({ url }) => {
    const lab1 = await criarReservaHttp(url, { sala: 'lab-1' });
    const lab2 = await criarReservaHttp(url, { sala: 'lab-2', responsavel: 'prof.bruno' });

    const cancelamento = await cancelarHttp(url, lab1.id);
    assert.equal(cancelamento.status, 200);

    const todos = await getHttp(url, '/reservas');
    assert.equal(todos.status, 200);
    const cancelada = todos.body.find((r) => r.id === lab1.id);
    assert.equal(cancelada.status, 'cancelada');
    assert.ok(todos.body.some((r) => r.id === lab2.id && r.status === 'ativa'));

    const filtrado = await getHttp(url, '/reservas?sala=lab-1');
    assert.equal(filtrado.status, 200);
    assert.deepEqual(filtrado.body.map((r) => r.id), [lab1.id]);
    assert.equal(filtrado.body[0].status, 'cancelada');
  });
});

test('RN-2: responsável repetido na query vale a primeira ocorrência', async () => {
  await comAppNova(async ({ url }) => {
    const primeira = await criarReservaHttp(url);
    const ok = await fetch(
      `${url}/reservas/${primeira.id}?responsavel=prof.ana&responsavel=prof.bruno`,
      { method: 'DELETE' }
    );
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).status, 'cancelada');

    const segunda = await criarReservaHttp(url, {
      inicio: '2030-03-11T11:00:00-03:00',
      fim: '2030-03-11T12:00:00-03:00',
    });
    const negado = await fetch(
      `${url}/reservas/${segunda.id}?responsavel=prof.bruno&responsavel=prof.ana`,
      { method: 'DELETE' }
    );
    assert.equal(negado.status, 403);
    assert.deepEqual(await negado.json(), { erro: 'apenas o responsável pode cancelar' });
  });
});

test('RN-2: responsável só com espaços recebe 403', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    const resp = await cancelarHttp(url, criada.id, ' ');
    assert.equal(resp.status, 403);
    assert.deepEqual(await resp.json(), { erro: 'apenas o responsável pode cancelar' });

    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'ativa');
  });
});

test('CA-2: reserva cancelada libera o mesmo horário no POST /reservas', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);

    // Controle: com a reserva ativa, o mesmo horário é conflito.
    const antes = await postReservaHttp(url, { responsavel: 'prof.bruno' });
    assert.equal(antes.status, 409);

    const cancelamento = await cancelarHttp(url, criada.id);
    assert.equal(cancelamento.status, 200);

    const depois = await postReservaHttp(url, { responsavel: 'prof.bruno' });
    assert.equal(depois.status, 201);
  });
});

test('CA-3: DELETE com id inexistente devolve 404', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    const resp = await cancelarHttp(url, 999);
    assert.equal(resp.status, 404);
    assert.deepEqual(await resp.json(), { erro: 'reserva não encontrada' });

    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'ativa');
  });
});

test('CA-4: responsável diferente recebe 403 na rota HTTP e a reserva continua ativa', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    for (const responsavel of ['prof.bruno', 'Prof.Ana']) {
      const resp = await cancelarHttp(url, criada.id, responsavel);
      assert.equal(resp.status, 403, `responsável ${JSON.stringify(responsavel)}`);
      assert.deepEqual(await resp.json(), { erro: 'apenas o responsável pode cancelar' });
    }

    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'ativa');
  });
});

test('CA-5: cancelar reserva já cancelada devolve 409 pela rota', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    const primeiro = await cancelarHttp(url, criada.id);
    assert.equal(primeiro.status, 200);

    const segundo = await cancelarHttp(url, criada.id);
    assert.equal(segundo.status, 409);
    assert.deepEqual(await segundo.json(), { erro: 'reserva já cancelada' });

    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'cancelada');
  });
});

test('CA-6: reserva já iniciada devolve 409 pela rota e não muda', async () => {
  await comAppNova(async ({ url, definirAgora }) => {
    const criada = await criarReservaHttp(url);
    definirAgora('2030-03-11T09:01:00-03:00');

    const resp = await cancelarHttp(url, criada.id);
    assert.equal(resp.status, 409);
    assert.deepEqual(await resp.json(), { erro: 'reserva já iniciada não pode ser cancelada' });

    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'ativa');
  });
});

test('CA-9: id com formato inválido devolve 400 pela rota e não altera reservas', async () => {
  await comAppNova(async ({ url }) => {
    const criada = await criarReservaHttp(url);
    const caminhos = [
      '/reservas/abc?responsavel=prof.ana',
      '/reservas/0?responsavel=prof.ana',
      '/reservas/-1?responsavel=prof.ana',
      '/reservas/1.5?responsavel=prof.ana',
      '/reservas/?responsavel=prof.ana',
    ];
    for (const caminho of caminhos) {
      const resp = await fetch(`${url}${caminho}`, { method: 'DELETE' });
      assert.equal(resp.status, 400, `DELETE ${caminho}`);
      assert.deepEqual(await resp.json(), { erro: 'id inválido' });
    }

    // RN-9: responsável ausente prevalece sobre id inválido.
    const semResponsavel = await fetch(`${url}/reservas/abc`, { method: 'DELETE' });
    assert.equal(semResponsavel.status, 400);
    assert.deepEqual(await semResponsavel.json(), { erro: 'responsavel é obrigatório' });

    const { body } = await getHttp(url, '/reservas');
    assert.deepEqual(body.map((r) => [r.id, r.status]), [[criada.id, 'ativa']]);
  });
});

test('CA-10: início exatamente igual a agora devolve 409 pela rota', async () => {
  await comAppNova(async ({ url, definirAgora }) => {
    const criada = await criarReservaHttp(url);
    definirAgora('2030-03-11T09:00:00-03:00');

    const resp = await cancelarHttp(url, criada.id);
    assert.equal(resp.status, 409);
    assert.deepEqual(await resp.json(), { erro: 'reserva já iniciada não pode ser cancelada' });

    const { body } = await getHttp(url, '/reservas');
    assert.equal(body.find((r) => r.id === criada.id).status, 'ativa');
  });
});

// ---------------------------------------------------------------------------
// SPEC-003 · Agenda do dia (GET /reservas?sala=...&data=...)
// ---------------------------------------------------------------------------

test('CA-1: agenda lista só as reservas ativas da sala no dia, ordenadas por início', async () => {
  await comAppNova(async ({ url }) => {
    const id1 = (await criarReservaHttp(url, {
      inicio: '2030-03-11T14:00:00-03:00',
      fim: '2030-03-11T16:00:00-03:00',
    })).id;
    const id2 = (await criarReservaHttp(url, {
      inicio: '2030-03-11T09:00:00-03:00',
      fim: '2030-03-11T10:00:00-03:00',
    })).id;
    const id3 = (await criarReservaHttp(url, {
      inicio: '2030-03-12T09:00:00-03:00',
      fim: '2030-03-12T10:00:00-03:00',
    })).id;
    const id4 = (await criarReservaHttp(url, {
      sala: 'lab-2',
      inicio: '2030-03-11T09:00:00-03:00',
      fim: '2030-03-11T10:00:00-03:00',
      responsavel: 'prof.bruno',
    })).id;
    assert.deepEqual([id1, id2, id3, id4], [1, 2, 3, 4]);

    const { status, body } = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-11');
    assert.equal(status, 200);
    assert.deepEqual(body.map((r) => r.id), [id2, id1]);
    for (const r of body) {
      assert.equal(r.sala, 'lab-1');
      assert.equal(r.status, 'ativa');
      for (const campo of ['id', 'sala', 'inicio', 'fim', 'responsavel', 'status']) {
        assert.ok(campo in r, `campo ${campo} ausente`);
      }
    }
  });
});

test('CA-2: dia sem reservas devolve 200 com lista vazia', async () => {
  await comAppNova(async ({ url }) => {
    await criarReservaHttp(url, {
      inicio: '2030-03-12T09:00:00-03:00',
      fim: '2030-03-12T10:00:00-03:00',
    });
    const { status, body } = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-13');
    assert.equal(status, 200);
    assert.deepEqual(body, []);
  });
});

test('CA-3: agenda exige sala e devolve 400', async () => {
  await comAppNova(async ({ url }) => {
    await criarReservaHttp(url);
    for (const caminho of [
      '/reservas?data=2030-03-11',
      '/reservas?sala=&data=2030-03-11',
      '/reservas?data=invalida',
    ]) {
      const { status, body } = await getHttp(url, caminho);
      assert.equal(status, 400, `GET ${caminho}`);
      assert.deepEqual(body, { erro: 'sala é obrigatória' });
    }
  });
});

test('CA-4: data vazia ou inválida devolve 400', async () => {
  await comAppNova(async ({ url }) => {
    await criarReservaHttp(url);
    for (const data of ['', '2030-3-1', '11/03/2030', '2030-13-01', '2030-02-30']) {
      const caminho = `/reservas?sala=lab-1&data=${encodeURIComponent(data)}`;
      const { status, body } = await getHttp(url, caminho);
      assert.equal(status, 400, `data ${JSON.stringify(data)}`);
      assert.deepEqual(body, { erro: 'data inválida: use AAAA-MM-DD' });
    }
  });
});

test('CA-5: reservas canceladas não aparecem na agenda', async () => {
  await comAppNova(async ({ url }) => {
    const a = await criarReservaHttp(url);
    const b = await criarReservaHttp(url, {
      inicio: '2030-03-11T11:00:00-03:00',
      fim: '2030-03-11T12:00:00-03:00',
    });

    const cancelarA = await cancelarHttp(url, a.id);
    assert.equal(cancelarA.status, 200);
    const comUmaAtiva = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-11');
    assert.equal(comUmaAtiva.status, 200);
    assert.deepEqual(comUmaAtiva.body.map((r) => r.id), [b.id]);

    const cancelarB = await cancelarHttp(url, b.id);
    assert.equal(cancelarB.status, 200);
    const soCanceladas = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-11');
    assert.equal(soCanceladas.status, 200);
    assert.deepEqual(soCanceladas.body, []);
  });
});

test('CA-6: agenda usa o fuso -03:00 e o dia de início, inclusive na virada da meia-noite', async () => {
  await comAppNova(async ({ url }) => {
    const viraMeiaNoite = (await criarReservaHttp(url, {
      inicio: '2030-03-11T23:00:00-03:00',
      fim: '2030-03-12T00:30:00-03:00',
    })).id;
    const emUtc = (await criarReservaHttp(url, {
      inicio: '2030-03-11T02:00:00Z',
      fim: '2030-03-11T03:30:00Z',
      responsavel: 'prof.bruno',
    })).id;

    const dia10 = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-10');
    assert.equal(dia10.status, 200);
    assert.deepEqual(dia10.body.map((r) => r.id), [emUtc]);

    const dia11 = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-11');
    assert.equal(dia11.status, 200);
    assert.deepEqual(dia11.body.map((r) => r.id), [viraMeiaNoite]);

    const dia12 = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-12');
    assert.equal(dia12.status, 200);
    assert.deepEqual(dia12.body, []);
  });
});

test('CA-7: sala inexistente devolve 200 com lista vazia', async () => {
  await comAppNova(async ({ url }) => {
    // Já passa pelo filtro legado; o teste garante que o modo agenda não vire 404.
    await criarReservaHttp(url);
    const { status, body } = await getHttp(url, '/reservas?sala=sala-que-nao-existe&data=2030-03-11');
    assert.equal(status, 200);
    assert.deepEqual(body, []);
  });
});

test('CA-8: GET /reservas sem data continua compatível com o contrato anterior', async () => {
  await comAppNova(async ({ url }) => {
    const lab1 = await criarReservaHttp(url, { sala: 'lab-1' });
    const lab2 = await criarReservaHttp(url, { sala: 'lab-2', responsavel: 'prof.bruno' });
    const cancelamento = await cancelarHttp(url, lab1.id);
    assert.equal(cancelamento.status, 200);

    const porSala = await getHttp(url, '/reservas?sala=lab-1');
    assert.equal(porSala.status, 200);
    assert.deepEqual(porSala.body.map((r) => r.id), [lab1.id]);
    assert.equal(porSala.body[0].status, 'cancelada');

    const todas = await getHttp(url, '/reservas');
    assert.equal(todas.status, 200);
    assert.ok(todas.body.some((r) => r.id === lab1.id));
    assert.ok(todas.body.some((r) => r.id === lab2.id));
  });
});

test('CA-9: parâmetros repetidos na query valem a primeira ocorrência', async () => {
  await comAppNova(async ({ url }) => {
    const lab1Dia11 = (await criarReservaHttp(url, { sala: 'lab-1' })).id;
    await criarReservaHttp(url, { sala: 'lab-2', responsavel: 'prof.bruno' });
    await criarReservaHttp(url, {
      sala: 'lab-1',
      inicio: '2030-03-12T09:00:00-03:00',
      fim: '2030-03-12T10:00:00-03:00',
    });

    const primeiraSala = await getHttp(url, '/reservas?sala=lab-1&sala=lab-2&data=2030-03-11');
    assert.equal(primeiraSala.status, 200);
    assert.deepEqual(primeiraSala.body.map((r) => r.id), [lab1Dia11]);

    const primeiraData = await getHttp(url, '/reservas?sala=lab-1&data=2030-03-11&data=2030-03-12');
    assert.equal(primeiraData.status, 200);
    assert.deepEqual(primeiraData.body.map((r) => r.id), [lab1Dia11]);
  });
});

test('CA-10: valida data de calendário, inclusive ano bissexto', async () => {
  await comAppNova(async ({ url }) => {
    const bissexto = (await criarReservaHttp(url, {
      inicio: '2032-02-29T09:00:00-03:00',
      fim: '2032-02-29T10:00:00-03:00',
    })).id;

    const valida = await getHttp(url, '/reservas?sala=lab-1&data=2032-02-29');
    assert.equal(valida.status, 200);
    assert.deepEqual(valida.body.map((r) => r.id), [bissexto]);

    const invalida = await getHttp(url, '/reservas?sala=lab-1&data=2031-02-29');
    assert.equal(invalida.status, 400);
    assert.deepEqual(invalida.body, { erro: 'data inválida: use AAAA-MM-DD' });
  });
});
