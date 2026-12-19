# L-02 · O revisor aprovou sem conferir se o teste veio antes do código

- **Data e lab:** 18/12, mini-fábrica (Lab 4)
- **Ferramenta e modelo:** OpenCode, DeepSeek V4.1 Flash 1214 Free

**O que aconteceu (com evidência):**
No plano aprovado da `docs/specs/SPEC-002-cancelar-reserva.md`, o passo 1 era
escrever o teste HTTP do CA-2 (409 de controle antes de cancelar e 201 depois) e
o passo 2 era corrigir `src/reservas.js:102` de `<=` para `<`.

Na branch, a ordem ficou invertida:

- `cdc2284 fix: corrige conflito de horário encostado` mudou `src/reservas.js`;
- `0fbd7d3 test: cobre cancelamento pela rota HTTP e limpa helper` só adicionou
  os testes depois.

O subagente revisor rodou sobre a branch, viu `npm test` com 56 verdes e todos
os CAs cobertos, e respondeu **APROVADO** (com dois achados não bloqueantes:
falta de teste para `responsavel=%20` e linha em branco sobrando). O relatório
do próprio construtor registrou que "não teve nada novo para implementar" e que
os testes HTTP já nasceram verdes. Ninguém apontou que não houve evidência de
teste vermelho antes da correção.

**Esperado:**
O revisor deveria conferir também o histórico: o commit que adiciona o teste de
um critério precisa vir antes do commit que altera o código que o faz passar.
Se o teste veio depois, já nasceu verde ou não há prova de que falhou antes, o
revisor deve registrar o achado e bloquear sem justificativa explícita.

**Por que aconteceu:**
O `.claude/agents/revisor.md` mandava olhar o diff e rodar `npm test`, mas não
pedia para verificar a ordem dos commits nem a evidência de "vermelho primeiro".
Um teste de caracterização escrito depois do código passa de primeira e parece
cobertura suficiente, escondendo que o processo de teste-antes-do-código não foi
seguido.

**Sugestão:**
Acrescentar ao `.claude/agents/revisor.md` um passo para conferir o histórico
de commits (`git log --oneline --reverse main..HEAD`): o teste de cada critério
deve preceder a mudança de código correspondente; se vier depois ou já nascer
verde, exigir justificativa explícita e registrar achado (BLOQUEADO sem ela).

**Virou regra?** sim: `.claude/agents/revisor.md`, no commit
`docs: exige ordem teste-código na revisão (L-02)`.
