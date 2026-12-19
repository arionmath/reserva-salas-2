# L-01 · Chamei de "teste vermelho" um teste que passaria vazio

- **Data e lab:** 18/12, Lab 2
- **Ferramenta e modelo:** OpenCode, DeepSeek V4.1 Flash 1214 Free

**O que aconteceu (com evidência):**
Na revisão da `docs/specs/SPEC-002-cancelar-reserva.md`, escrevi sobre o CA-2:

> "CA-2 — depende de um comportamento que ainda não existe: o conflito de horário
> (CA-2 da SPEC-001) está como `TODO` em `src/reservas.js:47`. O critério é testável,
> mas **não pode ser implementado antes** do CA-2 da SPEC-001. Isso precisa estar
> explícito na dependência, senão o teste fica vermelho para sempre."

O CA-2 da SPEC-002 diz: *"Dado uma reserva cancelada, quando alguém cria uma nova
reserva na mesma sala e no mesmo horário, então a criação é aceita (201)."*
Como o conflito de horário não existe (`src/reservas.js:53` ainda é `TODO CA-2`),
qualquer `POST /reservas` válido devolve 201. Ou seja: **o teste do CA-2 passaria
de primeira**, mesmo sem cancelamento nenhum funcionar. Ele não fica vermelho —
fica **verde vazio**.

**Esperado:**
A revisão deveria dizer: "este critério passa vazio hoje; ele só prova algo depois
do CA-2 da SPEC-001. Escreva o teste agora, mas marque-o como dependente ou adie-o
até a SPEC-001 fechar". Dependência não é sinônimo de falha: às vezes é ausência
de falha disfarçada de sucesso.

**Por que aconteceu:**
Julguei a SPEC só pela leitura do texto e do `TODO`, sem simular o que o teste faria
com o código atual. Assumi "comportamento ausente = teste vermelho", quando a
ausência do conflito faz o caminho de erro nunca ser exercitado. Também confundi
"depende da SPEC-001" (já declarado no cabeçalho) com "depende do CA-2 da SPEC-001"
(não declarado).

**Sugestão:**
Antes de classificar um critério como bloqueado, responder à pergunta: *"este teste
passa hoje por acidente?"* Se sim, escrever "verde vazio" na revisão e exigir a
dependência explícita. Vale acrescentar ao `revisor.md` (ou ao checklist do
`_modelo-spec.md`) uma linha: "critério que depende de comportamento inexistente
pode passar vazio; diferencie vermelho de verde vazio". Aproveitar para dizer que
a SPEC-002 deve citar **qual** critério da SPEC-001 ela depende, não só a SPEC.

**Virou regra?** não — proposta para o `revisor.md` e o checklist do `_modelo-spec.md`.
