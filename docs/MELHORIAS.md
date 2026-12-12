# Melhorias futuras

Lista de ideias anotadas enquanto uso o app, para a próxima vez que eu for mexer no código e gerar uma nova build.

**Como usar**
- Ideia nova → adicionar em **Pendentes** com um título curto e o contexto (onde aparece, o que incomoda, como imagino a solução).
- Ao implementar → mover para **Feitas** com a data e o commit/PR.

---

## Pendentes

### 5. Assinatura paga (monetização)
- **Ideia:** limitar algumas features e liberar só para quem assina o app.
- **Decisões em aberto:**
  - Quais features ficam grátis e quais ficam no plano pago.
  - Preço e periodicidade (mensal/anual), se terá período de teste.
- **Integração de pagamento:** escolher a API (ex.: Google Play Billing para o Android, Stripe ou Mercado Pago para a web; ou algo como RevenueCat para unificar).
- **Segurança / antifraude:**
  - A liberação das features precisa ser validada no servidor (ex.: status da assinatura gravado pelo backend após webhook/validação do recibo), nunca só no cliente.
  - Regras do Firestore bloqueando acesso a dados/ações premium sem assinatura ativa.
  - Tratar cancelamento, expiração, reembolso e falha de pagamento.
- **Acesso cortesia:** conseguir liberar o premium manualmente para pessoas específicas, sem pagamento (ex.: flag/claim definida por mim num painel admin ou direto no backend, com data de expiração opcional).

---

## Feitas

Todas em 12/12/2026 (fase F9 do [`ROADMAP.md`](ROADMAP.md)).

### 1. Contraste da barra da meta da semana no modo escuro
- No escuro, o preenchimento ficou verde e a trilha mais clara, com contraste de pelo menos 3:1. O modo claro não mudou.

### 2. Organizar melhor a lista de atividades na web
- Em telas largas, seções recolhíveis (Hábitos diários, Ganham dinheiro, Custam dinheiro) com 2 ou 3 cartões por linha. No celular, igual a antes.

### 3. Desfazer uma ação pelo histórico
- Botão em cada registro do Histórico. A confirmação mostra o saldo antes e depois, os bônus que saem junto e como fica a sequência.
- Corrige a meta da semana e os gráficos do dia do registro. Se o dinheiro já foi gasto, o saldo fica negativo. Compras não se desfazem.

### 4. Notificações para hábitos diários
- "Lembretes" no formulário do hábito, com um horário para cada vez do dia. Não toca se aquela vez já foi feita. Só no Android.

### 6. Tarefas do dia (temporárias, com penalidade)
- Terceira opção em "Nova atividade". A atrasada continua na lista até ser concluída ou excluída; concluída com atraso, não paga nada, só para de descontar.
- Cada dia sem fazer vira um lançamento próprio no Histórico ("tarefa não feita"), que pode ser desfeito. O desconto sai quando o app é aberto.

### 7. Escolher a hora em que o dia começa
- No Perfil, de 0 h a 12 h. Vale para hábitos, sequências, missão, tarefas, meta da semana e Histórico. Os dias que já passaram não mudam.

### 8. Recompensas gerais na loja (sem tempo)
- Seletor "Por tempo / Avulsa" no topo do formulário, duas seções na Loja e a lista "Recompensas resgatadas" no Inventário. Não entram no "guardar o resto".

### 9. Destaque dos botões principais (cor verde)
- Cinza até os obrigatórios serem preenchidos e verde depois, em todos os formulários e nos dois temas. "+ Nova atividade" também é verde.
