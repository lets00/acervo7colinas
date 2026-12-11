import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import Header from '../../components/jsx/Header';
import Footer from '../../components/jsx/Footer';
import PageContent from '../../components/jsx/PageContent';
import api from '../../services/apis';
import { getToken } from '../../utils/auth';

export default function GestaoEmprestimos() {
    const [emprestimos, setEmprestimos] = useState([]);
    const [erro, setErro] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const carregar = useCallback(async () => {
        try {
            const { data } = await api.get('/emprestimos/gestao', { headers: { Authorization: `Bearer ${getToken()}` } });
            setEmprestimos(data);
        } catch (error) { setErro(error.response?.data?.mensagem ?? 'Não foi possível carregar os empréstimos.'); }
    }, []);
    useEffect(() => { carregar(); }, [carregar]);
    const executar = async (id, acao) => {
        setOcupado(true);
        setErro('');
        try {
            await api.patch(`/emprestimos/${id}/${acao}`, {}, { headers: { Authorization: `Bearer ${getToken()}` } });
            await carregar();
        } catch (error) { setErro(error.response?.data?.mensagem ?? 'Não foi possível atualizar o empréstimo.'); }
        finally { setOcupado(false); }
    };
    return <><Header /><PageContent><Box sx={{ py: 4 }}>
        <Typography variant="h4" component="h1" gutterBottom>Gestão de empréstimos</Typography>
        {erro && <Alert severity="error" sx={{ my: 2 }}>{erro}</Alert>}
        <Table><TableHead><TableRow><TableCell>Livro</TableCell><TableCell>Usuário</TableCell><TableCell>Etapa</TableCell><TableCell>Ações</TableCell></TableRow></TableHead>
            <TableBody>{emprestimos.map(item => {
                const entrega = item.Entregas?.[0];
                return <TableRow key={item.id}><TableCell>{item.Livro?.titulo}</TableCell><TableCell>{item.Usuario?.nomeCompleto}</TableCell>
                    <TableCell>{item.status} {item.tipo_retirada === 'RETIRADA' ? item.status_retirada : entrega?.status}</TableCell>
                    <TableCell><Stack direction="row" spacing={1}>
                        {item.status === 'SOLICITADO' && item.status_retirada === 'AGUARDANDO_APROVACAO' && <Button disabled={ocupado} onClick={() => executar(item.id, 'aprovar-retirada')}>Aprovar retirada</Button>}
                        {item.status === 'SOLICITADO' && entrega?.status === 'ENTREGADOR_ACEITOU' && <Button disabled={ocupado} onClick={() => executar(item.id, 'iniciar-transporte')}>Confirmar saída</Button>}
                        {item.status === 'SOLICITADO' && (item.status_retirada === 'PRONTO_PARA_RETIRADA' || entrega?.status === 'SAIU_DA_BIBLIOTECA') && <Button disabled={ocupado} onClick={() => executar(item.id, 'confirmar-entrega')}>Confirmar entrega</Button>}
                        {item.status === 'EM_ANDAMENTO' && <Button disabled={ocupado} onClick={() => executar(item.id, 'devolver')}>Confirmar devolução</Button>}
                    </Stack></TableCell></TableRow>;
            })}</TableBody>
        </Table>
        {!emprestimos.length && <Typography sx={{ mt: 2 }}>Nenhum empréstimo em andamento.</Typography>}
    </Box></PageContent><Footer /></>;
}
