# Implementação de empréstimos(ate o momento,ainda falta outros 5 passos)

Este documento compara a [RFC de empréstimos](.spec/rfc-emprestimos.md) com o código da branch `unificacao-branchs`. Ele apresenta os comportamentos encontrados, os arquivos responsáveis e os pontos que ainda precisam ser implementados ou validados. Alguns comportamentos, como o envio em lote e a reserva inicial do exemplar, já existiam quando a RFC foi escrita; sua presença abaixo não significa que tenham sido criados depois dela.

## O que foi implementado

### Limite de livros e pedidos em lote

O backend conta como comprometidos os empréstimos solicitados e em andamento, além de considerar registros legados ainda ativos. Cada usuário pode ter até três livros comprometidos. A API retorna a quantidade atual, o limite e as vagas disponíveis.

Um pedido pode conter vários livros. IDs repetidos são removidos, e o sistema verifica o limite, a existência dos livros, a duplicidade de empréstimos por usuário e a disponibilidade de exemplares. O lote é processado em uma transação: se uma operação falhar, o pedido inteiro é desfeito.

**Arquivos:**

- [`backend/src/controllers/emprestimoController.js`](backend/src/controllers/emprestimoController.js): contagem, validações, criação em lote e reserva.
- [`backend/src/routes/emprestimoRoutes.js`](backend/src/routes/emprestimoRoutes.js): rotas de consulta e criação.
- [`frontend/src/pages/jsx/SolicitacaoListaEmprestimo.jsx`](frontend/src/pages/jsx/SolicitacaoListaEmprestimo.jsx): consulta das vagas e seleção de livros.
- [`frontend/src/pages/jsx/DetalhesSolicitacaoEmprestimo.jsx`](frontend/src/pages/jsx/DetalhesSolicitacaoEmprestimo.jsx): envio do lote, modalidade de recebimento e endereço de entrega.

### Reserva de exemplares e concorrência

Ao solicitar um livro, o sistema vincula um exemplar ao empréstimo e o marca como indisponível. A criação bloqueia o usuário antes de verificar o limite e bloqueia o exemplar durante a reserva; os IDs dos livros são processados em ordem. A migração contém índices únicos para empréstimos comprometidos e uma chave estrangeira composta que relaciona o exemplar ao livro correspondente.

O cadastro de exemplares impede disponibilizar ou transferir um exemplar comprometido e impede a exclusão de um exemplar vinculado a empréstimo. Essas proteções precisam ser verificadas em testes concorrentes com PostgreSQL.

**Arquivos:**

- [`backend/src/controllers/emprestimoController.js`](backend/src/controllers/emprestimoController.js): bloqueios, transação e reserva.
- [`backend/src/controllers/exemplarController.js`](backend/src/controllers/exemplarController.js): proteção na alteração e exclusão de exemplares.
- [`backend/src/config/migrarEmprestimos.js`](backend/src/config/migrarEmprestimos.js): índices e restrições no banco.
- [`backend/src/models/Emprestimo.js`](backend/src/models/Emprestimo.js): vínculo do empréstimo ao exemplar.

### Estados, retirada, entrega e devolução

O modelo possui os estados `SOLICITADO`, `EM_ANDAMENTO`, `DEVOLVIDO` e `CANCELADO`. A aprovação da retirada deixa o livro pronto, mas o empréstimo só passa a estar em andamento após a confirmação física por funcionário. Na entrega, a saída para transporte deve ser registrada antes da confirmação de entrega.

O usuário pode cancelar sua própria solicitação elegível antes da saída para entrega. O cancelamento libera o exemplar vinculado e cancela a entrega correspondente. A devolução, confirmada por funcionário, libera o exemplar do empréstimo. Transições incompatíveis, repetidas ou com reserva que precisa de reconciliação são recusadas. O aceite do convite de entrega usa uma atualização condicional para impedir a reativação de uma entrega cancelada.

**Arquivos:**

- [`backend/src/models/Emprestimo.js`](backend/src/models/Emprestimo.js): estados e campos do empréstimo.
- [`backend/src/controllers/transicaoEmprestimoController.js`](backend/src/controllers/transicaoEmprestimoController.js): cancelamento, saída, confirmação física e devolução.
- [`backend/src/controllers/emprestimoController.js`](backend/src/controllers/emprestimoController.js): aprovação de retirada e desativação do PATCH genérico.
- [`backend/src/controllers/entregaController.js`](backend/src/controllers/entregaController.js): aceite condicionado do convite de entrega.
- [`backend/src/routes/emprestimoRoutes.js`](backend/src/routes/emprestimoRoutes.js): ações por ID e autenticação de funcionário nas operações administrativas.
- [`backend/src/middlewares/autenticarFuncionario.js`](backend/src/middlewares/autenticarFuncionario.js): autenticação das ações de funcionário.

