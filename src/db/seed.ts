import "dotenv/config";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { answers, assets, classes, questions, tagLimits } from "./schema";

// Fictional demo portfolio. Idempotent: wipes everything and reinserts.
// Tickers are real so quotes work, but every quantity, average price, score, tag and bond is
// made up. Names, descriptions and question texts are user data, so they stay in pt-BR.

type NewClass = typeof classes.$inferInsert;
type NewAsset = typeof assets.$inferInsert;
type NewTagLimit = typeof tagLimits.$inferInsert;

const CLASSES: NewClass[] = (
  [
    // Colors darkened to ≥ 3:1 contrast on both themes (#18).
    // R$ 100 minimum purchase on the equity classes (#38); fixed income and crypto have none.
    {
      name: "Ações Nacionais",
      target: 0.3,
      mode: "questionnaire",
      questionnaire: "stocks",
      color: "#0EA383",
      minPurchase: 100,
    },
    {
      name: "Ações Internacionais",
      target: 0.25,
      mode: "questionnaire",
      questionnaire: "stocks",
      color: "#1B9AD6",
      minPurchase: 100,
    },
    {
      name: "Fundos Imobiliários",
      target: 0.07,
      mode: "questionnaire",
      questionnaire: "real_estate",
      color: "#A68B00",
      minPurchase: 100,
    },
    {
      name: "REITs",
      target: 0.03,
      mode: "questionnaire",
      questionnaire: "real_estate",
      color: "#E052C9",
      minPurchase: 100,
    },
    { name: "Criptomoedas", target: 0.05, mode: "manual", questionnaire: null, color: "#5B8DEF" },
    { name: "Renda Fixa", target: 0.3, mode: "manual", questionnaire: null, color: "#E86F1C" },
    {
      name: "Renda Fixa Internacional",
      target: 0,
      mode: "manual",
      questionnaire: null,
      color: "#9D7BF0",
    },
  ] as const
).map((c, i) => ({ ...c, sortOrder: i + 1 }));

// Example questions. The criterion keys are the ones the Analítica rules understand (#26), and
// the first number in a text is that rule's threshold, so the texts carry no other numbers.
const STOCK_QUESTIONS: [string, string][] = [
  ["ROE", "Exemplo: o ROE ficou acima de 5% na maioria dos anos?"],
  ["CAGR", "Exemplo: receita ou lucro cresceram mais de 5% ao ano no período?"],
  ["DIVIDENDOS", "Exemplo: paga proventos quase todo ano?"],
  ["TECNOLOGIA E PESQUISA", "Exemplo: investe em inovação?"],
  ["TEMPO DE MERCADO", "Exemplo: é uma empresa antiga?"],
  ["VANTAGENS COMPETITIVAS", "Exemplo: lidera o seu setor?"],
  ["PERENIDADE", "Exemplo: o setor deve existir por muito tempo?"],
  ["TAMANHO", "Exemplo: é uma empresa grande?"],
  ["GOVERNANÇA", "Exemplo: a gestão é confiável?"],
  ["INDEPENDÊNCIA", "Exemplo: decide sozinha, sem governo nem cliente dominante?"],
  ["POUCO ENDIVIDADA", "Exemplo: dívida líquida/EBITDA abaixo de 2 em todo o período?"],
];

const REAL_ESTATE_QUESTIONS: [string, string][] = [
  ["Localização", "Exemplo: os imóveis ficam em boas regiões?"],
  ["Propriedades", "Exemplo: os imóveis são novos e baratos de manter?"],
  ["P/VP", "Exemplo: o P/VP está abaixo de 1?"],
  ["Dividendos", "Exemplo: rende todo mês há mais de 4 anos?"],
  ["Dependência", "Exemplo: a renda vem de vários inquilinos?"],
  ["Setor", "Exemplo: o rendimento está na média do segmento ou acima?"],
];

// [ticker, type, class, source, quoteId, currency, quantity, averagePrice, manualValue, manualWeight, acceptsContribution, tag, importedScore]
type AssetRow = [
  string,
  string,
  string,
  NewAsset["source"],
  string | null,
  NonNullable<NewAsset["currency"]>,
  number,
  number,
  number | null,
  number | null,
  boolean,
  string | null,
  number | null,
];

