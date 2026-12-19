---
name: mensagem-de-erro
description: Como escrever mensagem de erro neste projeto (formato { erro }, status, dizer o que aconteceu e o que fazer). Use sempre que criar ou alterar uma resposta de erro.
---
# Mensagem de erro no padrão do projeto

## Regras
- Escreva em português, curto e direto. A mensagem diz **o que aconteceu** e **o que fazer**.
  Ex.: `Reserva no passado: o início precisa ser agora ou depois. Hora atual: 08:00`.
- Na regra de negócio (`src/reservas.js`), devolva `{ status, erro }`. No HTTP (`src/app.js`), o corpo é sempre `{ "erro": "..." }`.
- Erro de regra mora em `src/reservas.js`; `src/app.js` só cuida de erro da camada HTTP (rota não encontrada, JSON inválido).
- Se a SPEC fixar o texto exato (tabela de respostas), use-o literalmente, sem variação.
- Seja específico para ajudar a corrigir: diga o campo que falta, o limite, a sala, o formato aceito. Quando depender do relógio, informe a hora no fuso da faculdade (-03:00).
- Não use mensagem genérica ("Erro 400", "Algo deu errado"), não culpe o usuário e não vaze stack trace, segredo ou dado interno.
- Use o status coerente: 400 entrada inválida, 403 sem permissão, 404 não encontrado, 409 conflito ou estado.

## Modelo
```js
// src/reservas.js — regra de negócio devolve status + erro
if (inicio < agora) {
  return {
    status: 400,
    erro: `Reserva no passado: o início precisa ser agora ou depois. Hora atual: ${horaAtualEmFortaleza(agora)}`,
  };
}
if (duracaoSegundos > DURACAO_MAXIMA_SEGUNDOS) {
  return { status: 400, erro: 'Duração máxima: 4 horas' };
}

// src/app.js — erro da camada HTTP
return responder(res, 404, { erro: 'Rota não encontrada' });
```

## Antes de entregar
1. Teste a mensagem junto com o critério: `assert.match(r.erro, /Hora atual: 08:00/)` ou `assert.equal` quando a SPEC fixa o texto.
2. Confira que a mensagem diz o que aconteceu e o que fazer, sem stack trace nem segredo.
3. Rode `npm test` inteiro.
