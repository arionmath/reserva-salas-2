# SPEC-002 · Cancelar reserva

| Campo   | Valor                      |
| ------- | -------------------------- |
| Status  | Implementada                |
| Data    | 2026-12-18                 |
| Depende | SPEC-001 (reservar sala); ver seção 9 (CA-2 depende do CA-2 da SPEC-001) |

## 1. Contexto

A API permite criar reservas (`POST /reservas`, SPEC-001), mas não permite
desfazê-las. Quando os planos mudam, o horário continua bloqueado e outras
pessoas não conseguem reservar a sala.

## 2. Objetivo

Permitir que o responsável por uma reserva a cancele, liberando o horário
para novas reservas.

## 3. Fora de escopo

- Editar ou remarcar uma reserva.
- Cancelar várias reservas de uma vez.
- Autenticação real (login, tokens). Nesta fase o `responsavel` é só um texto.
- Notificações (e-mail, push) ao cancelar.
- Apagar reservas do armazenamento (o cancelamento preserva o histórico).
- Encerrar reserva já iniciada (a RN-3 decide: não é permitido).
- Prazo mínimo de antecedência para cancelar.
- Consulta ou histórico em endpoint separado de reservas canceladas (além do
  campo `status` em `GET /reservas`).
- Cancelamento concorrente como garantia de produto (o handler é síncrono).

## 4. Regras de negócio

- **RN-1.** Só é possível cancelar uma reserva que existe e está ativa.
- **RN-2.** Só o `responsavel` registrado na reserva pode cancelá-la. A
  comparação é exata, caractere a caractere, sensível a maiúsculas, acentos e
  espaços (`Prof.Ana` ≠ `prof.ana`).
- **RN-3.** Só é possível cancelar uma reserva que ainda não começou
  (`inicio` no futuro). Reservas em andamento ou passadas não são canceláveis;
  `inicio` exatamente igual a `agora` já conta como iniciada.
- **RN-4.** O cancelamento é lógico: a reserva muda para o status `cancelada`
  e não é apagada.
- **RN-5.** Reservas canceladas não contam na checagem de conflito de horário
  (CA-2 da SPEC-001). O horário volta a ficar livre.
- **RN-6.** Cancelar uma reserva já cancelada é um erro, não uma operação
  silenciosa (409, não idempotente).
- **RN-7.** Toda reserva é criada com `status: "ativa"` (CA-1 da SPEC-001);
  cancelar muda esse status para `"cancelada"`.
- **RN-8.** Reservas canceladas continuam aparecendo em `GET /reservas` (e em
  `GET /reservas?sala=...`) com `status: "cancelada"`; só não contam no conflito
  (RN-5).
- **RN-9.** Ordem de verificação, que define qual erro prevalece:
  1. `responsavel` ausente/vazio → 400;
  2. `id` com formato inválido → 400;
  3. reserva não existe → 404;
  4. `responsavel` diferente do registrado → 403;
  5. reserva já cancelada → 409;
  6. `inicio <= agora` (já iniciada ou passada) → 409.

## 5. Interface

`POST /reservas` já devolve o `id` da reserva criada (`src/reservas.js:50`).
A rota de cancelamento é mantida como `DELETE /reservas/{id}?responsavel=...`
com cancelamento lógico; o corpo da resposta 200 deixa explícito o novo status.

### Requisição

```
DELETE /reservas/{id}?responsavel=prof.ana
```

- `id`: inteiro positivo (`^[1-9][0-9]*$`). `0`, negativo, decimal, letras ou
  vazio são "formato inválido".
- `responsavel`: obrigatório e não vazio. Se o parâmetro aparecer repetido,
  vale a primeira ocorrência.

### Respostas

| Situação                                   | Status | Corpo (resumo)                                  |
| ------------------------------------------ | ------ | ----------------------------------------------- |
| Cancelada com sucesso                      | 200    | a reserva com `"status": "cancelada"`           |
| `responsavel` ausente ou vazio             | 400    | `{ "erro": "responsavel é obrigatório" }`       |
| `id` com formato inválido                  | 400    | `{ "erro": "id inválido" }`                     |
| `responsavel` diferente do da reserva      | 403    | `{ "erro": "apenas o responsável pode cancelar" }` |
| Reserva não existe                         | 404    | `{ "erro": "reserva não encontrada" }`          |
| Reserva já cancelada                       | 409    | `{ "erro": "reserva já cancelada" }`            |
| Reserva já iniciada ou no passado          | 409    | `{ "erro": "reserva já iniciada não pode ser cancelada" }` |

