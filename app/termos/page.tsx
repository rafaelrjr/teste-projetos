import { LegalPage } from '@/components/legal/legal-page';
import { CONTACT_EMAIL, OWNER_NAME } from '@/lib/legal';
import { PRODUCT_NAME } from '@/lib/product';

export const metadata = { title: `Termos de Uso · ${PRODUCT_NAME}` };

export default function TermosPage() {
  return (
    <LegalPage title="Termos de Uso">
      <section>
        <h2>1. O que é o serviço</h2>
        <p>
          O {PRODUCT_NAME} é um sistema on-line, oferecido por {OWNER_NAME} (“nós”), para instituições organizarem projetos,
          orçamentos, notas fiscais, documentos e prestações de contas (“Serviço”). Ao criar uma conta ou usar o Serviço, a
          instituição (“Cliente”) concorda com estes Termos.
        </p>
      </section>
      <section>
        <h2>2. Cadastro e responsabilidade pela conta</h2>
        <ul>
          <li>O cadastro é feito por instituição, com CNPJ próprio. Cada CNPJ tem uma única assinatura.</li>
          <li>Quem cria a conta declara ter autorização para representar a instituição e se torna seu administrador.</li>
          <li>O Cliente é responsável pelos usuários que cadastra, por manter as senhas em sigilo e pela veracidade das informações lançadas.</li>
        </ul>
      </section>
      <section>
        <h2>3. Planos, teste grátis e pagamento</h2>
        <ul>
          <li>Novas instituições têm 14 dias de teste grátis, sem cartão. Os recursos e limites de cada plano estão em Configurações &gt; Plano e assinatura.</li>
          <li>A cobrança é recorrente (mensal ou anual), processada por provedor de pagamento terceirizado. Valores podem ser reajustados com aviso prévio.</li>
          <li>Terminado o teste sem contratação, ou em caso de falta de pagamento após o prazo de carência informado no sistema, a conta passa ao modo somente consulta.</li>
          <li>Ao regularizar dentro do prazo de guarda (item seguinte), o acesso completo é restabelecido.</li>
          <li>
            <strong>Guarda e exclusão:</strong> os dados e arquivos de contas em modo somente consulta são guardados por 90 dias.
            Antes do fim do prazo, enviamos avisos por e-mail aos administradores. Terminado o prazo, e nunca antes de 7 dias
            após o último aviso, os dados, arquivos, usuários e backups podem ser excluídos de forma definitiva, sem recuperação.
          </li>
        </ul>
      </section>
      <section>
        <h2>4. Dados do Cliente</h2>
        <ul>
          <li>Os dados lançados pertencem ao Cliente. Nós os tratamos apenas para prestar o Serviço.</li>
          <li>O Cliente pode exportar seus dados pelo backup disponível em Configurações e pode pedir o encerramento da conta e a exclusão dos dados a qualquer momento.</li>
          <li>
            Cabe ao Cliente baixar e conservar os documentos pelo prazo exigido pelos financiadores e pela lei. O Serviço não
            substitui o arquivo de documentos da instituição, e o e-mail dos administradores deve ser mantido atualizado.
          </li>
          <li>Os detalhes sobre dados pessoais estão na Política de Privacidade.</li>
        </ul>
      </section>
      <section>
        <h2>5. Assistente de IA</h2>
        <p>
          Os recursos de IA analisam documentos enviados pelo próprio usuário e geram sugestões. As sugestões podem conter erros:
          o Cliente deve conferir tudo antes de usar ou protocolar. Os documentos enviados à IA são processados por provedor
          terceirizado de inteligência artificial para gerar a resposta.
        </p>
      </section>
      <section>
        <h2>6. Uso adequado</h2>
        <p>
          É proibido usar o Serviço para atividades ilegais, tentar acessar dados de outras instituições, sobrecarregar a
          plataforma ou lançar informações falsas com intenção de fraude. Podemos suspender contas que violem estes Termos.
        </p>
      </section>
      <section>
        <h2>7. Disponibilidade e backup</h2>
        <p>
          Trabalhamos para manter o Serviço disponível e fazemos backups conforme o plano contratado, mas não garantimos
          funcionamento ininterrupto. Manutenções e falhas de provedores de infraestrutura podem causar indisponibilidades.
        </p>
      </section>
      <section>
        <h2>8. Responsabilidades</h2>
        <p>
          O Serviço é uma ferramenta de apoio. A correção das prestações de contas, o cumprimento de prazos e a decisão de
          aceitá-las são de responsabilidade do Cliente e do órgão financiador. Na extensão permitida em lei, nossa
          responsabilidade total fica limitada ao valor pago pelo Cliente nos 12 meses anteriores ao fato.
        </p>
      </section>
      <section>
        <h2>9. Cancelamento</h2>
        <p>
          O Cliente pode cancelar a qualquer momento; o acesso completo vale até o fim do período já pago. Podemos encerrar o
          Serviço mediante aviso de pelo menos 90 dias, permitindo a exportação dos dados.
        </p>
      </section>
      <section>
        <h2>10. Alterações e foro</h2>
        <p>
          Estes Termos podem ser atualizados; mudanças relevantes serão avisadas no sistema ou por e-mail. Fica eleito o foro da
          comarca do domicílio do responsável pelo Serviço, salvo regra legal em contrário. Dúvidas: {CONTACT_EMAIL}.
        </p>
      </section>
    </LegalPage>
  );
}
