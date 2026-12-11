import { NextResponse } from 'next/server';
import { generateText, Output } from 'ai';
import { z } from 'zod';

export const maxDuration = 30;

const requestSchema = z.object({
  text: z.string().max(2000).optional(),
  audioBase64: z.string().max(8_000_000).optional(),
  audioMimeType: z.string().max(100).optional(),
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
  status: z.enum(['paid', 'pending']).describe('paid se já foi pago/recebido; pending se for futuro/agendado/pendente'),
  accountId: z.string().nullable().describe('ID exato da conta principal (origem para saída/transferência/aporte; destino para entrada/resgate)'),
  toAccountId: z.string().nullable().describe('ID exato da conta de destino apenas para type=transfer; senão null'),
  reserveId: z.string().nullable().describe('ID exato da reserva apenas para reserve_deposit, reserve_withdraw ou reserve_yield; senão null'),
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
    .describe('Transcrição fiel em português do Brasil do que foi falado no áudio (ou o próprio texto enviado)'),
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
      today,
      accounts,
      reserves,
      settlements,
      incomeCategories,
      expenseCategories,
    } = parsedReq.data;

    if (!text?.trim() && !audioBase64) {
      return NextResponse.json(
        { error: 'Envie uma gravação de voz ou digite o que deseja lançar.' },
        { status: 400 }
      );
    }

    const model = process.env.AI_GATEWAY_MODEL || 'google/gemini-2.5-flash';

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
Sua tarefa é ouvir o áudio ou ler o texto do usuário em Português do Brasil e extrair 1 ou mais lançamentos financeiros estruturados.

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
1. Sempre preencha "transcript" com a transcrição exata do áudio em português (ou o texto digitado).
2. Se o usuário mencionar vários gastos/recebimentos na mesma fala, retorne TODOS no array "transactions".
3. Tipos:
   - "income": recebeu dinheiro (salário, comissão, PIX recebido, IPTV, consultoria, reembolso, acerto recebido).
   - "expense": pagou/gastou/comprou algo.
   - "transfer": transferiu dinheiro de uma conta para outra (preencha accountId=origem e toAccountId=destino, category="Transferência entre Contas").
   - "reserve_deposit": guardou/aportou dinheiro em um cofrinho/reserva (accountId=conta origem, reserveId=reserva, category="Aporte em Reserva").
   - "reserve_withdraw": resgatou/tirou dinheiro de um cofrinho/reserva (accountId=conta destino, reserveId=reserva, category="Resgate de Reserva").
   - "reserve_yield": rendimento de reserva (accountId=null, reserveId=reserva, category="Rendimentos").
4. Contas:
   - Associe nomes falados com tolerância a sotaques (ex: "pic pay" -> PicPay, "itau" -> Itaú, "bradesco da ana" -> Bradesco Ana, "pag bank" / "pagseguro" -> PagBank, "espécie" / "vivo" -> Dinheiro).
   - Se o usuário NÃO disser a conta, se mencionou "dinheiro" use a conta de tipo "cash"; caso contrário use a primeira conta disponível (${accounts[0]?.id ?? 'null'}).
5. Datas:
   - Se não mencionar data, use "${today}".
   - "ontem" = 1 dia antes de ${today}; "anteontem" = 2 dias antes; "amanhã" = 1 dia depois.
   - "dia X" = dia X do mesmo mês/ano de ${today}.
6. Status:
   - "paid" se usou passado/efetivado ("paguei", "recebi", "gastei", "comprei", "transferi", "caiu").
   - "pending" se for futuro ou pendente ("vou pagar", "tenho que pagar", "a pagar", "a receber", "vence dia X", "pendente").
7. Forma de pagamento:
   - Escolha entre "PIX", "Cartão", "Boleto", "Dinheiro", "Transferência" ou "". Se mencionou "no crédito"/"débito"/"maquininha", use "Cartão". Se falou "em dinheiro"/"espécie", use "Dinheiro".
8. Parcelas:
   - Se disse "em 3 vezes" ou "3x", coloque installment: "1/3" e generateRemainingInstallments: true.
   - Se disse "parcela 4 de 12", coloque installment: "4/12" e generateRemainingInstallments: false.
   - Atenção ao valor da parcela: se o usuário disse "gastei 300 em 3 vezes" (valor total), divida pela quantidade (100 por parcela) e explique na "assistantNote"; se disse "3 parcelas de 100", use 100.
9. Acertos & Empréstimos:
   - Se o usuário mencionou pagar ou receber de uma pessoa que está em ACERTOS & EMPRÉSTIMOS EM ABERTO, preencha "settlementId" com o id exato dela e use category "Acerto / Empréstimo".
10. Se o áudio estiver inaudível ou não contiver nenhum lançamento financeiro, retorne transactions: [] e explique educadamente em assistantNote.`;

    const contentParts: Array<
      | { type: 'text'; text: string }
      | { type: 'file'; mediaType: string; data: Buffer }
    > = [];

    if (audioBase64) {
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
      model,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const lower = rawMsg.toLowerCase();

    if (lower.includes('customer_verification_required')) {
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
        error: `Não foi possível interpretar o áudio/texto com o Gemini agora. (${rawMsg.slice(0, 160)})`,
      },
      { status: 500 }
    );
  }
}