const ASSETS: AssetRow[] = [
  [
    "ITSA4",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "ITSA4",
    "BRL",
    250,
    9.8,
    null,
    null,
    true,
    null,
    10,
  ],
  [
    "B3SA3",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "B3SA3",
    "BRL",
    85,
    13.5,
    null,
    null,
    true,
    null,
    9,
  ],
  ["WEGE3", "Ação BR", "Ações Nacionais", "B3", "WEGE3", "BRL", 55, 38, null, null, true, null, 11],
  [
    "SAUD3",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "SAUD3",
    "BRL",
    70,
    12.4,
    null,
    null,
    true,
    null,
    8,
  ],
  ["PSSA3", "Ação BR", "Ações Nacionais", "B3", "PSSA3", "BRL", 25, 41, null, null, true, null, 9],
  [
    "BBAS3",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "BBAS3",
    "BRL",
    45,
    24.1,
    null,
    null,
    true,
    null,
    6,
  ],
  [
    "KLBN4",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "KLBN4",
    "BRL",
    200,
    3.95,
    null,
    null,
    true,
    null,
    6,
  ],
  [
    "TAEE4",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "TAEE4",
    "BRL",
    50,
    12.3,
    null,
    null,
    true,
    null,
    4,
  ],
  [
    "SAPR11",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "SAPR11",
    "BRL",
    20,
    29.9,
    null,
    null,
    true,
    null,
    5,
  ],
  [
    "SANB11",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "SANB11",
    "BRL",
    30,
    27,
    null,
    null,
    true,
    null,
    -5,
  ],
  ["ALUP4", "Ação BR", "Ações Nacionais", "B3", "ALUP4", "BRL", 40, 9.8, null, null, true, null, 2],
  ["CSMG3", "Ação BR", "Ações Nacionais", "B3", "CSMG3", "BRL", 8, 25, null, null, true, null, -1],
  [
    "CMIG4",
    "Ação BR",
    "Ações Nacionais",
    "B3",
    "CMIG4",
    "BRL",
    15,
    10.5,
    null,
    null,
    true,
    null,
    -1,
  ],
  ["MGLU3", "Ação BR", "Ações Nacionais", "B3", "MGLU3", "BRL", 12, 14, null, null, true, null, -3],
  [
    "KNRI11",
    "FII",
    "Fundos Imobiliários",
    "B3",
    "KNRI11",
    "BRL",
    6,
    150,
    null,
    null,
    true,
    null,
    5,
  ],
  [
    "HGLG11",
    "FII",
    "Fundos Imobiliários",
    "B3",
    "HGLG11",
    "BRL",
    6,
    158,
    null,
    null,
    true,
    null,
    6,
  ],
  [
    "XPML11",
    "FII",
    "Fundos Imobiliários",
    "B3",
    "XPML11",
    "BRL",
    8,
    105,
    null,
    null,
    true,
    null,
    4,
  ],
  ["KNCR11", "FII", "Fundos Imobiliários", "B3", "KNCR11", "BRL", 6, 98, null, null, true, null, 5],
  [
    "MXRF11",
    "FII",
    "Fundos Imobiliários",
    "B3",
    "MXRF11",
    "BRL",
    50,
    9.9,
    null,
    null,
    true,
    null,
    1,
  ],
  [
    "RURA11",
    "FII",
    "Fundos Imobiliários",
    "B3",
    "RURA11",
    "BRL",
    40,
    9.4,
    null,
    null,
    true,
    "Fiagro",
    0,
  ],
  [
    "VEA",
    "ETF EUA",
    "Ações Internacionais",
    "US",
    "VEA",
    "USD",
    9,
    65.4,
    null,
    null,
    true,
    null,
    8,
  ],
  [
    "VOO",
    "ETF EUA",
    "Ações Internacionais",
    "US",
    "VOO",
    "USD",
    0.5,
    510,
    null,
    null,
    true,
    "S&P 500",
    7,
  ],
  [
    "VWO",
    "ETF EUA",
    "Ações Internacionais",
    "US",
    "VWO",
    "USD",
    5.5,
    52.1,
    null,
    null,
    true,
    null,
    4,
  ],
  [
    "IAU",
    "ETF EUA",
    "Ações Internacionais",
    "US",
    "IAU",
    "USD",
    4,
    60,
    null,
    null,
    true,
    "Reserva de valor",
    5,
  ],
  [
    "SPHQ",
    "ETF EUA",
    "Ações Internacionais",
    "US",
    "SPHQ",
    "USD",
    3,
    78,
    null,
    null,
    true,
    "Qualidade",
    3,
  ],
  ["FXI", "ETF EUA", "Ações Internacionais", "US", "FXI", "USD", 5, 34, null, null, true, null, 2],
  [
    "IVVB11",
    "ETF BR",
    "Ações Internacionais",
    "B3",
    "IVVB11",
    "BRL",
    2,
    330,
    null,
    null,
    true,
    "S&P 500",
    0,
  ],
  [
    "H1SB34",
    "BDR",
    "Ações Internacionais",
    "B3",
    "H1SB34",
    "BRL",
    1,
    70,
    null,
    null,
    true,
    null,
    0,
  ],
  ["VNQ", "ETF EUA", "REITs", "US", "VNQ", "USD", 2.5, 88, null, null, true, null, null],
  [
    "BTC",
    "Cripto",
    "Criptomoedas",
    "Crypto",
    "bitcoin",
    "BRL",
    0.005,
    350000,
    null,
    60,
    true,
    null,
    null,
  ],
  [
    "ETH",
    "Cripto",
    "Criptomoedas",
    "Crypto",
    "ethereum",
    "BRL",
    0.06,
    11500,
    null,
    40,
    true,
    null,
    null,
  ],
  ["AUPO11", "ETF BR", "Renda Fixa", "B3", "AUPO11", "BRL", 100, 104, null, 100, true, null, null],
  [
    "LCA-DEMO",
    "RF Privada",
    "Renda Fixa",
    "Manual",
    null,
    "BRL",
    1,
    1000,
    1075.4,
    0,
    false,
    "Pós CDI",
    null,
  ],
  [
    "LCI-DEMO",
    "RF Privada",
    "Renda Fixa",
    "Manual",
    null,
    "BRL",
    1,
    1000,
    1051.3,
    0,
    false,
    "IPCA+",
    null,
  ],
];

