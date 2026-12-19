// Camada HTTP: só traduz requisição em chamada de função e resultado em resposta.
// A regra de negócio mora em reservas.js.
import { SALAS } from './salas.js';
import { criarReserva, filtrarPorSala, cancelarReserva, consultarAgenda } from './reservas.js';

export function criarApp({ agora = () => new Date() } = {}) {
  const reservas = [];

  return async function tratar(req, res) {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/salas') return responder(res, 200, SALAS);
      if (req.method === 'GET' && url.pathname === '/reservas') {
        if (url.searchParams.has('data')) {
          const resultado = consultarAgenda(reservas, url.searchParams.get('sala'), url.searchParams.get('data'));
          return responder(res, resultado.status, resultado.reservas ?? { erro: resultado.erro });
        }
        return responder(res, 200, filtrarPorSala(reservas, url.searchParams.get('sala')));
      }
      if (req.method === 'POST' && url.pathname === '/reservas') {
        const pedido = await lerJson(req);
        const resultado = criarReserva(reservas, pedido, agora());
        if (resultado.reserva) reservas.push(resultado.reserva);
        return responder(res, resultado.status, resultado.reserva ?? { erro: resultado.erro });
      }
      if (req.method === 'DELETE') {
        const match = url.pathname.match(/^\/reservas\/([^/]*)$/);
        if (match) {
          const resultado = cancelarReserva(reservas, match[1], url.searchParams.get('responsavel'), agora());
          if (resultado.reserva) {
            const i = reservas.findIndex((r) => r.id === resultado.reserva.id);
            if (i !== -1) reservas[i] = resultado.reserva;
          }
          return responder(res, resultado.status, resultado.reserva ?? { erro: resultado.erro });
        }
      }
      return responder(res, 404, { erro: 'Rota não encontrada' });
    } catch (e) {
      return responder(res, 400, { erro: 'JSON inválido no corpo da requisição' });
    }
  };
}

function responder(res, status, corpo) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(corpo));
}

async function lerJson(req) {
  let texto = '';
  for await (const parte of req) texto += parte;
  return texto ? JSON.parse(texto) : {};
}
