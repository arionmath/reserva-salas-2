# SPEC-001 · Reservar sala

- **Situação:** aprovada · CA-1, CA-3, CA-4 prontos · CA-5 em andamento (duração máxima) · CA-2 no Lab 3
- **Dono:** coordenação do curso

## Problema
Professores reservam salas por e-mail com a secretaria. Toda semana há duas turmas marcadas
na mesma sala e no mesmo horário, e a aula começa com 15 minutos de improviso.

## Quem usa
Professores (fazem a reserva) e secretaria (consulta a agenda). Cerca de 80 professores, 3 salas.

## Critérios de aceite
- **CA-1** · Dado uma sala livre, quando reservo das 14h às 16h, então a reserva é criada (201)
  com `status: "ativa"`.
- **CA-2** · Dado uma reserva no lab-1 das 14h às 16h, quando outra pessoa pede o lab-1 das 15h às 17h,
  então recebe 409 com a mensagem do conflito. Horário encostado (16h às 18h) **não** é conflito.
  Outra sala no mesmo horário **não** é conflito. Reserva com status `cancelada`
  não entra na checagem de conflito.
- **CA-3** · Dado o horário atual, quando peço uma reserva que começa no passado, então recebo 400
  com uma mensagem que informa a hora atual e que o início precisa ser agora ou depois.
- **CA-4** · Dado reservas em salas diferentes, quando peço `GET /reservas?sala=lab-1`, então recebo 200
  com apenas as reservas do `lab-1`, cada uma com seu `status`. Sem o parâmetro `sala`, recebo todas. Sala sem reservas (ou
  inexistente) devolve 200 com lista vazia.
- **CA-5** · Dado o horário atual, quando peço uma reserva cuja duração passa de 4 horas
  (14400 segundos), então recebo 400 com mensagem dizendo que o máximo é 4 horas. Exatamente
  4 horas é aceita; a duração é medida em segundos, descartando frações de segundo
  (4h00m01s já é recusada).

## Fora de escopo
Cancelamento (SPEC-002), reserva recorrente, aprovação, notificação por e-mail, login.

## Riscos e perguntas
- Fuso horário: todas as datas em ISO 8601 com fuso (ex.: `-03:00`).
- Reserva que começa agora, neste minuto, é passado? (Decidido: só é passado se `inicio < agora`.)
- Duração máxima (CA-5) vale para todas as salas, inclusive o auditório; reservas encadeadas não são somadas.
