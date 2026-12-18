# API de Empréstimos — Documentação Técnica

**Projeto:** Acervo Sete Colinas  
**Referência:** RFC 001 (`rfc-emprestimos.md` e `emp.md`)  
**Última atualização:** 17/12/2026

## 1. Regras e Configurações

- **Limite simultâneo:** `3` livros comprometidos por usuário (`SOLICITADO` e `EM_ANDAMENTO`, além de legados ativos compatíveis).
- **Prazo padrão de devolução:** `14` dias corridos (`PRAZO_EMPRESTIMO_DIAS`, configurável via variável de ambiente), calculado na confirmação de retirada/entrega (`EM_ANDAMENTO`) e salvo em `data_prevista_devolucao`.
- **Atraso:** calculado dinamicamente na listagem quando `status === 'EM_ANDAMENTO'` e `data_prevista_devolucao < hoje` (fuso `America/Sao_Paulo`). Empréstimos atrasados continuam ocupando vaga.
- **Cancelamento e histórico:** não há rota `DELETE`; empréstimos cancelados recebem `status = 'CANCELADO'` e `data_cancelamento`, liberando apenas o `exemplar_id` associado.

## 2. Autenticação e Permissões

Todas as rotas utilizam os middlewares `autenticar` e `permitirTipos(...)` ([Autorizacao.js](../src/middlewares/Autorizacao.js)) com token JWT no cabeçalho:

```http
Authorization: Bearer <token>
```

| Operação | Perfis permitidos |
|---|---|
| Consultar vagas / listar próprios empréstimos | `usuario` |
| Criar solicitação em lote | `usuario` |
| Cancelar própria solicitação (`SOLICITADO`) | `usuario` (dono do registro) |
| Listar gestão de empréstimos | `admin`, `funcionario` |
| Aprovar retirada / iniciar transporte / confirmar entrega / confirmar devolução | `admin`, `funcionario` |

## 3. Endpoints

As rotas abaixo estão montadas tanto em `/emprestimos...` quanto em `/usuario/emprestimos...` ([app.js](../src/app.js)).

### 3.1. `GET /usuario/emprestimos` (e `GET /emprestimos`)
Retorna a contagem de empréstimos ativos e vagas disponíveis do usuário autenticado.

**Resposta `200 OK`:**
```json
{
  "quantidade": 2,
  "limite": 3,
  "vagas": 1,
  "emprestimos_ativos": 2,
  "vagas_disponiveis": 1
}
```

### 3.2. `GET /usuario/emprestimos/lista` (e `GET /emprestimos/lista`)
Lista todos os empréstimos do usuário autenticado (do mais recente para o mais antigo), incluindo dados de `Livro`, `Exemplar`, `Entrega`, `pode_cancelar` e `atrasado`.

### 3.3. `POST /usuario/emprestimos` (e `POST /emprestimos`)
Cria solicitações em lote de forma atômica (com lock no usuário, nos livros e nos exemplares disponíveis).

**Corpo (`criarEmprestimoSchema`):**
```json
{
  "livros_ids": [10, 11],
  "tipo_retirada": "RETIRADA",
  "endereco_entrega": "Rua das Flores, 123, Centro - Garanhuns, 55290-000"
}
```
- `livros_ids`: array não vazio de inteiros positivos (IDs repetidos são deduplicados). Aceita temporariamente `livro_id` singular.
- `tipo_retirada`: `"RETIRADA"` (padrão) ou `"ENTREGA"`.
- `endereco_entrega`: opcional; obrigatório se `tipo_retirada === "ENTREGA"` e o usuário não possuir endereço completo cadastrado.
- Campos não previstos no schema (como `user_id`, `status`, `token`) são rejeitados com `400`.

**Respostas:**
- `201 Created`: `{ "mensagem": "Empréstimo(s) criado(s) com sucesso!", "emprestimos": [...] }`
- `400 Bad Request`: payload inválido ou endereço ausente para entrega.
- `401 Unauthorized` / `403 Forbidden`: ausente/inválido ou perfil diferente de `usuario`.
- `404 Not Found`: usuário ou livro não encontrado.
- `409 Conflict`:
  - `codigo: "LIMITE_EMPRESTIMOS_EXCEDIDO"` (inclui `limite`, `emprestimos_ativos`, `vagas_disponiveis`, `quantidade_solicitada`)
  - `codigo: "LIVRO_JA_COMPROMETIDO"`
  - `codigo: "EXEMPLAR_INDISPONIVEL"`

### 3.4. `GET /emprestimos/gestao`
Lista os empréstimos para funcionários/administradores com `Livro`, `Usuario`, `Exemplar`, `Entrega` e indicador dinâmico `atrasado`.

### 3.5. Rotas de transição por ID (`:id` = UUID)

Todas validam `:id` como UUID e rejeitam campos inesperados no body (`400`).

| Método e Rota | Permissão | Pré-condição | Efeito |
|---|---|---|---|
| `PATCH /usuario/emprestimos/:id/cancelar` | `usuario` (dono) | `status === 'SOLICITADO'` e entrega não em `SAIU_DA_BIBLIOTECA`/`ENTREGUE` | `status = 'CANCELADO'`, grava `data_cancelamento`, libera exemplar, cancela entrega |
| `PATCH /emprestimos/:id/aprovar-retirada` | `admin` / `funcionario` | `status === 'SOLICITADO'`, `RETIRADA`, `AGUARDANDO_APROVACAO` | `status_retirada = 'PRONTO_PARA_RETIRADA'` |
| `PATCH /emprestimos/:id/iniciar-transporte` | `admin` / `funcionario` | `status === 'SOLICITADO'`, `ENTREGA`, `Entrega.status === 'ENTREGADOR_ACEITOU'` | `Entrega.status = 'SAIU_DA_BIBLIOTECA'` |
| `PATCH /emprestimos/:id/confirmar-entrega` | `admin` / `funcionario` | `status === 'SOLICITADO'` e (`PRONTO_PARA_RETIRADA` ou `SAIU_DA_BIBLIOTECA`) | `status = 'EM_ANDAMENTO'`, grava `data_inicio` e `data_prevista_devolucao` (+14 dias), `Entrega.status = 'ENTREGUE'` |
| `PATCH /emprestimos/:id/devolver` | `admin` / `funcionario` | `status === 'EM_ANDAMENTO'` | `status = 'DEVOLVIDO'`, `is_devolvido = true`, grava `data_devolucao`, libera exemplar |
| `PATCH /emprestimos` (legado) | — | — | Retorna `410 Gone` |

## 4. Integração com `Entrega` e Proteções Adicionais

- Solicitações com `tipo_retirada = 'ENTREGA'` criam um registro em `entregas` dentro da mesma transação. O aceite do entregador (`POST /entregas/convites/:token/aceitar`) usa atualização condicional para não reativar entregas canceladas.
- A exclusão de livro (`DELETE /livros/:id`) executa sob transação e lock, bloqueando (`409`) livros com empréstimos ativos ou históricos e utilizando `onDelete: 'RESTRICT'` na relação `Livro -> Exemplar`.
- `GET /usuario/generos` contabiliza apenas empréstimos com status `EM_ANDAMENTO` e `DEVOLVIDO` (e legados equivalentes entregues), desconsiderando `CANCELADO` e `SOLICITADO`.
