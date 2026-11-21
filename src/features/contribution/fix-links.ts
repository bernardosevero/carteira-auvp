import type { ContributionError } from "@/domain/types";

/** Where to fix each blocking error. */
export function fixLink(error: ContributionError): { href: string; label: string } | null {
  switch (error.code) {
    case "invalid_targets":
      return { href: "/classes", label: "Ajustar metas" };
    case "incomplete_questionnaire":
      return {
        href: error.assetId ? `/questionario/${error.assetId}` : "/questionario",
        label: "Responder",
      };
    case "missing_class":
    case "missing_quote":
      return {
        href: error.assetId ? `/ativos/${error.assetId}` : "/ativos",
        label: "Editar ativo",
      };
    default:
      return null;
  }
}
