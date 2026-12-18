// Prazo padrão de 14 dias corridos (contados na confirmação de retirada/entrega); entrega e multa aguardam definição.
export const REGRAS_EMPRESTIMO = {
    prazoEntregaDiasUteis: null,
    prazoDevolucaoDias: 14,
    multaDiariaPorLivro: null,
};

export function isEmprestimoAtivo(emprestimo) {
    if (!emprestimo) return false;
    if (["SOLICITADO", "EM_ANDAMENTO"].includes(emprestimo.status)) return true;
    return emprestimo.status == null
        && emprestimo.is_devolvido === false
        && emprestimo.status_retirada !== "CANCELADO";
}

export function formatarResumoVagas(ativos, limite = 3) {
    const comprometidos = Math.max(0, Number(ativos) || 0);
    const totalLimite = Math.max(1, Number(limite) || 3);
    const vagas = Math.max(0, totalLimite - comprometidos);
    const base = `Você possui ${comprometidos} de ${totalLimite} livros comprometidos.`;
    if (vagas === 0) {
        return `${base} Você atingiu o limite de empréstimos.`;
    }
    return `${base} Você ainda pode solicitar ${vagas} ${vagas === 1 ? "livro" : "livros"}.`;
}

export function enderecoDoUsuario(usuario) {
    const base = usuario?.enderecoEntrega ?? (typeof usuario?.endereco === "object" ? usuario.endereco : usuario) ?? {};
    return Object.fromEntries(["nome", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"].map(campo => [
        campo, String(campo === "nome" ? (base.nomeEndereco ?? "") : (base[campo] ?? "")),
    ]));
}

export function enderecoCompleto(endereco) {
    return ["cep", "rua", "numero", "bairro", "cidade", "uf"].every(campo => endereco[campo]?.trim())
        && /^\d{5}-?\d{3}$/.test(endereco.cep) && /^[A-Za-z]{2}$/.test(endereco.uf);
}

export function formatarEndereco(endereco) {
    return [
        [endereco.rua, endereco.numero].filter(Boolean).join(", "),
        endereco.complemento,
        [endereco.bairro, endereco.cidade, endereco.uf.toUpperCase()].filter(Boolean).join(" - "),
        endereco.cep,
    ].filter(Boolean).join(", ");
}

export function capaLivro(livro) {
    if (!livro.img) return undefined;
    return livro.img.startsWith("/") ? `http://localhost:3000${livro.img}` : livro.img;
}
