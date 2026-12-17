import { NextResponse } from 'next/server';
import { generateText, Output, type LanguageModel } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';

function resolveModel(): { model: LanguageModel; label: string } {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (geminiKey) {
    const google = createGoogleGenerativeAI({ apiKey: geminiKey });
    const modelId = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    return { model: google(modelId), label: `google-direct/${modelId}` };
  }
  const gatewayModel = process.env.AI_GATEWAY_MODEL || 'google/gemini-2.5-flash';
  return { model: gatewayModel, label: gatewayModel };
}

export const maxDuration = 30;

const requestSchema = z.object({
  text: z.string().max(2000).optional(),
  audioBase64: z.string().max(8_000_000).optional(),
  audioMimeType: z.string().max(100).optional(),
  fileBase64: z.string().max(6_000_000).optional(),
  fileMimeType: z.string().max(100).optional(),
  fileName: z.string().max(200).optional(),
  receiptHint: z.enum(['auto', 'expense', 'income', 'transfer']).optional(),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
    })
  ),
  reserves: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
    })
  ),
  settlements: z.array(
    z.object({
      id: z.string(),
      personName: z.string(),
      direction: z.enum(['receivable', 'payable']),
      description: z.string(),
      remainingAmount: z.number(),
    })
  ),
  incomeCategories: z.array(z.string()),
  expenseCategories: z.array(z.string()),
});

const parsedTransactionSchema = z.object({
  type: z.enum([
    'income',
    'expense',
    'transfer',
    'reserve_deposit',
    'reserve_withdraw',
    'reserve_yield',
  ]),
  description: z.string().describe('Descrição curta e clara em português'),
  category: z.string().describe('Categoria mais adequada dentre as disponíveis'),
  amount: z.number().describe('Valor positivo em reais (número decimal, ex: 185.5)'),
  date: z.string().describe('Data no formato YYYY-MM-DD'),
  status: z
    .enum(['paid', 'pending'])
    .describe('paid se já foi pago/recebido/efetivado; pending se for futuro/agendado/pendente'),
  accountId: z
    .string()
    .nullable()
    .describe('ID exato da conta principal (origem para saída/transferência/aporte; destino para entrada/resgate)'),
  toAccountId: z
    .string()
    .nullable()
    .describe('ID exato da conta de destino apenas para type=transfer; senão null'),
  reserveId: z
    .string()
    .nullable()
    .describe('ID exato da reserva apenas para reserve_deposit, reserve_withdraw ou reserve_yield; senão null'),
  paymentMethod: z.enum(['PIX', 'Cartão', 'Boleto', 'Dinheiro', 'Transferência', '']),
  installment: z.string().nullable().describe('Formato "1/3" se houver parcelamento; senão null'),
  generateRemainingInstallments: z
    .boolean()
    .describe('true se o usuário disse que comprou parcelado em X vezes (ex: "em 3 vezes" -> gera 1/3..3/3); false caso contrário'),
  settlementId: z
    .string()
    .nullable()
    .describe('ID do acerto/empréstimo aberto caso seja pagamento ou recebimento de uma pessoa listada; senão null'),
  notes: z.string().nullable(),
});

const outputSchema = z.object({
  transcript: z
    .string()
    .describe(
      'Transcrição fiel em português do áudio, texto enviado ou resumo dos dados lidos no comprovante (banco, valor, data, pagador/recebedor)'
    ),
  assistantNote: z
    .string()
    .describe('Resposta breve (1 frase) em português confirmando o que foi interpretado ou avisando se faltou informação'),
  transactions: z.array(parsedTransactionSchema),
});

function normalizeAudioMimeType(raw?: string): string {
  if (!raw) return 'audio/webm';
  const base = raw.split(';')[0].trim().toLowerCase();
  if (
    base === 'audio/webm' ||
    base === 'audio/mp4' ||
    base === 'audio/mpeg' ||
    base === 'audio/ogg' ||
    base === 'audio/wav' ||
    base === 'audio/aac' ||
    base === 'audio/x-m4a'
  ) {
    return base === 'audio/x-m4a' ? 'audio/mp4' : base;
  }
  return 'audio/webm';
}

