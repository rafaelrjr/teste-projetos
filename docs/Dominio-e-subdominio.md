# Peo Projetos — domínio próprio e subdomínio por instituição

Cada instituição pode entrar por um endereço seu. O sistema reconhece a instituição pelo endereço e mostra nome, logo e cor dela já na tela de login.

Há três formas, da mais simples à mais completa:

| Forma | Exemplo | Quando usar |
|---|---|---|
| Endereço único | `peoprojetos.com.br` | Fase de testes ou um único cliente |
| Subdomínio | `asilodombosco.peoprojetos.com.br` | Padrão para todos os clientes |
| Domínio do cliente | `projetos.asilodombosco.org.br` | Cliente que quer o próprio endereço |

> Com 2 ou mais instituições, o endereço raiz (`peoprojetos.com.br`) mostra o login neutro "Peo Projetos". Cada cliente deve usar o seu subdomínio ou domínio.

## Parte 1 — Comprar o domínio (uma vez)
1. Registre o domínio do produto (ex.: `peoprojetos.com.br`) no Registro.br ou outro registrador.
2. Guarde o acesso ao painel de DNS do domínio; você vai usá-lo nos passos abaixo.

## Parte 2 — Ligar o domínio ao projeto na Vercel
1. Vercel → seu projeto → **Settings → Domains → Add**.
2. Adicione `peoprojetos.com.br` e também `www.peoprojetos.com.br` (a Vercel pede para redirecionar um para o outro).
3. A Vercel mostra os registros DNS a criar. No painel do seu registrador crie exatamente o que ela indicar:
   - Domínio raiz: registro **A** apontando para o IP que a Vercel informar.
   - `www`: registro **CNAME** apontando para o valor que a Vercel informar.
4. Aguarde a Vercel mostrar "Valid Configuration" (de minutos a algumas horas). O certificado HTTPS é automático.

## Parte 3 — Subdomínios automáticos (um por instituição)
1. Na Vercel → Domains → **Add** → `*.peoprojetos.com.br` (curinga).
2. Para o curinga, a Vercel exige usar os servidores de nome (nameservers) dela: ela mostra dois endereços `ns1.vercel-dns.com` e `ns2.vercel-dns.com`. No registrador, troque os nameservers do domínio por esses dois.
   - Atenção: ao trocar os nameservers, **todos os registros DNS passam a ser geridos na Vercel** (Domains → DNS Records). Recrie lá qualquer e-mail (MX) ou outro registro que você já tinha.
3. Na Vercel → **Settings → Environment Variables**, crie:
   - `NEXT_PUBLIC_BASE_DOMAIN` = `peoprojetos.com.br` (sem `https://`, sem `www`)
4. Faça **Redeploy** (variáveis `NEXT_PUBLIC_` só valem depois de um novo deploy).
5. Pronto: `qualquercoisa.peoprojetos.com.br` abre o sistema. A instituição é a que tem esse **slug**.

### Como definir o slug de uma instituição
O slug é o nome curto no endereço. Para ver e ajustar, no Supabase → SQL Editor:

```sql
select o.id, s.company_name, o.slug, o.custom_domain
from organizations o join organization_settings s on s.organization_id = o.id;

-- exemplo: a instituição passa a abrir em asilodombosco.peoprojetos.com.br
update organizations set slug = 'asilodombosco'
where id = (select organization_id from organization_settings where company_name = 'Asilo Dom Bosco');
```
Use só letras minúsculas, números e hífen, sem acentos. Não use `www`, `app`, `admin` ou `api`.

## Parte 4 — Domínio do próprio cliente (opcional)
Exemplo: o cliente quer `projetos.asilodombosco.org.br`.

1. **O cliente (ou quem cuida do DNS dele)** cria um registro **CNAME**:
   - Nome: `projetos`
   - Valor: o que a Vercel indicar (normalmente `cname.vercel-dns.com`)
2. Você, na Vercel → Domains → **Add** → `projetos.asilodombosco.org.br`. Espere ficar "Valid Configuration".
3. Você cadastra o domínio na instituição (Supabase → SQL Editor):

```sql
update organizations
set custom_domain = 'projetos.asilodombosco.org.br'
where id = (select organization_id from organization_settings where company_name = 'Asilo Dom Bosco');
```
Escreva o domínio em minúsculas, sem `https://` e sem barra no final.

4. Teste abrindo o endereço em uma aba anônima: deve aparecer o logo e o nome da instituição.

## Parte 5 — Ajustes no Supabase (obrigatório ao trocar de endereço)
Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://peoprojetos.com.br`
- **Redirect URLs** (adicione todas): 
  - `https://peoprojetos.com.br/auth/callback`
  - `https://*.peoprojetos.com.br/auth/callback`
  - `https://projetos.asilodombosco.org.br/auth/callback` (um por domínio de cliente)

Sem isso, o link de "Esqueci minha senha" abre no endereço errado.

## Problemas comuns
- **"Valid Configuration" não aparece**: o DNS demora a propagar; confira se o registro criado é idêntico ao mostrado na Vercel.
- **Subdomínio abre o login neutro**: o slug não bate com o subdomínio, ou `NEXT_PUBLIC_BASE_DOMAIN` não foi definido/ não houve redeploy.
- **Domínio do cliente abre o login neutro**: `custom_domain` não está cadastrado exatamente como o endereço digitado.
- **E-mails pararam depois de trocar os nameservers**: recrie os registros MX na Vercel.

## Checklist rápido para cada novo cliente
1. Instituição criada no sistema (pelo cadastro/assistente inicial).
2. Slug definido → subdomínio já funciona.
3. (Se o cliente quiser) CNAME criado por ele + domínio na Vercel + `custom_domain` no banco + Redirect URL no Supabase.
