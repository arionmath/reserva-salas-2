# SPEC-003 · Listar as reservas de um dia, por sala

| Campo   | Valor                                                                 |
| ------- | --------------------------------------------------------------------- |
| Status  | Rascunho                                                              |
| Data    | 2026-12-18                                                            |
| Depende | SPEC-001 (CA-4, contrato de `GET /reservas`); SPEC-002 implementada (RN-7/RN-8, campo `status`) |

## 1. Objetivo

Permitir consultar quais reservas existem em uma sala em um dia, para saber
quais horários estão ocupados antes de reservar.

## 2. Interface

```
GET /reservas?sala=lab-1&data=2030-03-11
```

- O **modo agenda** é ativado pela presença do parâmetro `data` (mesmo que vazio).
  Nesse modo, `sala` e `data` são obrigatórios.
- `sala`: identificador da sala, igual ao usado em `POST /reservas`. Obrigatória
  e não vazia (`sala === ''` → 400). Não há trim; a comparação é exata.
  Sala inexistente no cadastro devolve `200 []`, não 404.
- `data`: formato `AAAA-MM-DD` válido no calendário gregoriano (formato estrito
  `^\d{4}-\d{2}-\d{2}$` e data real). Ex.: `2032-02-29` é válida;
  `2031-02-29`, `2030-02-30`, `2030-13-01` e `2030-3-1` são inválidas.
- Parâmetros repetidos na query: vale a primeira ocorrência, tanto para `sala`
  quanto para `data`. Parâmetros desconhecidos são ignorados.

Compatibilidade com o contrato existente (SPEC-001 CA-4 e SPEC-002 RN-8):

- `GET /reservas` sem parâmetros → `200` com todas as reservas.
- `GET /reservas?sala=X` sem `data` → `200` com todas as reservas da sala,
  inclusive as canceladas.
- O modo agenda só entra em ação quando o parâmetro `data` está presente.

Resposta de sucesso: `200` com uma lista de reservas, cada uma com
`id`, `sala`, `inicio`, `fim`, `responsavel` e `status` (`"ativa"`), no mesmo
formato de `GET /reservas`. A lista vem ordenada pelo instante real de `inicio`,
do mais cedo para o mais tarde; em empate, por `id` ascendente.

## 3. Regras

- **RN-1.** Só entram na lista as reservas com `status === "ativa"`.
  Reservas canceladas (`status === "cancelada"`) não aparecem. Depende da
  SPEC-002 implementada (RN-7/RN-8); após a SPEC-002, toda reserva tem `status`.
- **RN-2.** O dia é calculado sempre no fuso fixo `-03:00`, convertendo o
  instante de `inicio` para esse fuso antes de extrair a data. Uma reserva que
  começa às 23:00 e termina após a meia-noite pertence ao dia em que começa;
  uma reserva iniciada no dia anterior e que termina no dia consultado não
  aparece. Vale também quando `inicio` vier em ISO com outro fuso (`Z`,
  `-02:00` etc.).
- **RN-3.** A lista é ordenada pelo instante real de `inicio`, ascendente;
  em empate, por `id` ascendente.
- **RN-4.** Validação no modo agenda, nesta ordem:
  1. `sala` ausente ou vazia → `400 { "erro": "sala é obrigatória" }`;
  2. `data` vazia ou inválida → `400 { "erro": "data inválida: use AAAA-MM-DD" }`.
- **RN-5.** Dia sem reservas ativas, sala sem reservas ou sala inexistente →
  `200 []`.
- **RN-6.** `sala` é comparada exatamente, sem trim. `sala` vazia é ausente;
  os demais valores são nomes válidos para filtro (inclusive só espaços, que
  não casam com sala nenhuma → `200 []`).
- **RN-7.** Parâmetros repetidos na query: vale a primeira ocorrência, para
  `sala` e para `data`. Parâmetros desconhecidos são ignorados.

## 4. Critérios de aceitação

