import { z } from "zod";

export const criarEmprestimoSchema = z.object({
    livros_ids: z.array(z.number().int().positive()).min(1, "Informe pelo menos um livro.").optional(),
    livro_id: z.number().int().positive().optional(),
    tipo_retirada: z.enum(["ENTREGA", "RETIRADA"]).default("RETIRADA"),
    endereco_entrega: z.string().trim().min(1, "Informe um endereço de entrega válido.").max(500).optional()
}).strict().refine(
    (dados) => dados.livros_ids !== undefined || dados.livro_id !== undefined,
    { message: "Informe uma lista de IDs de livros válidos!", path: ["livros_ids"] }
);

export const emprestimoIdParamSchema = z.object({
    id: z.string().uuid("Identificador de empréstimo inválido.")
}).strict();

export const transicaoBodySchema = z.object({}).strict().optional();

export function validarBody(schema) {
    return (req, res, next) => {
        const resultado = schema.safeParse(req.body);
        if (!resultado.success) {
            return res.status(400).json({
                mensagem: resultado.error.issues[0]?.message || "Dados inválidos!",
                erros: resultado.error.issues
            });
        }
        req.body = resultado.data ?? {};
        return next();
    };
}

export function validarParams(schema) {
    return (req, res, next) => {
        const resultado = schema.safeParse(req.params);
        if (!resultado.success) {
            return res.status(400).json({
                mensagem: resultado.error.issues[0]?.message || "Parâmetros inválidos!",
                erros: resultado.error.issues
            });
        }
        req.params = resultado.data;
        return next();
    };
}
