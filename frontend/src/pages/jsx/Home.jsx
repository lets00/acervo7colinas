import { API_BASE_URL } from "../../services/apiUrl.js";
import PageContent from "../../components/jsx/PageContent";
import { useEffect, useState, useRef } from "react";
import Box from "@mui/material/Box";
import "../css/Home.css";
import BookCarrossel from "../../components/jsx/BookCarrossel";
import SectionHeader from "../../components/jsx/SectionHeader";
import Header from "../../components/jsx/Header";
import debateImg from "../../assets/imagem_debate.png";
import Footer from "../../components/jsx/Footer";

// Tabela
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";

import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination, Autoplay } from "swiper/modules";
import { Typography } from "@mui/material";
import { useSearchParams } from "react-router-dom";

import "swiper/css";
import "swiper/css/pagination";

function Home() {
    const [searchParams] = useSearchParams();
    const termoPesquisa = (searchParams.get("q") || "").trim().toLocaleLowerCase("pt-BR");
    const [destaques, setDestaques] = useState([]);
    const [novidades, setNovidades] = useState([]);
    const [agendas, setAgendas] = useState([]);

    const novidadesRef = useRef(null);
    const livrosEncontrados = destaques.filter((livro) =>
        [
            livro.titulo,
            livro.autor,
            livro.genero,
            livro.categoria,
            livro.editora,
            livro.isbn,
        ].some((campo) =>
            String(campo ?? "").toLocaleLowerCase("pt-BR").includes(termoPesquisa)
        )
    );
    const imagens = ["/imagem-carrossel-biblioteca.png", "/imagem-carrossel-dia-nacional-do-livro-infantil.png", "/imagem-carrossel-divertida.png"];
    function Carousel({ imagens }) {
        return (
            <Swiper
            modules={[Pagination, Autoplay]}
            spaceBetween={10}
            slidesPerView={1}
            pagination={{ clickable: true }}
            autoplay={{ delay: 5000 }}
            speed={1500}
            loop={true}
            >
            {imagens.map((img, index) => (
                <SwiperSlide key={index}>
                <img
                    src={img}
                    alt="slide"
                    style={{
                    width: "100%",
                    height: "clamp(180px, 40vw, 300px)",
                    objectFit: "cover",
                    borderRadius: "10px"
                    }}
                />
                </SwiperSlide>
            ))}
            </Swiper>
        );
    }


    useEffect(() => {
        async function carregarLivros() {
            try {
                const resposta = await fetch(`${API_BASE_URL}/livros`);
                if (!resposta.ok) {
                    throw new Error(`Falha ao carregar livros: HTTP ${resposta.status}`);
                }

                const data = await resposta.json();
                if (!Array.isArray(data)) {
                    throw new TypeError("A API de livros não retornou uma lista.");
                }

                setDestaques(data);
                setNovidades([...data].reverse().slice(0, 7));
            } catch (error) {
                console.error("Erro ao carregar livros da página inicial:", error);
            }
        }

        async function carregarAgendas() {
            try {
                const resposta = await fetch(`${API_BASE_URL}/agendas`);
                if (!resposta.ok) {
                    throw new Error(`Falha ao carregar agendas: HTTP ${resposta.status}`);
                }

                const data = await resposta.json();
                if (!Array.isArray(data)) {
                    throw new TypeError("A API de agendas não retornou uma lista.");
                }

                setAgendas(data);
            } catch (error) {
                console.error("Erro ao carregar agendas da página inicial:", error);
            }
        }

        carregarLivros();
        carregarAgendas();
    }, []);

    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                minHeight: "100vh",
                bgcolor: "#fff",
                mt: 0
            }}
        >
            <Header />

            <PageContent>

                <div className="carousel-wrapper">
                    <Carousel imagens={imagens} />
                </div>
                {termoPesquisa ? (
                    <>
                        <SectionHeader title={`Resultados para "${searchParams.get("q")}"`} />
                        {livrosEncontrados.length > 0 ? (
                            <BookCarrossel books={livrosEncontrados} />
                        ) : (
                            <Typography role="status" sx={{ py: 3 }}>
                                Nenhum livro encontrado para essa pesquisa.
                            </Typography>
                        )}
                    </>
                ) : (
                    <>
                        {/* DESTAQUES */}
                        <SectionHeader title="Destaque" />
                        <BookCarrossel books={destaques} />

                        {/* NOVIDADES */}
                        <SectionHeader title="Novidades" />
                        <BookCarrossel books={novidades} ref={novidadesRef} />
                    </>
                )}

                {/* AGENDA */}
                <SectionHeader title="Agenda de Encontros: Espaço de Debates" />

                <div className="agenda-banner">
                    <p className="agenda-texto">
                        Não precisa de inscrição! Basta chegar, ocupar seu lugar à mesa e compartilhar suas ideias.
                        Nossa biblioteca é o seu espaço de fala.
                    </p>
                </div>

                <div className="agenda-section">
                    <div className="agenda-table">
                        <TableContainer component={Box} sx={{ width: '100%', overflowX: 'auto' }}>
                            <Table stickyHeader aria-label="agenda table">
                                <TableHead>
                                    <TableRow>
                                        {/* Use sx para definir larguras mínimas, evitando que o texto esmague */}
                                        <TableCell sx={{ minWidth: 100 }}>Data</TableCell>
                                        <TableCell sx={{ minWidth: 80 }}>Hora</TableCell>
                                        <TableCell sx={{ minWidth: 150 }}>Tema</TableCell>
                                        <TableCell sx={{ minWidth: 150 }}>Obra / Autor</TableCell>
                                        <TableCell sx={{ minWidth: 120 }}>Celebrador(a)</TableCell>
                                        <TableCell sx={{ minWidth: 100 }}>Local</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {agendas.map((agenda, index) => (
                                        <TableRow key={index}>
                                            <TableCell>{agenda.data}</TableCell>
                                            <TableCell>{agenda.hora}</TableCell>
                                            <TableCell>{agenda.tema}</TableCell>
                                            <TableCell>{agenda.obra}</TableCell>
                                            <TableCell>{agenda.celebrador}</TableCell>
                                            <TableCell>{agenda.local}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </div>

                    <div className="agenda-image">
                        <img src={debateImg} alt="Debate" />
                    </div>
                </div>

            </PageContent>
            <Footer />
        </Box>
    );
}

export default Home;