function normalizeReceiptMimeType(raw?: string): string | null {
  if (!raw) return null;
  const base = raw.split(';')[0].trim().toLowerCase();
  if (base === 'image/jpg') return 'image/jpeg';
  if (
    base === 'image/jpeg' ||
    base === 'image/png' ||
    base === 'image/webp' ||
    base === 'image/heic' ||
    base === 'image/heif' ||
    base === 'application/pdf'
  ) {
    return base;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.json();
    const parsedReq = requestSchema.safeParse(rawBody);
    if (!parsedReq.success) {
      return NextResponse.json(
        { error: 'Dados inválidos enviados para o assistente.' },
        { status: 400 }
      );
    }

    const {
      text,
      audioBase64,
      audioMimeType,
      fileBase64,
      fileMimeType,
      fileName,
      receiptHint,
      today,
      accounts,
      reserves,
      settlements,
      incomeCategories,
      expenseCategories,
    } = parsedReq.data;

    if (!text?.trim() && !audioBase64 && !fileBase64) {
      return NextResponse.json(
        { error: 'Envie um comprovante (imagem/PDF), uma gravação de voz ou digite o lançamento.' },
        { status: 400 }
      );
    }

    const safeFileMime = fileBase64 ? normalizeReceiptMimeType(fileMimeType) : null;
    if (fileBase64 && !safeFileMime) {
      return NextResponse.json(
        { error: 'Formato de comprovante não suportado. Use JPG, PNG, WebP ou PDF.' },
        { status: 400 }
      );
    }

    const { model, label: modelLabel } = resolveModel();

    const accountsContext = accounts
      .map((a) => `- id: "${a.id}" | nome: "${a.name}" | tipo: "${a.type}"`)
      .join('\n');

    const reservesContext =
      reserves.length > 0
        ? reserves.map((r) => `- id: "${r.id}" | nome: "${r.name}"`).join('\n')
        : '(nenhuma reserva cadastrada)';

    const settlementsContext =
      settlements.length > 0
        ? settlements
            .map(
              (s) =>
                `- id: "${s.id}" | pessoa: "${s.personName}" | tipo: ${
                  s.direction === 'receivable' ? 'A RECEBER' : 'A PAGAR'
                } | descrição: "${s.description}" | restante: R$ ${s.remainingAmount.toFixed(2)}`
            )
            .join('\n')
        : '(nenhum acerto em aberto)';

    const instructions = `Você é o assistente financeiro do aplicativo VerdeCaixa (Fluxo de Caixa Pessoal e Familiar, Brasil).
Sua tarefa é analisar comprovantes bancários (PIX, boleto, transferência, cartão, nota fiscal em imagem ou PDF), áudios ou textos em Português do Brasil e extrair 1 ou mais lançamentos financeiros estruturados.

Data de hoje (referência): ${today}

CONTAS DISPONÍVEIS (use SEMPRE o "id" exato desta lista):
${accountsContext}

RESERVAS / COFRINHOS DISPONÍVEIS:
${reservesContext}

ACERTOS & EMPRÉSTIMOS EM ABERTO:
${settlementsContext}

CATEGORIAS DE ENTRADA: ${incomeCategories.join(', ')}
CATEGORIAS DE SAÍDA: ${expenseCategories.join(', ')}

REGRAS IMPORTANTES:
1. Sempre preencha "transcript" com a transcrição fiel do áudio, o texto digitado, ou um resumo claro do comprovante lido (ex: "Comprovante PIX PicPay • R$ 89,99 • 11/12/2026 • Para: Vivo Fibra").
2. Se houver vários lançamentos na fala, texto ou extrato/comprovante, retorne TODOS no array "transactions".
3. Tipos:
   - "income": dinheiro recebido (salário, comissão, PIX recebido de terceiros, IPTV, aluguel, reembolso, acerto recebido).
   - "expense": pagamento, PIX enviado para terceiros, boleto pago, compra no cartão/dinheiro.
   - "transfer": transferência entre contas próprias/da família (preencha accountId=origem e toAccountId=destino, category="Transferência entre Contas").
   - "reserve_deposit": aporte em cofrinho/reserva (accountId=conta origem, reserveId=reserva, category="Aporte em Reserva").
   - "reserve_withdraw": resgate de cofrinho/reserva (accountId=conta destino, reserveId=reserva, category="Resgate de Reserva").
   - "reserve_yield": rendimento de reserva (accountId=null, reserveId=reserva, category="Rendimentos").
4. REGRAS ESPECÍFICAS PARA COMPROVANTES (PIX, BOLETO, CARTÃO, PDF):
   - Leia com atenção todos os campos: Valor, Data da transação, Banco/Instituição de origem, Banco/Instituição de destino, Nome do Pagador (De / Origem), Nome do Recebedor (Para / Destino), Descrição/Mensagem do PIX e se é "Agendado" ou já "Realizado/Efetivado".
   - Se o comprovante for um PIX enviado/pago (ex: "Transferência enviada", "Pagamento realizado", "Comprovante de PIX", "Você enviou", "Pagador: Ricardo/Ana" e "Recebedor: outra pessoa/empresa"), classifique como "expense" (saída) e use o banco de ORIGEM em accountId.
   - Se o comprovante for um PIX recebido (ex: "Transferência recebida", "Você recebeu", "Recebedor: Ricardo/Ana" e "Pagador: outra pessoa/empresa"), classifique como "income" (entrada) e use o banco de DESTINO em accountId.
   - Se TANTO o pagador quanto o recebedor forem da mesma família (ex: Ricardo → Ricardo, Ricardo → Ana, ou Ana → Ricardo entre contas da lista de CONTAS DISPONÍVEIS), classifique como "transfer" com accountId=banco origem e toAccountId=banco destino!
   - Se o usuário informou uma preferência explícita (receiptHint = "expense" | "income" | "transfer") ou escreveu uma observação complementar, respeite essa orientação com prioridade!
   - Para comprovante PIX, use paymentMethod: "PIX". Para boleto/conta de consumo, use "Boleto". Para comprovante de cartão/maquininha, use "Cartão". Para TED/DOC, use "Transferência".
   - Se o comprovante disser "Agendado" ou tiver data futura posterior a ${today}, use status: "pending"; caso contrário (comprovante efetivado), use status: "paid".
   - Na "description", use o nome limpo do recebedor/estabelecimento/pagador ou a descrição do PIX (ex: "PIX - Padaria Central", "Conta de Luz Enel", "PIX recebido - Emerson").
   - Em "notes", inclua detalhes úteis como banco da contraparte, mensagem do PIX ou parte final do ID/autenticação (sem exceder 200 caracteres).
5. Contas:
   - Associe nomes dos bancos com tolerância (ex: "PicPay Servicos", "PicPay Bank" -> PicPay; "Itau Unibanco" -> Itaú; "Banco Bradesco" da Ana -> Bradesco Ana, senão -> Bradesco; "Banco Santander" -> Santander; "PagSeguro" / "PagBank" -> PagBank; "Caixa Econômica" / "CEF" -> Caixa).
   - Se não conseguir identificar a conta, se for dinheiro use a conta de tipo "cash"; senão use a primeira conta disponível (${accounts[0]?.id ?? 'null'}).
6. Datas:
   - Em comprovantes, use SEMPRE a data real da transação exibida no documento no formato YYYY-MM-DD (atenção ao formato brasileiro DD/MM/AAAA -> converter para AAAA-MM-DD).
   - Em fala/texto sem data, use "${today}". "ontem" = 1 dia antes de ${today}; "anteontem" = 2 dias antes; "amanhã" = 1 dia depois.
7. Parcelas:
   - Se houver parcelamento (ex: "3x", "parcela 4/12"), preencha installment e generateRemainingInstallments adequadamente.
8. Acertos & Empréstimos:
   - Se o nome do pagador/recebedor no comprovante ou fala corresponder claramente a alguém em ACERTOS & EMPRÉSTIMOS EM ABERTO, preencha "settlementId" com o id exato dela e use category "Acerto / Empréstimo".
9. Se a imagem/PDF estiver ilegível ou não for um comprovante financeiro, retorne transactions: [] e explique educadamente em assistantNote.`;

    const contentParts: Array<
      | { type: 'text'; text: string }
      | { type: 'file'; mediaType: string; data: Buffer }
    > = [];

    if (fileBase64 && safeFileMime) {
      contentParts.push({
        type: 'file',
        mediaType: safeFileMime,
        data: Buffer.from(fileBase64, 'base64'),
      });

      const hintInstruction =
        receiptHint === 'expense'
          ? ' O usuário indicou que este comprovante é uma SAÍDA (pagamento feito).'
          : receiptHint === 'income'
          ? ' O usuário indicou que este comprovante é uma ENTRADA (valor recebido).'
          : receiptHint === 'transfer'
          ? ' O usuário indicou que este comprovante é uma TRANSFERÊNCIA entre contas próprias.'
          : '';

      const extraNote = text?.trim()
        ? ` Observação adicional do usuário: "${text.trim()}".`
        : '';

      contentParts.push({
        type: 'text',
        text: `Analise este comprovante financeiro${fileName ? ` (${fileName})` : ''}, leia todos os dados (valor, data, banco, pagador, recebedor, forma de pagamento e descrição) e extraia o lançamento estruturado.${hintInstruction}${extraNote}`,
      });
    } else if (audioBase64) {
      contentParts.push({
        type: 'file',
        mediaType: normalizeAudioMimeType(audioMimeType),
        data: Buffer.from(audioBase64, 'base64'),
      });
      contentParts.push({
        type: 'text',
        text: text?.trim()
          ? `Transcreva o áudio anexado e considere também esta observação: "${text.trim()}". Extraia os lançamentos financeiros.`
          : 'Transcreva este áudio em português do Brasil e extraia todos os lançamentos financeiros mencionados.',
      });
    } else if (text?.trim()) {
      contentParts.push({
        type: 'text',
        text: `Extraia os lançamentos financeiros da seguinte frase do usuário:\n"${text.trim()}"`,
      });
    }

    const { output } = await generateText({
      model,
      instructions,
      messages: [
        {
          role: 'user',
          content: contentParts,
        },
      ],
      output: Output.object({ schema: outputSchema }),
    });

    // Sanitização de segurança no servidor
    const accountIdSet = new Set(accounts.map((a) => a.id));
    const reserveIdSet = new Set(reserves.map((r) => r.id));
    const settlementIdSet = new Set(settlements.map((s) => s.id));
    const fallbackAccountId = accounts[0]?.id ?? null;

    const sanitizedTransactions = output.transactions
      .filter((tx) => Number.isFinite(tx.amount) && tx.amount > 0)
      .map((tx) => {
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(tx.date) ? tx.date : today;
        const safeAccountId =
          tx.type === 'reserve_yield'
            ? null
            : tx.accountId && accountIdSet.has(tx.accountId)
            ? tx.accountId
            : fallbackAccountId;
        const safeToAccountId =
          tx.type === 'transfer' &&
          tx.toAccountId &&
          accountIdSet.has(tx.toAccountId) &&
          tx.toAccountId !== safeAccountId
            ? tx.toAccountId
            : null;
        const safeReserveId =
          tx.type.startsWith('reserve_') && tx.reserveId && reserveIdSet.has(tx.reserveId)
            ? tx.reserveId
            : tx.type.startsWith('reserve_')
            ? reserves[0]?.id ?? null
            : null;
        const safeSettlementId =
          tx.settlementId && settlementIdSet.has(tx.settlementId) ? tx.settlementId : null;

        return {
          ...tx,
          amount: Math.round((tx.amount + Number.EPSILON) * 100) / 100,
          date: validDate,
          accountId: safeAccountId,
          toAccountId: safeToAccountId,
          reserveId: safeReserveId,
          settlementId: safeSettlementId,
        };
      });

    return NextResponse.json({
      transcript: output.transcript,
      assistantNote: output.assistantNote,
      transactions: sanitizedTransactions,
      model: modelLabel,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const lower = rawMsg.toLowerCase();

    if (lower.includes('api key not valid') || lower.includes('api_key_invalid')) {
      return NextResponse.json(
        { error: 'A chave GEMINI_API_KEY configurada na Vercel é inválida. Gere uma nova em aistudio.google.com/apikey.' },
        { status: 401 }
      );
    }

    if (lower.includes('customer_verification_required') || lower.includes('add a credit card')) {
      return NextResponse.json(
        {
          error:
            'A Vercel solicita adicionar um cartão de verificação no painel AI Gateway para liberar seus créditos gratuitos. Acesse vercel.com/ric888/~/ai-gateway para ativar.',
        },
        { status: 403 }
      );
    }

    if (lower.includes('insufficient_funds') || lower.includes('quota')) {
      return NextResponse.json(
        {
          error:
            'Limite de créditos do Vercel AI Gateway atingido. Verifique o saldo em vercel.com/ric888/~/ai-gateway.',
        },
        { status: 402 }
      );
    }

    if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('api key')) {
      return NextResponse.json(
        {
          error:
            'Autenticação do Vercel AI Gateway indisponível neste ambiente. Em produção na Vercel ela usa OIDC automático; localmente configure AI_GATEWAY_API_KEY no .env.local.',
        },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        error: `Não foi possível interpretar o comprovante/áudio com o Gemini agora. (${rawMsg.slice(0, 160)})`,
      },
      { status: 500 }
    );
  }
}
