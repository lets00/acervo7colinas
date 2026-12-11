import { Router } from 'express';
import { 
    listarQuantidadeEmprestimos,
    listarEmprestimos,
    criarEmprestimo,
    atualizarEmprestimo,
    aprovarRetirada
} from '../controllers/emprestimoController.js';
import { autenticarFuncionario } from '../middlewares/autenticarFuncionario.js';
import { cancelarEmprestimo, confirmarEntrega, devolverEmprestimo, iniciarTransporte, listarParaGestao } from '../controllers/transicaoEmprestimoController.js';

const router = Router();

router.get('/emprestimos', listarQuantidadeEmprestimos);
router.get('/emprestimos/gestao', autenticarFuncionario, listarParaGestao);
router.get('/emprestimos/lista', listarEmprestimos);
router.post('/emprestimos', criarEmprestimo);
router.patch('/emprestimos', atualizarEmprestimo);
router.patch('/emprestimos/:id/cancelar', cancelarEmprestimo);
router.patch('/emprestimos/:id/confirmar-entrega', autenticarFuncionario, confirmarEntrega);
router.patch('/emprestimos/:id/iniciar-transporte', autenticarFuncionario, iniciarTransporte);
router.patch('/emprestimos/:id/devolver', autenticarFuncionario, devolverEmprestimo);
router.patch(
    '/emprestimos/:id/aprovar-retirada',
    autenticarFuncionario,
    aprovarRetirada
);

export default router;
