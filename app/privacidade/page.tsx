import { LegalPage } from '@/components/legal/legal-page';
import { CONTACT_EMAIL, OWNER_NAME } from '@/lib/legal';
import { PRODUCT_NAME } from '@/lib/product';

export const metadata = { title: `Política de Privacidade · ${PRODUCT_NAME}` };

export default function PrivacidadePage() {
  return (
    <LegalPage title="Política de Privacidade">
      <section>
        <h2>1. Quem é quem (LGPD)</h2>
        <p>
          Sobre os dados que a instituição lança no sistema (projetos, notas fiscais, documentos, fotos, dados de beneficiários e
          de fornecedores), a instituição é a <strong>controladora</strong> e {OWNER_NAME} atua como <strong>operador</strong>,
          tratando os dados somente para prestar o Serviço. Sobre os dados de cadastro e cobrança da própria instituição e de seus
          usuários, somos <strong>controladores</strong>.
        </p>
      </section>
      <section>
        <h2>2. Dados que tratamos</h2>
        <ul>
          <li>Cadastro: nome da instituição, CNPJ, endereço, nome e e-mail dos usuários.</li>
          <li>Uso: registros de alterações (quem mudou o quê e quando) e contagem de usos de IA.</li>
          <li>Conteúdo do Cliente: o que for lançado ou enviado ao sistema, incluindo documentos e fotos.</li>
          <li>Cobrança: dados necessários ao pagamento, tratados pelo provedor de pagamento (não guardamos dados de cartão).</li>
        </ul>
      </section>
      <section>
        <h2>3. Para que usamos</h2>
        <ul>
          <li>Prestar o Serviço e dar suporte (execução de contrato).</li>
          <li>Cobrar, emitir comprovantes e cumprir obrigações legais.</li>
          <li>Garantir a segurança, prevenir fraudes e melhorar o sistema (legítimo interesse).</li>
        </ul>
      </section>
      <section>
        <h2>4. Com quem compartilhamos</h2>
        <p>Usamos fornecedores para operar o Serviço, que processam dados em nosso nome:</p>
        <ul>
          <li>Hospedagem e banco de dados (Supabase, Vercel);</li>
          <li>Processamento de pagamentos (Asaas);</li>
          <li>Inteligência artificial (Google), somente quando o usuário usa um recurso de IA, e apenas com o documento enviado naquele momento;</li>
          <li>Envio de e-mails do sistema.</li>
        </ul>
        <p>Alguns fornecedores podem armazenar dados fora do Brasil, com salvaguardas previstas na LGPD. Não vendemos dados.</p>
      </section>
      <section>
        <h2>5. Segurança</h2>
        <p>
          Cada instituição só acessa seus próprios dados (isolamento por instituição no banco), as conexões usam criptografia e o
          acesso exige login. Mantemos registro de alterações e backups conforme o plano.
        </p>
      </section>
      <section>
        <h2>6. Por quanto tempo guardamos</h2>
        <p>
          Enquanto a conta estiver ativa. Se o teste terminar sem contratação ou a assinatura ficar inativa, guardamos os dados
          por 90 dias, avisamos os administradores por e-mail e depois podemos excluí-los de forma definitiva, incluindo
          arquivos e backups. O Cliente também pode pedir a exclusão antes disso. Mantemos apenas o que a lei exigir (por
          exemplo, registros fiscais de cobrança) e um registro de que a exclusão foi feita (nome e CNPJ da instituição e data).
        </p>
      </section>
      <section>
        <h2>7. Direitos das pessoas</h2>
        <p>
          Titulares podem pedir confirmação de tratamento, acesso, correção, portabilidade, eliminação e informações sobre
          compartilhamento. Se os dados estão no sistema de uma instituição, o pedido deve ser feito a ela; nós ajudamos a atendê-lo.
          Para dados de cadastro e cobrança, fale conosco: {CONTACT_EMAIL}.
        </p>
      </section>
      <section>
        <h2>8. Dados de terceiros lançados no sistema</h2>
        <p>
          O Cliente deve lançar dados pessoais de beneficiários, fornecedores e funcionários apenas quando houver base legal e
          necessidade (por exemplo, exigência de prestação de contas), evitando dados sensíveis desnecessários.
        </p>
      </section>
      <section>
        <h2>9. Contato e atualizações</h2>
        <p>Encarregado/contato de privacidade: {CONTACT_EMAIL}. Esta política pode mudar; a versão vigente fica sempre nesta página.</p>
      </section>
    </LegalPage>
  );
}
