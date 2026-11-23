import { ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const REPO_URL = "https://github.com/bernardosevero/carteira-auvp";

// Static page (#44): what the app is, who it is for and that it is not affiliated with AUVP.
// The text is pt-BR like the rest of the interface.
export default function AboutPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Sobre</h1>

      <Card>
        <CardHeader>
          <CardTitle>O que é</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            A Carteira balanceia a carteira de investimentos que você já montou. Você define as
            classes e as metas de cada uma, dá notas aos ativos pelos questionários e informa quanto
            vai aportar. O app sugere onde colocar o dinheiro para chegar mais perto das metas,
            sempre só comprando.
          </p>
          <p>
            Ele não escolhe ativos nem diz o que comprar fora da sua carteira: só distribui o aporte
            entre os ativos que você cadastrou, seguindo as regras que você definiu.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Para quem</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            Feito para brasileiros clientes da AUVP, que já usam a carteira por classes e os
            questionários de notas do método. O app pode importar dados do ferramentas.auvp, só para
            leitura, depois que você conecta a sua conta.
          </p>
          <p className="font-medium text-foreground">
            Este app não é afiliado à AUVP, nem mantido ou aprovado por ela.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Seus dados</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>
            Cada pessoa roda a própria instância, com o próprio banco de dados e o próprio deploy.
            Sua carteira, suas notas e sua sessão da AUVP ficam só na sua instância.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Código aberto</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            O código é aberto, sob a licença MIT. Sugestões e correções são bem-vindas no
            repositório.
          </p>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-1.5 font-medium text-foreground underline underline-offset-4"
          >
            bernardosevero/carteira-auvp
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