### Datas e interface

Há campos separados para as datas de solicitação, início, previsão de devolução e devolução efetiva. A listagem calcula atraso para um empréstimo em andamento quando há uma data prevista, considerando o fuso de São Paulo. A tela de empréstimos apresenta o estado e permite cancelar solicitações elegíveis; a tela de gestão reúne as ações de retirada, transporte, entrega e devolução.

**Arquivos:**

- [`backend/src/models/Emprestimo.js`](backend/src/models/Emprestimo.js) e [`backend/src/config/migrarEmprestimos.js`](backend/src/config/migrarEmprestimos.js): campos de datas.
- [`backend/src/controllers/emprestimoController.js`](backend/src/controllers/emprestimoController.js): informações de atraso e elegibilidade para cancelamento.
- [`backend/src/controllers/transicaoEmprestimoController.js`](backend/src/controllers/transicaoEmprestimoController.js): preenchimento das datas de início e devolução.
- [`frontend/src/pages/jsx/MeusEmprestimos.jsx`](frontend/src/pages/jsx/MeusEmprestimos.jsx): listagem e cancelamento pelo usuário.
- [`frontend/src/pages/jsx/GestaoEmprestimos.jsx`](frontend/src/pages/jsx/GestaoEmprestimos.jsx): ações de gestão.
- [`frontend/src/App.jsx`](frontend/src/App.jsx) e [`frontend/src/components/jsx/Header.jsx`](frontend/src/components/jsx/Header.jsx): integração da tela de gestão à navegação.

### Estrutura de migração

O script de migração adiciona colunas, índices e restrições e classifica como `DEVOLVIDO` os registros antigos marcados como devolvidos. Os demais casos sem evidência suficiente não recebem um exemplar escolhido automaticamente. O comando da migração está definido no pacote do backend.

**Arquivos:**

- [`backend/src/config/migrarEmprestimos.js`](backend/src/config/migrarEmprestimos.js): alterações estruturais e classificação parcial dos dados.
- [`backend/package.json`](backend/package.json): comando `migrar:emprestimos`.

## O que falta implementar ou validar

- **Prazo e atraso:** definir a política de prazo e preencher a data prevista de devolução. O cálculo de atraso depende desse preenchimento.
- **Renovação e multa:** definir as regras e implementar os fluxos, caso sejam adotados pela biblioteca.
- **Dados legados:** inventariar empréstimos e exemplares, identificar duplicidades e inconsistências e reconciliar os registros sem vínculo confiável, sem inventar associações. A classificação prevista para retiradas canceladas e entregas ou retiradas confirmadas, assim como uma fila de reconciliação, não aparece no script atual.
- **Implantação e migração:** preparar e validar uma migração versionada e reversível, backup, procedimento de implantação e rollback que preserve os dados novos. O script atual cria os índices e restrições diretamente, sem uma etapa separada de reconciliação prévia; a existência do script não comprova sua execução no banco.
- **Repetição de pedidos:** definir uma estratégia de idempotência ou reconciliação para requisições repetidas após perda de resposta.
- **API e compatibilidade:** completar a padronização dos códigos de erro e definir a retirada gradual das rotas e campos legados e do token no corpo, ainda aceito na criação.
- **Concorrência e integridade:** testar conflitos e deadlocks e definir retentativas limitadas para falhas transitórias; verificar também a integridade nas alterações e exclusões de livros, além das proteções implementadas para exemplares.
- **Decisões operacionais:** confirmar com a biblioteca a política de cancelamento em transporte, as responsabilidades pelas confirmações e o procedimento de reconciliação.
- **Testes:** criar e executar testes de integração com PostgreSQL, especialmente para solicitações simultâneas, transições concorrentes, permissões, falhas de lote e migração de dados legados. Também validar as telas e executar o build e o lint do frontend.

Esta avaliação identifica comportamentos no código. Ela não comprova que a migração foi executada, que os fluxos passaram nos critérios de aceite ou que as mudanças estão implantadas em produção.