const DESCRIPTIONS: Record<string, string> = {
  "LCA-DEMO": "LCA Banco Exemplo — 95% CDI — venc. 02/03/2027",
  "LCI-DEMO": "LCI Banco Exemplo — IPCA + 5,5% — venc. 04/05/2027",
  IVVB11: "S&P 500 em reais (B3)",
  VNQ: "ETF de REITs americanos",
};

/** Sector of BR stocks and FIIs (#18). */
const SECTORS: Record<string, string> = {
  ITSA4: "Holding/Bancos",
  B3SA3: "Serviços financeiros",
  WEGE3: "Indústria",
  SAUD3: "Seguros/Saúde",
  PSSA3: "Seguros",
  BBAS3: "Bancos",
  KLBN4: "Papel e celulose",
  TAEE4: "Energia elétrica",
  SAPR11: "Saneamento",
  SANB11: "Bancos",
  ALUP4: "Energia elétrica",
  CSMG3: "Saneamento",
  CMIG4: "Energia elétrica",
  MGLU3: "Varejo",
  KNRI11: "Híbrido",
  HGLG11: "Logística",
  XPML11: "Shopping",
  KNCR11: "Recebíveis",
  MXRF11: "Recebíveis",
  RURA11: "Agronegócio",
};

/** Country/market/theme of the international assets (#18). */
const EXPOSURES: Record<string, string> = {
  VEA: "Desenvolvidos (Não EUA)",
  VOO: "EUA",
  VWO: "Emergentes",
  IAU: "Ouro",
  SPHQ: "EUA",
  FXI: "China",
  IVVB11: "EUA",
  H1SB34: "Reino Unido",
  VNQ: "Imóveis EUA",
};