- **CA-1.** Dado que `lab-1` tem as reservas ativas id 1 (`14:00–16:00` de
  `2030-03-11`), id 2 (`09:00–10:00` de `2030-03-11`) e id 3 (`09:00–10:00` de
  `2030-03-12`), e `lab-2` tem a reserva ativa id 4 em `2030-03-11`, quando
  consulto `sala=lab-1&data=2030-03-11`, então recebo `200` com exatamente a
  lista `[id 2, id 1]`, nessa ordem, cada item com `id`, `sala`, `inicio`, `fim`,
  `responsavel` e `status: "ativa"`.
- **CA-2.** Dado que `lab-1` não tem reservas em `2030-03-13`, quando consulto
  `sala=lab-1&data=2030-03-13`, então recebo `200` com `[]`.
- **CA-3.** Dado um pedido de agenda com `sala` ausente ou vazia —
  `GET /reservas?data=2030-03-11`, `GET /reservas?sala=&data=2030-03-11` ou
  `GET /reservas?data=invalida` (sem `sala`) —, quando consulto, então recebo
  `400` com `{ "erro": "sala é obrigatória" }`.
- **CA-4.** Dado `sala=lab-1` e `data` vazia (`sala=lab-1&data=`) ou fora do
  formato/calendário (`2030-3-1`, `11/03/2030`, `2030-13-01`, `2030-02-30`),
  quando consulto, então recebo `400` com
  `{ "erro": "data inválida: use AAAA-MM-DD" }`.
- **CA-5.** Dado que `lab-1` tem uma reserva ativa e uma cancelada em
  `2030-03-11`, quando consulto esse dia, então recebo `200` só com a ativa;
  se só houver canceladas no dia, então recebo `200` com `[]`.
- **CA-6.** Dado uma reserva ativa em `lab-1` iniciando em
  `2030-03-11T23:00:00-03:00` e terminando em `2030-03-12T00:30:00-03:00`,
  quando consulto `data=2030-03-11` ela aparece, e em `data=2030-03-12` não
  aparece. Dado uma reserva ativa em `lab-1` iniciando em
  `2030-03-11T02:00:00Z` (equivalente a `2030-03-10T23:00:00-03:00`), quando
  consulto `data=2030-03-10` ela aparece, e em `data=2030-03-11` não aparece.
- **CA-7.** Dado `sala=sala-que-nao-existe&data=2030-03-11`, quando consulto,
  então recebo `200` com `[]`.
- **CA-8.** Dado `GET /reservas?sala=lab-1` sem `data`, quando consulto, então
  recebo `200` com todas as reservas da sala, inclusive canceladas; `GET
  /reservas` sem parâmetros continua devolvendo todas.
- **CA-9.** Dado reservas ativas em `lab-1` e `lab-2` em `2030-03-11` e em
  `lab-1` em `2030-03-12`, quando consulto
  `?sala=lab-1&sala=lab-2&data=2030-03-11`, então recebo só as do `lab-1` no dia
  11; e quando consulto `?sala=lab-1&data=2030-03-11&data=2030-03-12`, então
  recebo só as do `lab-1` no dia 11.
- **CA-10.** Dado `sala=lab-1&data=2032-02-29` (data válida bissexta), quando
  consulto, então recebo `200`; dado `sala=lab-1&data=2031-02-29`, então recebo
  `400` com `{ "erro": "data inválida: use AAAA-MM-DD" }`.

## 5. Fora de escopo

- Consultar mais de um dia ou mais de uma sala na mesma chamada (intervalos
  de datas, "todas as salas"), paginação e filtros extras.
- Alterar a semântica de `GET /reservas` e `GET /reservas?sala=...` sem `data`.
- Validar `sala` contra o cadastro de salas (sala inexistente devolve `200 []`).
- Implementar cancelamento ou o campo `status` (pertence à SPEC-002).
- Fuso configurável, horário de verão e cálculo de "horários livres".

## 6. Decisões e dependências

- **Compatibilidade:** a agenda é uma extensão de `GET /reservas` ativada por
  `data`; o contrato sem `data` permanece o da SPEC-001 CA-4.
- **Dependência:** implementar depois de a SPEC-002 entregar o campo `status`
  (RN-7/RN-8); o filtro de reservas ativas depende dele.
- **Fuso:** `-03:00` fixo, aplicado ao instante de `inicio`; o dia é sempre o do
  início da reserva.
