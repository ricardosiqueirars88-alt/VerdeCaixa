# VerdeCaixa — Gestão de Fluxo de Caixa Pessoal e Familiar

Aplicativo web completo (mobile-first, tema claro/escuro em verde escuro, preto e branco) inspirado em planilhas financeiras multi-contas, construído com **Next.js (App Router + TypeScript + Tailwind CSS)**, **Firebase (Auth + Cloud Firestore)** e pronto para deploy contínuo na **Vercel** via **GitHub**.

## Funcionalidades Principais

1. **Multi-Contas & Carteiras**: PicPay, Itaú, Bradesco, Bradesco Ana, Santander, PagBank, Caixa e Dinheiro (espécie), com cadastro de novas contas, transporte automático do saldo final de um mês para o saldo inicial do mês seguinte (`Saldo Anterior + Entradas - Saídas`) e card consolidado de **Saldo Total Geral**.
2. **Reservas / Cofrinhos / Investimentos**: Controle separado de aportes, resgates, rendimentos e metas, sem inflar receita ou despesa real.
3. **Lançamentos Rápidos**: Entradas, Saídas (com forma de pagamento e geração opcional de parcelas `1/12`..`12/12`) e Transferências entre Contas (ajustando os dois saldos sem distorcer KPIs).
4. **Acertos & Empréstimos**: Controle de créditos a receber e dívidas com familiares/amigos, com abatimentos parciais integrados ao fluxo de caixa e visão consolidada por pessoa.
5. **Visão Mensal, Gráficos, Filtros e Exportação**: Seletor Mês/Ano (Jan–Dez), KPIs reais, gráficos interativos, filtros avançados, exportação **Excel (.xlsx)** multi-abas, **CSV**, importação CSV e backup/restauração JSON.

## Rodando Localmente

```bash
npm install
npm run dev
```

## Variáveis de Ambiente (Firebase)

Copie `.env.example` para `.env.local` (e configure na Vercel) com as chaves do seu projeto Firebase. Sem as variáveis configuradas, o aplicativo funciona integralmente em **Modo Local / Visitante** com persistência no navegador.