/** Fixed-income data of the demo bonds (#28), matching their descriptions. */
const FIXED_INCOME: Record<
  string,
  Pick<NewAsset, "maturityDate" | "purchaseDate" | "indexer" | "rate" | "taxExempt">
> = {
  "LCA-DEMO": {
    maturityDate: "2027-03-02",
    purchaseDate: "2025-03-05",
    indexer: "cdi",
    rate: 0.95,
    taxExempt: true,
  },
  "LCI-DEMO": {
    maturityDate: "2027-05-04",
    purchaseDate: "2025-05-07",
    indexer: "ipca",
    rate: 0.055,
    taxExempt: true,
  },
};

/** Caps per tag value (#27): no more than 5% of the portfolio in gold. */
export const SEED_TAG_LIMITS: NewTagLimit[] = [{ field: "exposure", value: "Ouro", maxPct: 0.05 }];

/** VNQ answers (real estate questionnaire, in question order). */
export const VNQ_ANSWERS = ["yes", "no", "no", "yes", "yes", "yes"] as const;

/** Seed classes (exported for the domain convergence tests). */
export const SEED_CLASSES = CLASSES;

/** Seed assets as insert values, given the id of each class by name. */
export function seedAssets(classIdByName: Map<string, number>): NewAsset[] {
  return ASSETS.map(
    ([
      ticker,
      type,
      className,
      source,
      quoteId,
      currency,
      quantity,
      averagePrice,
      manualValue,
      manualWeight,
      acceptsContribution,
      tag,
      importedScore,
    ]) => {
      const classId = classIdByName.get(className);
      if (classId === undefined) throw new Error(`Unknown class in seed: ${className}`);
      return {
        ticker,
        description: DESCRIPTIONS[ticker] ?? null,
        type,
        classId,
        source,
        quoteId,
        currency,
        quantity,
        averagePrice,
        manualValue,
        manualWeight,
        acceptsContribution,
        tag,
        importedScore,
        sector: SECTORS[ticker] ?? null,
        exposure: EXPOSURES[ticker] ?? null,
        ...FIXED_INCOME[ticker],
      };
    },
  );
}

export type SeedDb = PostgresJsDatabase<typeof schema>;

export async function seed(db: SeedDb) {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`truncate table answers, quotes, assets, questions, classes, tag_limits restart identity cascade`,
    );
    await tx.insert(tagLimits).values(SEED_TAG_LIMITS);

    const createdClasses = await tx.insert(classes).values(CLASSES).returning();
    const classIdByName = new Map(createdClasses.map((c) => [c.name, c.id]));

    const createdQuestions = await tx
      .insert(questions)
      .values([
        ...STOCK_QUESTIONS.map(([criterion, text], i) => ({
          questionnaire: "stocks" as const,
          criterion,
          text,
          sortOrder: i + 1,
        })),
        ...REAL_ESTATE_QUESTIONS.map(([criterion, text], i) => ({
          questionnaire: "real_estate" as const,
          criterion,
          text,
          sortOrder: i + 1,
        })),
      ])
      .returning();

    const createdAssets = await tx.insert(assets).values(seedAssets(classIdByName)).returning();

    const vnq = createdAssets.find((a) => a.ticker === "VNQ")!;
    const realEstateQuestions = createdQuestions
      .filter((q) => q.questionnaire === "real_estate")
      .sort((a, b) => a.sortOrder - b.sortOrder);
    await tx.insert(answers).values(
      realEstateQuestions.map((q, i) => ({
        assetId: vnq.id,
        questionId: q.id,
        answer: VNQ_ANSWERS[i],
      })),
    );
  });
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await seed(drizzle(client, { schema, casing: "snake_case" }));
    const [c] = await client`select
      (select count(*) from classes)::int as classes,
      (select count(*) from questions)::int as questions,
      (select count(*) from assets)::int as assets,
      (select count(*) from answers)::int as answers,
      (select count(*) from tag_limits)::int as tag_limits`;
    console.log(
      `Seed ok: ${c.classes} classes, ${c.questions} questions, ${c.assets} assets, ${c.answers} answers, ${c.tag_limits} tag limits`,
    );
  } finally {
    await client.end();
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/db/seed.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