O formato `{ "erro": "..." }` e os status 400/403/404/409 seguem o padrão já
usado em `src/app.js` e na SPEC-001.

## 6. Critérios de aceitação

- **CA-1.** Dado uma reserva ativa no futuro, quando o `responsavel` correto
  chama `DELETE /reservas/{id}`, então a resposta é 200 e a reserva mantém
  `id`, `sala`, `inicio`, `fim`, `responsavel` com `status: "cancelada"`.
- **CA-2.** Dado uma reserva cancelada, quando alguém cria uma nova reserva
  na mesma sala e no mesmo horário, então a criação é aceita (201).
  *(Depende do CA-2 da SPEC-001, conflito de horário. Enquanto esse não existir,
  este teste passa vazio — todo `POST` válido devolve 201 — e não prova a RN-5.)*
- **CA-3.** Dado um `id` inexistente, quando se tenta cancelar, então a
  resposta é 404.
- **CA-4.** Dado uma reserva de `prof.ana`, quando `prof.bruno` tenta cancelar,
  então a resposta é 403 e a reserva continua ativa.
- **CA-5.** Dado uma reserva já cancelada, quando se tenta cancelar de novo,
  então a resposta é 409 e o status continua `"cancelada"`.
- **CA-6.** Dado uma reserva cujo `inicio` já passou, quando se tenta cancelar,
  então a resposta é 409 e o status não muda.
- **CA-7.** Dado um pedido sem `responsavel`, quando se tenta cancelar, então
  a resposta é 400.
- **CA-8.** Dado uma reserva cancelada, quando peço `GET /reservas`, então ela
  aparece na lista com `status: "cancelada"` (e o filtro `?sala=` também a
  inclui, pois filtra só por sala).
- **CA-9.** Dado um `id` com formato inválido (ex.: `abc`, `0`, `-1`, `1.5`),
  quando se tenta cancelar, então a resposta é 400 e nenhuma reserva muda.
- **CA-10.** Dado uma reserva com `inicio` exatamente igual a `agora`, quando
  se tenta cancelar, então a resposta é 409 e a reserva continua ativa.

## 7. Casos de borda

- `inicio` exatamente igual a `agora`: já iniciada (RN-3, CA-10). É diferente
  da criação, que aceita começar agora (SPEC-001, CA-3) — decisão proposital.
- `Prof.Ana` vs `prof.ana`: comparação exata → 403 (RN-2).
- `responsavel` só com espaços (`?responsavel=%20`): não é vazio, então a
  verificação de RN-9 passa e a comparação exata devolve 403.
- `responsavel` repetido na query (`?responsavel=a&responsavel=b`): vale a
  primeira ocorrência.
- Reserva cancelada **e** com `inicio` já passado: prevalece `409 reserva já
  cancelada` (RN-9).
- `id` inexistente **e** `responsavel` errado: prevalece 404 (RN-9, o 403 só
  vale para reserva existente).
- Cancelar e, logo em seguida, recriar o mesmo horário: deve funcionar (CA-2,
  após o CA-2 da SPEC-001).
- Reservas antigas sem `status`: os dados são em memória; ao implementar, toda
  reserva criada recebe `status: "ativa"` (RN-7) e não há migração.

## 8. Plano de testes

Cada critério vira pelo menos um teste automatizado, escrito **antes** do
código (mesma prática do Lab 3). CA-1, CA-4, CA-6, CA-9 e CA-10 são os de maior
risco e devem ser escritos primeiro; CA-6 e CA-10 usam `agora` injetado. CA-2
só entra depois do CA-2 da SPEC-001 estar implementado (ver seção 9).

## 9. Decisões registradas e dependências

- **Rota:** mantida `DELETE /reservas/{id}?responsavel=...`; o cancelamento é
  lógico e a resposta 200 deixa o status explícito.
- **Autorização:** `responsavel` na query string, comparação exata; autenticação
  real fica fora de escopo.
- **Idempotência:** cancelar de novo devolve 409 (RN-6, CA-5).
- **Encerrar reserva já iniciada:** proibido (RN-3); não é pergunta em aberto.
- **Dependência:** CA-2 depende do CA-2 da SPEC-001. Enquanto o conflito de
  horário não existir (`src/reservas.js`, `TODO CA-2`), o teste de CA-2 é verde
  vazio; os demais critérios não dependem dele.
- **Canceladas e listagem:** continuam visíveis com `status: "cancelada"`
  (RN-8, CA-8); não contam no conflito (RN-5).
