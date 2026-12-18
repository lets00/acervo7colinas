import PageContent from "../../components/jsx/PageContent";
import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";


// MUI
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Checkbox from "@mui/material/Checkbox";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Divider from "@mui/material/Divider";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Tooltip from "@mui/material/Tooltip";

import Header from "../../components/jsx/Header";
import Footer from "../../components/jsx/Footer";
import { useEmprestimo } from "../../context/EmprestimoContext";
import { getToken, getUsuario } from "../../utils/auth";
import { formatarResumoVagas, isEmprestimoAtivo } from "../../utils/solicitacao";
import "../css/SolicitacaoListaEmprestimo.css";

const LIMITE_EMPRESTIMOS_ATIVOS = 3;

function coverSrc(livro) {
    if (!livro?.img) return null;

    if (livro.img.startsWith("http")) return livro.img;
    if (livro.img.startsWith("/")) return `http://localhost:3000${livro.img}`;
    return livro.img;
}

function SolicitacaoListaEmprestimo() {
    const navigate = useNavigate();
    const { state: selecaoAnterior } = useLocation();
    const { livros: carrinho, removerLivro: removerLivroCarrinho } = useEmprestimo();

    const [livros, setLivros] = useState([]);
    const [carregando, setCarregando] = useState(true);

    const [selecionados, setSelecionados] = useState([]);
    const [feedback, setFeedback] = useState(null);
    const [vagasRestantes, setVagasRestantes] = useState(0);
    const [resumoVagas, setResumoVagas] = useState(null);

    useEffect(() => {
        let ativo = true;

        const carregar = async () => {
            if (carrinho.length === 0) {
                setLivros([]);
                setSelecionados([]);
                setCarregando(false);
                return;
            }

            setCarregando(true);

            try {
                const token = getToken();
                if (!token) throw new Error("Faça login para consultar suas vagas.");
                const [livrosRes, exemplaresRes, quantidadeRes, listaRes] = await Promise.all([
                    fetch(`http://localhost:3000/livros`),
                    fetch(`http://localhost:3000/exemplares`),
                    fetch(`http://localhost:3000/usuario/emprestimos`, { headers: { Authorization: `Bearer ${token}` } }),
                    fetch(`http://localhost:3000/usuario/emprestimos/lista`, { headers: { Authorization: `Bearer ${token}` } }),
                ]);

                if (!ativo) return;

                if (!quantidadeRes.ok) {
                    throw new Error(quantidadeRes.status === 401 || quantidadeRes.status === 403
                        ? "Não foi possível confirmar sua sessão. Faça login novamente."
                        : "Não foi possível consultar suas vagas de empréstimo.");
                }
                if (!livrosRes.ok || !exemplaresRes.ok) throw new Error("Não foi possível consultar a disponibilidade dos livros.");

                const livrosApi = await livrosRes.json();
                const exemplares = await exemplaresRes.json();
                const emprestimosUsuario = listaRes.ok ? await listaRes.json() : [];
                if (!Array.isArray(livrosApi) || !Array.isArray(exemplares)) throw new Error("Resposta inválida");
                const dadosVagas = await quantidadeRes.json();
                const { vagas, quantidade = 0, limite = LIMITE_EMPRESTIMOS_ATIVOS } = dadosVagas;
                if (!Number.isInteger(vagas) || vagas < 0) throw new Error("Quantidade inválida");
                setVagasRestantes(vagas);
                setResumoVagas({ quantidade, limite, vagas });

                const livrosComprometidos = new Set(
                    (Array.isArray(emprestimosUsuario) ? emprestimosUsuario : [])
                        .filter(isEmprestimoAtivo)
                        .map(item => Number(item.livro_id))
                );

                const livrosAtualizados = carrinho.map(livroCarrinho => {
                    const naApi = livrosApi.find(l => Number(l.id) === Number(livroCarrinho.id));
                    const base = naApi ?? livroCarrinho;

                    return {
                        ...base,
                        disponivel: exemplares.some(
                            e => Number(e.id_livro) === Number(base.id) && e.disponivel
                        ),
                        jaComprometido: livrosComprometidos.has(Number(base.id)),
                    };
                });

                if (!ativo) return;

                setLivros(livrosAtualizados);
                setSelecionados(
                    livrosAtualizados.filter(l => l.disponivel && !l.jaComprometido && (
                        !Array.isArray(selecaoAnterior?.livroIds) || selecaoAnterior.livroIds.map(Number).includes(Number(l.id))
                    )).map(l => l.id).slice(0, vagas)
                );
            } catch (error) {
                if (!ativo) return;
                setFeedback({ severidade: "error", mensagem: error.message === 'Failed to fetch'
                    ? "Não foi possível conectar ao servidor. Tente novamente mais tarde."
                    : error.message || "Não foi possível carregar os dados da solicitação." });
                setLivros(carrinho);
                setSelecionados([]);
            } finally {
                if (ativo) setCarregando(false);
            }
        };

        carregar();

        return () => {
            ativo = false;
        };
    }, [carrinho, selecaoAnterior]);

    const toggleLivro = (id) => {
        setSelecionados(prev => {
            if (prev.includes(id)) return prev.filter(x => x !== id);
            if (prev.length >= vagasRestantes) return prev;
            return [...prev, id];
        });
    };

    const removerLivro = (id) => {
        removerLivroCarrinho(id);
        setSelecionados(prev => prev.filter(x => x !== id));
    };

    const livrosSelecionados = livros.filter(l => selecionados.includes(l.id));
    const quantidade = livrosSelecionados.length;
    const contador = quantidade === 1
        ? "1 livro selecionado"
        : `${quantidade} livros selecionados`;

    const handleSolicitar = () => {
        const userId = localStorage.getItem("user_id") || getUsuario()?.id;
        if (!userId) {
            setFeedback({ severidade: "error", mensagem: "Faça login para solicitar um empréstimo." });
            return;
        }
        navigate("/solicitacao-emprestimo/detalhes", {
            state: { livroIds: livrosSelecionados.map(livro => Number(livro.id)), userId: String(userId) },
        });
    };
    return (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", minHeight: "100vh", bgcolor: "#fff", mt: 0 }}>
            <Header />

            <PageContent>
                <Box className="sol-page">

                    <Typography className="sol-cabecalho-titulo" component="h1">
                        Minha solicitação de empréstimo
                    </Typography>
                    <Typography className="sol-subtitulo">
                        Confira os livros que você deseja pegar emprestados.
                    </Typography>

                    {!carregando && resumoVagas && (
                        <Alert
                            severity={resumoVagas.vagas === 0 ? "warning" : "info"}
                            sx={{ mt: 1.5, mb: 1 }}
                        >
                            {formatarResumoVagas(resumoVagas.quantidade, resumoVagas.limite)}
                        </Alert>
                    )}

                    {carregando ? (
                        <Typography className="sol-vazio">Carregando...</Typography>
                    ) : livros.length === 0 ? (
                        <Typography className="sol-vazio">
                            Nenhum livro na lista.
                        </Typography>
                    ) : (
                        <Stack spacing={0} divider={<Divider orientation="horizontal" flexItem sx={{ borderColor: "#e5e5e5" }} />} className="sol-lista">
                            {livros.map(livro => {
                                const marcado = selecionados.includes(livro.id);
                                const bloqueadoPorLimite = livro.disponivel && !livro.jaComprometido && !marcado && selecionados.length >= vagasRestantes;
                                const desabilitado = !livro.disponivel || livro.jaComprometido || bloqueadoPorLimite;

                                const checkbox = (
                                    <Checkbox
                                        checked={marcado}
                                        disabled={desabilitado}
                                        onChange={() => toggleLivro(livro.id)}
                                        sx={{
                                            color: "#37228B",
                                            mt: "6px",
                                            "&.Mui-checked": { color: "#37228B" },
                                            "&.Mui-disabled": { color: "#c9c9c9" },
                                        }}
                                    />
                                );

                                return (
                                    <Stack
                                        key={livro.id}
                                        direction="row"
                                        alignItems="flex-start"
                                        spacing={{ xs: 1.5, md: 2 }}
                                        className="sol-item"
                                    >
                                        {livro.jaComprometido ? (
                                            <Tooltip title="Este livro já possui uma solicitação ativa em sua conta.">
                                                <span>{checkbox}</span>
                                            </Tooltip>
                                        ) : bloqueadoPorLimite ? (
                                            <Tooltip title={`Limite de ${LIMITE_EMPRESTIMOS_ATIVOS} empréstimos simultâneos atingido. Desmarque outro livro para trocar.`}>
                                                <span>{checkbox}</span>
                                            </Tooltip>
                                        ) : checkbox}

                                        <Box component="img" src={coverSrc(livro)} alt={livro.titulo} className="sol-capa" />

                                        <Box className="sol-info" sx={{ flex: 1, minWidth: 0 }}>
                                            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
                                                <Typography className="sol-livro-titulo">{livro.titulo}</Typography>
                                                <Button className="sol-remover" onClick={() => removerLivro(livro.id)}>
                                                    REMOVER
                                                </Button>
                                            </Stack>

                                            <Typography className="sol-livro-autor">{livro.autor}</Typography>

                                            <Typography className="sol-livro-genero">
                                                Gêneros: <span className="sol-genero-link">{livro.genero}</span>
                                            </Typography>

                                            <span className={`sol-etiqueta ${livro.disponivel && !livro.jaComprometido ? "disponivel" : "indisponivel"}`}>
                                                {livro.jaComprometido
                                                    ? "JÁ COMPROMETIDO"
                                                    : livro.disponivel
                                                        ? "DISPONÍVEL"
                                                        : "INDISPONÍVEL"}
                                            </span>
                                        </Box>
                                    </Stack>
                                );
                            })}
                        </Stack>
                    )}

                    <Divider sx={{ my: 3, borderColor: "#e0e0e0" }} />

                    <Box className="sol-rodape">
                        <Typography className="sol-contador">{contador}</Typography>
                        <Typography className="sol-revisar">Revise antes de enviar</Typography>
                    </Box>

                    <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 0 }}>
                        <Button
                            variant="contained"
                            className="sol-botao"
                            disabled={quantidade === 0 || quantidade > vagasRestantes}
                            onClick={handleSolicitar}
                        >
                            SOLICITAR EMPRÉSTIMO
                        </Button>
                    </Box>

                    <Snackbar
                        open={Boolean(feedback)}
                        autoHideDuration={6000}
                        onClose={() => {
                            const sucesso = feedback?.severidade === "success";
                            setFeedback(null);
                            if (sucesso) navigate("/meus-emprestimos");
                        }}
                        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
                    >
                        <Alert
                            severity={feedback?.severidade ?? "info"}
                            variant="filled"
                            onClose={() => {
                                const sucesso = feedback?.severidade === "success";
                                setFeedback(null);
                                if (sucesso) navigate("/meus-emprestimos");
                            }}
                        >
                            {feedback?.mensagem}
                        </Alert>
                    </Snackbar>

                </Box>


            </PageContent>
            <Footer />
        </Box>
    );
}

export default SolicitacaoListaEmprestimo;
