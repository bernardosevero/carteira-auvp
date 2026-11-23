import {
  boolean,
  date,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

// Shared contract (#2): change only through issue #2 (#18 added the optional
// classes.color, assets.sector and assets.exposure columns; #27 added tag_limits; #28 the
// optional fixed-income columns of assets; #38 the optional classes.min_purchase and
// assets.min_purchase).
// Numeric columns use mode "number" so the domain works with plain numbers.

export const modeEnum = pgEnum("mode", ["questionnaire", "manual"]);
export const questionnaireEnum = pgEnum("questionnaire", ["stocks", "real_estate"]);
export const sourceEnum = pgEnum("source", ["B3", "US", "Crypto", "Manual"]);
export const currencyEnum = pgEnum("currency", ["BRL", "USD"]);
export const answerEnum = pgEnum("answer", ["yes", "no"]);
/** Fixed-income indexer (#28): Prefixado, IPCA+, % do CDI, Selic. */
export const indexerEnum = pgEnum("indexer", ["pre", "ipca", "cdi", "selic"]);
export const quoteStatusEnum = pgEnum("quote_status", ["ok", "error"]);
/** Asset column a tag limit applies to (#27). */
export const tagFieldEnum = pgEnum("tag_field", ["sector", "exposure", "tag"]);
/** AUVP products that need a login (#19). The dictionary is public and has no credential. */
export const auvpModuleEnum = pgEnum("auvp_module", [
  "finance",
  "analytics",
  "community",
  "portfolio",
]);

/** Strategic asset classes ("classes" in the UI). */
export const classes = pgTable("classes", {
  id: serial().primaryKey(),
  name: text().notNull().unique(),
  /** Fraction 0–1 (0.3 = 30%). */
  target: numeric({ mode: "number" }).notNull(),
  mode: modeEnum().notNull(),
  /** Required when mode = "questionnaire"; null in manual mode. */
  questionnaire: questionnaireEnum(),
  sortOrder: integer().notNull(),
  /** Hex color ("#4FC3F7") for chips, bars and the legend; null = neutral. */
  color: text(),
  /** Smallest purchase (BRL) the contribution suggests for an asset of this class (#38); null or 0 = no minimum. */
  minPurchase: numeric({ mode: "number" }),
});

export const assets = pgTable("assets", {
  id: serial().primaryKey(),
  ticker: text().notNull().unique(),
  description: text(),
  /** Free-form market type (e.g. "Ação BR", "ETF EUA", "FII"). */
  type: text().notNull(),
  /** null = asset without a class (blocks the contribution). */
  classId: integer().references(() => classes.id, { onDelete: "set null" }),
  source: sourceEnum().notNull(),
  /** Id at the quote provider (ticker, CoinGecko id…); null for Manual source. */
  quoteId: text(),
  currency: currencyEnum().notNull().default("BRL"),
  quantity: numeric({ mode: "number" }).notNull().default(0),
  averagePrice: numeric({ mode: "number" }),
  /** Value in BRL of Manual-source assets (CDB/LCA/LCI). */
  manualValue: numeric({ mode: "number" }),
  /** Weight used when the class is in manual mode. */
  manualWeight: numeric({ mode: "number" }),
  acceptsContribution: boolean().notNull().default(true),
  /** Free-form tag (e.g. "S&P 500", "Reserva de valor"). */
  tag: text(),
  /** Sector of BR stocks and FIIs (e.g. "Energia elétrica", "Logística"). */
  sector: text(),
  /** Country/market/theme of international assets (e.g. "China", "Ouro"). */
  exposure: text(),
  /** Imported score (AUVP), used while the questionnaire is incomplete. */
  importedScore: integer(),
  /** Fixed income (#28): maturity date ("YYYY-MM-DD"); null = no maturity (stocks, ETFs). */
  maturityDate: date({ mode: "string" }),
  /** Fixed income (#28): date the money was applied; sets the income-tax bracket. */
  purchaseDate: date({ mode: "string" }),
  indexer: indexerEnum(),
  /**
   * Fixed income (#28): annual rate as a 0–1 fraction. pre: the rate (0.125 = 12,5% a.a.);
   * ipca/selic: the spread over the index; cdi: the share of the CDI (0.95 = 95% do CDI).
   */
  rate: numeric({ mode: "number" }),
  /** Fixed income (#28): exempt from income tax (LCA, LCI, CRI, CRA, incentivized debentures); null = taxed. */
  taxExempt: boolean(),
  /** Smallest purchase (BRL) for this asset (#38), overriding its class's; null = the class's, 0 = no minimum. */
  minPurchase: numeric({ mode: "number" }),
});

/**
 * Hard cap on the share of the portfolio held by one tag value (#27), e.g.
 * exposure "Ouro" ≤ 5%. The contribution stops buying at the cap; it never sells.
 */
export const tagLimits = pgTable(
  "tag_limits",
  {
    id: serial().primaryKey(),
    /** Asset column that holds the value. */
    field: tagFieldEnum().notNull(),
    /** Same text as the asset's sector, exposure or tag. */
    value: text().notNull(),
    /** Fraction 0–1 of the portfolio (0.05 = 5%). */
    maxPct: numeric({ mode: "number" }).notNull(),
  },
  (t) => [unique().on(t.field, t.value)],
);

export const questions = pgTable("questions", {
  id: serial().primaryKey(),
  questionnaire: questionnaireEnum().notNull(),
  criterion: text().notNull(),
  text: text().notNull(),
  sortOrder: integer().notNull(),
});

export const answers = pgTable(
  "answers",
  {
    assetId: integer()
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    questionId: integer()
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    answer: answerEnum().notNull(),
  },
  (t) => [primaryKey({ columns: [t.assetId, t.questionId] })],
);

export const quotes = pgTable("quotes", {
  /** The asset's quoteId, or "USDBRL" for the exchange rate. */
  id: text().primaryKey(),
  price: numeric({ mode: "number" }).notNull(),
  currency: currencyEnum().notNull(),
  /** Provider that supplied the price (brapi, yahoo, coingecko, awesomeapi, fake). */
  provider: text().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
  status: quoteStatusEnum().notNull().default("ok"),
});

/** AUVP session credentials captured by `npm run auvp:login` (#19), encrypted with AUVP_SECRET_KEY. */
export const auvpCredentials = pgTable("auvp_credentials", {
  module: auvpModuleEnum().primaryKey(),
  /** AES-256-GCM ciphertext of the bearer token or cookie header. */
  ciphertext: text().notNull(),
  /** From the JWT `exp` or the earliest cookie expiry; null when unknown. */
  expiresAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
  /** Set when AUVP answered 401/403: the credential is dead until the next login. */
  rejectedAt: timestamp({ withTimezone: true }),
});
